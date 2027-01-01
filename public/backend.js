// Lớp dữ liệu Firebase cho web idol BLK46.
// Giữ đúng hình dạng API mà index.html đang dùng (db / user / assets),
// để giao diện không phải viết lại khi đổi backend.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, query, where, onSnapshot, getDoc, getDocs, setDoc, updateDoc,
  deleteDoc, runTransaction, writeBatch, connectFirestoreEmulator, increment,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, connectAuthEmulator,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { firebaseConfig } from "./firebase-config.js";
import { compressImage, shrinkSrc } from "./image.js";

const app = initializeApp(firebaseConfig);
// App Check (chống bot gửi đặt bàn hàng loạt): chỉ bật khi firebase-config.js có appCheckKey (khoá reCAPTCHA Enterprise).
// Nạp lỗi (trình chặn quảng cáo, mạng chập) thì web vẫn chạy bình thường. Chỉ khi bấm "Enforce" trong Firebase
// thì request không có token mới bị chặn, nên xem số liệu App Check vài ngày rồi hãy Enforce.
if (firebaseConfig.appCheckKey && location.hostname !== "localhost") {
  try {
    const { initializeAppCheck, ReCaptchaEnterpriseProvider } =
      await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js");
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(firebaseConfig.appCheckKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) { console.warn("App Check chưa bật được", e); }
}
const fs = getFirestore(app);
const auth = getAuth(app);
const storage = firebaseConfig.useStorage ? getStorage(app) : null;

// Chạy thử trên máy với Firebase Emulator: mở http://localhost:5000/?emu=1
if (location.hostname === "localhost" && new URLSearchParams(location.search).has("emu")) {
  connectFirestoreEmulator(fs, "127.0.0.1", 8085);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
}

// Danh sách email quản lý nằm ở Firestore: config/staff { emails: [...] }.
// Luật bảo mật (firestore.rules) kiểm tra lại phía server, phía client chỉ để ẩn/hiện giao diện.
const authReady = new Promise((resolve) => {
  const off = onAuthStateChanged(auth, async (u) => {
    off();
    let staff = false;
    if (u && u.email) {
      try {
        const s = await getDoc(doc(fs, "config/staff"));
        const emails = (s.exists() && s.data().emails) || [];
        staff = emails.map((e) => String(e).toLowerCase()).includes(u.email.toLowerCase());
      } catch (_) { staff = false; }
    }
    resolve({ user: u, staff });
  });
});

// Hồ sơ idol tách 3 nơi:
//  - idolsPrivate/{id}: đủ mọi trường + ảnh gốc, chỉ quản lý đọc.
//  - idols/{id}: chỉ những trường idol đã đồng ý hiển thị + 1 ảnh mờ rất nhỏ (blur, ~1 KB), khách đọc được khi public == true.
//    Mỗi lượt mở lineup tải hết các doc này, nên không để ảnh thật ở đây.
//  - idolPhotos/{id}__t: ảnh nhỏ 320px trên thẻ lineup; idolPhotos/{id}__c, __f, __s: ảnh to cận, toàn thân, nghiêng.
//    Mỗi ảnh một doc, khách chỉ tải ảnh của thẻ đang (sắp) hiện và hồ sơ đang mở. Cùng luật idolPhotos/{id} đã chạy
//    (khách đọc được khi public == true, quản lý ghi), không phải dán luật mới.
//  - idolPhotos/{id} (không có hậu tố): kiểu cũ, 3 ảnh to chung một doc. Lưu lại hồ sơ theo kiểu mới thì doc này bị xoá.
export const THUMB_V = 5; // tăng (hoặc đổi) số này khi đổi cách làm ảnh nhỏ hoặc hồ sơ công khai, máy quản lý sẽ tự lưu lại
// v5 (23/11): hồ sơ công khai không còn số đo 3 vòng (anh Minh 23/11: bỏ phần hiển thị số đo). Máy quản lý lưu lại để xoá số đo
//   khỏi idols/{id}; idolsPrivate giữ nguyên. Quay lại: revert, THUMB_V 4 thì máy quản lý lưu lại theo kiểu cũ.
// v4 (15/11): tách ảnh khỏi danh sách promoter, mỗi ảnh một doc (anh Minh 15/11: web nhẹ hơn mà vẫn mượt).
//   Quay lại kiểu cũ: revert về THUMB_V 3, máy quản lý thấy số khác nên tự lưu lại theo kiểu cũ.
// v3 (13/11): idolPhotos thêm close = ảnh cận cỡ to, vì hồ sơ giờ hiện từng ảnh một, khung to, ảnh nhỏ 320px bị mờ
// v2 (09/11): thêm ang = các góc ảnh hồ sơ có (c cận, f toàn thân, s nghiêng) để tờ hồ sơ trên lineup ghi đúng tên góc
const THUMB_SIDE = 320, THUMB_Q = 0.7;
const BLUR_SIDE = 16, BLUR_Q = 0.5; // ảnh mờ giữ chỗ trên thẻ trong lúc ảnh nhỏ đang tải
const coverOf = (p) => p.close || p.full || p.side || "";
const ANG = [["c", "close"], ["f", "full"], ["s", "side"]];
async function thumbOf(src) {
  if (!src || !src.startsWith("data:")) return src || ""; // ảnh trên Storage: dùng luôn link (Storage tính dung lượng riêng)
  try { return await shrinkSrc(src, THUMB_SIDE, THUMB_Q); } catch (_) { return src; }
}
async function blurOf(src) {
  if (!src || !src.startsWith("data:")) return "";
  try { return await shrinkSrc(src, BLUR_SIDE, BLUR_Q); } catch (_) { return ""; }
}
const angOf = (p) => ["close", "full", "side"].filter((k) => p[k]).map((k) => k[0]).join("");
function publicIdol(body, blur, hasThumb, hasSpot) {
  const sh = body.show || {};
  const isPublic = !!(body.consent && body.consent.signed && body.consent.adult && body.active !== false);
  const out = {
    stageName: body.stageName || "", team: body.team || "", blur: blur || "", tb: !!hasThumb, hasSpot: !!hasSpot, ang: angOf(body.photos || {}),
    talents: body.talents || [], forte: body.forte || [], show: { height: !!sh.height, weight: !!sh.weight },
    active: body.active !== false, public: isPublic, updatedAt: Date.now(),
  };
  if (sh.height) out.height = body.height || "";
  if (sh.weight) out.weight = body.weight || "";
  return out;
}

const wrapSnap = (snap) => ({
  docs: snap.docs.map((d) => ({ id: d.id, exists: true, data: () => d.data() })),
  metadata: { fromCache: snap.metadata.fromCache },
});

function makeDb(staff) {
  const colRef = (name) => {
    if (name === "idols") {
      return staff ? collection(fs, "idolsPrivate") : query(collection(fs, "idols"), where("public", "==", true));
    }
    return collection(fs, name);
  };
  const docApi = (path) => {
    const [c, id] = path.split("/");
    if (c === "idols") {
      return {
        get: async () => { const s = await getDoc(doc(fs, (staff ? "idolsPrivate/" : "idols/") + id)); return { exists: s.exists(), data: () => s.data() }; },
        set: async (body) => {
          const p = body.photos || {};
          const cover = coverOf(p);
          const thumb = await thumbOf(cover);
          const pub = publicIdol(body, await blurOf(cover), !!thumb, !!cover);
          const b = writeBatch(fs), at = Date.now();
          b.set(doc(fs, "idolsPrivate/" + id), { ...body, thumb, thumbV: THUMB_V });
          b.set(doc(fs, "idols/" + id), pub);
          const put = (k, src) => src ? b.set(doc(fs, "idolPhotos/" + id + "__" + k), { public: pub.public, src, updatedAt: at }) : b.delete(doc(fs, "idolPhotos/" + id + "__" + k));
          put("t", thumb);
          ANG.forEach(([k, f]) => put(k, p[f] || ""));
          b.delete(doc(fs, "idolPhotos/" + id)); // doc kiểu cũ
          await b.commit();
        },
        delete: async () => {
          const b = writeBatch(fs);
          b.delete(doc(fs, "idolsPrivate/" + id));
          b.delete(doc(fs, "idols/" + id));
          ["", "__t", "__c", "__f", "__s"].forEach((x) => b.delete(doc(fs, "idolPhotos/" + id + x)));
          await b.commit();
        },
      };
    }
    const r = doc(fs, path);
    return {
      get: async () => { const s = await getDoc(r); return { exists: s.exists(), data: () => s.data() }; },
      set: (d) => setDoc(r, d),
      update: (d) => updateDoc(r, d),
      delete: () => deleteDoc(r),
    };
  };
  return {
    collection: (name) => ({
      onSnapshot: (next, err) => onSnapshot(colRef(name), (s) => next(wrapSnap(s)), err),
    }),
    doc: docApi,
    // Ảnh to của một promoter cho khung lớn trên lineup: chỉ gọi khi khách chọn người đó.
    getSpot: async (id) => { const s = await getDoc(doc(fs, "idolPhotos/" + id)); return s.exists() ? s.data() : null; }, // kiểu cũ
    // một ảnh: k = t (ảnh nhỏ trên thẻ), c, f, s (ảnh to cận, toàn thân, nghiêng). không có thì luật chặn đọc, trả về "".
    getPhoto: async (id, k) => { try { const s = await getDoc(doc(fs, "idolPhotos/" + id + "__" + k)); return s.exists() ? (s.data().src || "") : ""; } catch (_) { return ""; } },
    thumbV: THUMB_V,
    // Bàn đã có người đặt trong một ngày (tableHolds/{ngày}_{bàn}): công khai, chỉ có ngày, số bàn và mã đặt bàn.
    watchHolds: (date, next, err) => onSnapshot(
      query(collection(fs, "tableHolds"), where("date", "==", date)),
      (s) => next(s.docs.map((d) => { const h = d.data(); return { table: h.table, until: h.until || null, seated: !!h.seated, by: h.bookingId || "" }; })), err),
    // Lượt mở trang theo ngày (visits/{ngày} { date, n }): khách chỉ được cộng 1, chỉ quản lý đọc.
    countVisit: (date) => setDoc(doc(fs, "visits/" + date), { date, n: increment(1) }, { merge: true }),
    watchVisits: (fromDate, next, err) => onSnapshot(
      query(collection(fs, "visits"), where("date", ">=", fromDate)),
      (s) => next(s.docs.map((d) => { const x = d.data(); return { date: x.date, n: x.n || 0 }; })), err),
    // Phễu đặt bàn theo nguồn (funnel/{ngày}_{nguồn} { date, src, <bước>: số }): khách chỉ được cộng 1 vào một bước; script Google đọc để làm báo cáo tuần.
    countStep: (date, src, step) => setDoc(doc(fs, "funnel/" + date + "_" + src), { date, src, [step]: increment(1) }, { merge: true }),
    // Số khách đặt trước đã xác nhận theo ngày (idolLoad/{ngày}): công khai, chỉ có con số theo promoter.
    watchLoads: (fromDate, next, err) => onSnapshot(
      query(collection(fs, "idolLoad"), where("date", ">=", fromDate)),
      (s) => next(s.docs.map((d) => { const x = d.data(); return { date: x.date, counts: x.counts || {} }; })), err),
    // Dọn số công khai của các ngày đã qua (idolLoad, tableHolds) để người ngoài không đọc được lịch sử đặt bàn.
    // Chỉ quản lý xoá được (luật Firestore). Trả về số doc đã xoá.
    pruneBefore: async (name, date) => {
      const s = await getDocs(query(collection(fs, name), where("date", "<", date)));
      for (let i = 0; i < s.docs.length; i += 400) {
        const b = writeBatch(fs);
        s.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
        await b.commit();
      }
      return s.docs.length;
    },
    // Khách đăng ký voucher ưu đãi hằng tuần (vouchers/{id}): khách chỉ được tạo, chỉ quản lý đọc.
    createVoucher: (id, v) => setDoc(doc(fs, "vouchers/" + id), v),
    // Khách gửi đặt bàn kèm bàn muốn ngồi: ghi đặt bàn + giữ bàn trong một lần.
    // Luật bảo mật chặn giữ trùng: khách chỉ ghi đè được bàn đã quá giờ giữ mà chưa xếp khách vào.
    createBooking: async (bookingId, booking, holdId, hold) => {
      if (!holdId) return setDoc(doc(fs, "bookings/" + bookingId), booking);
      const hr = doc(fs, "tableHolds/" + holdId);
      const taken = () => { const e = new Error("taken"); e.code = "taken"; return e; };
      const active = (snap) => { if (!snap || !snap.exists()) return false; const h = snap.data(); return !!(h.seated || !h.until || h.until > Date.now()); };
      if (active(await getDoc(hr))) throw taken();
      const b = writeBatch(fs);
      b.set(doc(fs, "bookings/" + bookingId), booking);
      b.set(hr, hold);
      try { await b.commit(); }
      catch (e) { const cur = await getDoc(hr).catch(() => null); if (cur && cur.exists() && cur.data().bookingId !== bookingId) throw taken(); throw e; }
    },
    // Ghép, bỏ ghép bàn (quản lý): sửa các đơn và bàn đang giữ trong một giao dịch, hoặc xong hết hoặc không đổi gì.
    // take = bàn phải giữ, free = bàn mở lại, ids = các đơn được phép đang giữ những bàn đó. bàn có khách khác giữ thì báo "taken".
    regroup: ({ ids, docs, take, free }) => runTransaction(fs, async (tx) => {
      const ref = (k) => doc(fs, "tableHolds/" + k), cur = {};
      for (const k of [...Object.keys(take), ...free]) { const s = await tx.get(ref(k)); cur[k] = s.exists() ? s.data() : null; }
      const mine = (h) => ids.includes(h.bookingId);
      Object.keys(take).forEach((k) => { const h = cur[k];
        if (h && !mine(h) && (h.seated || !h.until || h.until > Date.now())) { const e = new Error("taken"); e.code = "taken"; e.table = h.table; throw e; } });
      Object.entries(docs).forEach(([id, d]) => tx.update(doc(fs, "bookings/" + id), d));
      Object.entries(take).forEach(([k, h]) => tx.set(ref(k), h));
      free.forEach((k) => { if (cur[k] && mine(cur[k])) tx.delete(ref(k)); });
    }),
    // Tích điểm (anh Minh 16–17/11). members/{sđt}: khách tự tham gia, chỉ tạo mới; luật chặn ghi đè và chặn đọc,
    // nên số đã tham gia rồi cũng báo như vừa tham gia ("had"), người ngoài không dò được số nào là thành viên.
    joinLoyalty: async (phone, m) => {
      try { await setDoc(doc(fs, "members/" + phone), m); return "new"; }
      catch (e) { if (e && (e.code === "permission-denied" || /permission/i.test(String(e.message || "")))) return "had"; throw e; }
    },
    // khách tick đồng ý nhận quảng cáo ở trang tham gia: mỗi số một dòng, khách chỉ tạo mới
    adsOk: (phone, d) => setDoc(doc(fs, "adsOk/" + phone), d),
    // các hàm dưới chỉ quản lý dùng được (luật chặn khách)
    memberOf: async (phone) => { const s = await getDoc(doc(fs, "members/" + phone)); return s.exists() ? s.data() : null; },
    pointsOf: async (phone) => {
      const s = await getDocs(query(collection(fs, "points"), where("phone", "==", phone)));
      return s.docs.map((d) => ({ ...d.data(), id: d.id }));
    },
    // sổ điểm trong trang quản lý: chỉ đọc, chỉ khi quản lý mở mục đó. from = ngày của đêm cũ nhất cần xem
    pointsAll: async (from) => {
      const list = async (q) => (await getDocs(q)).docs.map((d) => ({ ...d.data(), id: d.id }));
      const [members, points, nights] = await Promise.all([list(collection(fs, "members")),
        list(collection(fs, "points")), list(query(collection(fs, "nights"), where("date", ">=", from)))]);
      return { members, points, nights };
    },
    // cộng điểm cho một bàn: khoá theo đặt bàn (points/earn_{id}), mỗi bàn một lần; ghi luôn vào đặt bàn để thẻ bàn hiện "đã cộng"
    earnPoints: (bookingId, entry) => runTransaction(fs, async (tx) => {
      const r = doc(fs, "points/earn_" + bookingId);
      const cur = await tx.get(r);
      if (cur.exists()) { const e = new Error("used"); e.code = "used"; throw e; }
      tx.set(r, entry);
      tx.update(doc(fs, "bookings/" + bookingId), { pts: { phone: entry.phone, amount: entry.amount, points: entry.points, at: entry.at }, updatedAt: entry.at });
    }),
    // dùng điểm, sửa điểm: thêm một dòng, không sửa dòng cũ
    addPointsEntry: (id, entry) => setDoc(doc(fs, "points/" + id), entry),
    // trang điểm riêng của khách (blk46.com/diem/{mã}): chỉ số điểm và hạn dùng, không có số điện thoại
    setCard: (ma, d) => setDoc(doc(fs, "diem/" + ma), d),
    // chốt sổ đêm (19/11): nights/{ngày} khoá đêm đó. ghi mọi dòng cộng điểm của đêm cùng một lúc;
    // đặt bàn nào đã có dòng cộng (cộng tay, hoặc chốt trước đó) thì bỏ qua, không cộng lần hai.
    nightOf: async (date) => { const s = await getDoc(doc(fs, "nights/" + date)); return s.exists() ? s.data() : null; },
    closeNight: (date, night, entries) => runTransaction(fs, async (tx) => {
      const nr = doc(fs, "nights/" + date);
      const cur = await tx.get(nr);
      if (cur.exists()) { const e = new Error("closed"); e.code = "closed"; throw e; }
      const refs = entries.map((x) => doc(fs, "points/" + x.id));
      const snaps = [];
      for (const r of refs) snaps.push(await tx.get(r));
      const skipped = [];
      entries.forEach((x, i) => {
        if (snaps[i].exists()) { skipped.push(x.id); return; }
        tx.set(refs[i], x.entry);
        if (x.entry.bookingId) tx.update(doc(fs, "bookings/" + x.entry.bookingId), { pts: { phone: x.entry.phone, amount: x.entry.amount, points: x.entry.points, at: x.entry.at }, updatedAt: night.closedAt });
      });
      tx.set(nr, { ...night, earned: night.earned.filter((x) => !skipped.includes(x.id)), skipped });
      return skipped;
    }),
    // cộng bù (1/1/2027): các dòng đã cộng của một đêm, khách tham gia trong khoảng giờ, và ghi thêm dòng cho đêm đã chốt
    nightPoints: async (date) => (await getDocs(query(collection(fs, "points"), where("night", "==", date)))).docs.map((d) => ({ ...d.data(), id: d.id })),
    membersIn: async (a, z) => (await getDocs(query(collection(fs, "members"), where("joinedAt", ">=", a), where("joinedAt", "<", z)))).docs.map((d) => ({ ...d.data(), phone: d.id })),
    // khách vừa tham gia bằng mã qr riêng của một bàn (src = banSrc trong index.html)
    watchSrc: (src, next, err) => onSnapshot(query(collection(fs, "members"), where("src", "==", src)), (s) => next(s.docs.map((d) => ({ ...d.data(), phone: d.id }))), err),
    addNight: (date, entries, tin) => runTransaction(fs, async (tx) => {
      const refs = entries.map((x) => doc(fs, "points/" + x.id)), snaps = [], skipped = [];
      for (const r of refs) snaps.push(await tx.get(r));
      entries.forEach((x, i) => {
        if (snaps[i].exists()) { skipped.push(x.id); return; }
        tx.set(refs[i], x.entry);
        if (x.entry.bookingId) tx.update(doc(fs, "bookings/" + x.entry.bookingId), { pts: { phone: x.entry.phone, amount: x.entry.amount, points: x.entry.points, at: x.entry.at }, updatedAt: x.entry.bu });
      });
      if (tin && skipped.length < entries.length) tx.update(doc(fs, "nights/" + date), { sent: false });
      return skipped;
    }),
    // khách rời chương trình: xoá hồ sơ và mọi dòng điểm của số đó
    leaveLoyalty: async (phone) => {
      const s = await getDocs(query(collection(fs, "points"), where("phone", "==", phone)));
      const m = await getDoc(doc(fs, "members/" + phone)), ma = m.exists() && m.data().ma;
      const b = writeBatch(fs);
      s.docs.forEach((d) => b.delete(doc(fs, "points/" + d.id)));
      if (ma) b.delete(doc(fs, "diem/" + ma));
      b.delete(doc(fs, "members/" + phone));
      await b.commit();
    },
    // Gửi một lượt đánh giá: khoá mã bàn + idol, ghi lời nhắn và điểm trong cùng một giao dịch.
    submitReview: (redeemedId, reviewId, note, review) => runTransaction(fs, async (tx) => {
      const red = doc(fs, "redeemed/" + redeemedId);
      const cur = await tx.get(red);
      if (cur.exists() && cur.data().reviewId) { const e = new Error("used"); e.code = "used"; throw e; }
      tx.set(doc(fs, "notes/" + reviewId), note);
      tx.set(doc(fs, "reviews/" + reviewId), review);
      tx.set(red, { reviewId, at: review.createdAt });
    }),
  };
}

function makeAssets() {
  return {
    upload: async (file) => {
      // Gói miễn phí (Spark): nén ảnh và lưu thẳng trong Firestore.
      // Khi đã bật Blaze + Storage, đặt useStorage: true trong firebase-config.js.
      if (!firebaseConfig.useStorage) {
        const url = await compressImage(file, 640, 0.7);
        return { id: url, url };
      }
      const ext = (file.name && file.name.includes(".")) ? file.name.split(".").pop().toLowerCase() : "jpg";
      const path = "idols/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
      const r = ref(storage, path);
      await uploadBytes(r, file, { contentType: file.type || "image/jpeg" });
      const url = await getDownloadURL(r);
      return { id: url, url };
    },
  };
}

export const backend = {
  mode: "firebase",
  ready: authReady,
  login: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
  logout: () => signOut(auth),
};

export const claude = {
  use: async (name) => {
    const { user, staff } = await authReady;
    if (name === "db") return makeDb(staff);
    if (name === "user") return {
      canEdit: async () => staff,
      can: async () => staff,
      isOwner: async () => staff,
      email: async () => (user && user.email) || null,
    };
    if (name === "assets") return staff ? makeAssets() : null;
    return null;
  },
};
