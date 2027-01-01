/**
 * BLK46 · lưu danh sách đặt bàn mỗi đêm ra Google Sheet (Drive của blkhnoi46@gmail.com).
 *
 * Mỗi sáng chạy 1 lần: đăng nhập web promoter bằng tài khoản quản lý riêng cho script,
 * lấy mọi đặt bàn của ĐÊM HÔM TRƯỚC, ghi vào:
 *   BLK46 - Đặt bàn / 2026 / Tháng 11 / 07-11-2026 / Đặt bàn 07-11-2026 (Google Sheet)
 * Chạy lại cùng ngày thì ghi đè đúng file đó, không tạo file trùng.
 *
 * Cài đặt (làm 1 lần, xem hướng dẫn trong thread):
 *   Project Settings → Script Properties → thêm 2 dòng:
 *     BLK_EMAIL     = email tài khoản quản lý dành cho script
 *     BLK_PASSWORD  = mật khẩu tài khoản đó
 *   Rồi chạy hàm caiDatHangNgay() một lần để đặt lịch 7h sáng.
 *
 * Báo cáo tuần (thêm 14/11/2026): mỗi thứ 2 lúc 9h lưu tuần trước (thứ 2 → chủ nhật) vào
 *   BLK46 - Báo cáo tuần / 2026 / Báo cáo tuần 16-11-2026 đến 22-11-2026 (Google Sheet)
 * Chỉ có con số, không có tên hay số điện thoại khách. Chạy caiDatHangTuan() một lần để đặt lịch.
 * Muốn xem ngay tuần đang chạy: chạy baoCaoTuanNay().
 * Thêm 27/12/2026: khách ở lại web bao lâu (mốc 10 giây, 30 giây, 1 phút, 3 phút), xem hồ sơ promoter,
 * tin Zalo đã gửi, tích điểm. File báo cáo tuần cũng được chia sẻ quyền xem cho các email trong XEM_CUNG
 * (như file "Đặt bàn …"), để Claude đọc và nhắn tóm tắt cho anh Minh mỗi sáng thứ 2.
 * Thêm 1/1/2027: báo cáo điểm mỗi mùng 1 và dọn điểm quá 6 tháng, xem phần "báo cáo điểm hằng tháng".
 *
 * Chia sẻ quyền xem file "Đặt bàn …" (thêm 14/11/2026): mỗi lần lưu, file được chia sẻ quyền
 * Người xem cho các email trong Script Properties XEM_CUNG (nhiều email thì cách nhau dấu phẩy),
 * không gửi email thông báo. Email không nằm trong code vì repo này công khai.
 *   Cần bật 1 lần: trình soạn code → Dịch vụ (+) → Drive API → Thêm.
 *   File đã có từ trước: chạy chiaSeFileCu() một lần.
 * Script chỉ THÊM quyền xem cho đúng email đó, không đổi quyền nào khác, không bật chia sẻ bằng link.
 *
 * Nhắn Zalo xác nhận đặt bàn (thêm 27/11/2026): xem phần "Zalo" bên dưới. Mặc định tắt.
 *
 * Nhắn Zalo báo điểm sau mỗi đêm (thêm 29/12/2026): xem phần "Zalo: nhắn điểm" bên dưới. Mặc định tắt.
 *
 * Gửi mã đăng nhập để khách xem điểm trên web (thêm 1/1/2027): xem phần "Đăng nhập xem điểm" bên dưới. Mặc định tắt.
 *
 * Gom số khách tick đồng ý nhận quảng cáo (thêm 30/12/2026): xem hàm gomQuangCao_. Chạy cùng luuDemHomQua mỗi sáng.
 *
 * Khoá bàn đã cọc từ sheet cọc (thêm 21/12/2026): xem phần "Sheet cọc" bên dưới. Mặc định tắt.
 */

const CFG = {
  apiKey: "AIzaSyDWORkNubUiMOkk429kNSVcBBIXENRw_Tc",      // khoá web công khai (giống firebase-config.js)
  projectId: "blk46-promoter",
  referer: "https://blk46club.github.io/promoter/",       // khoá web chỉ nhận request từ trang này
  rootFolder: "BLK46 - Đặt bàn",
  weekFolder: "BLK46 - Báo cáo tuần",                     // thư mục riêng: báo cáo tuần không có số điện thoại khách
  runHour: 7,                                             // giờ chạy mỗi sáng (giờ Hà Nội)
  weekHour: 9,                                            // giờ chạy báo cáo tuần, sáng thứ 2
  tz: "Asia/Ho_Chi_Minh",
};

const STATUS_VI = { requested: "chờ xác nhận", confirmed: "đã xác nhận", seated: "đã đến", cancelled: "đã huỷ" };
const HEADER = ["giờ đến", "danh xưng", "tên khách", "số điện thoại", "số người", "bàn", "promoter",
  "trạng thái", "mã bàn", "tip (đ)", "tip từng promoter", "tip đã cộng bill", "giữ bàn đến", "nguồn", "ghi chú", "gửi đặt lúc"];
// độ rộng tối thiểu từng cột (px), cùng thứ tự HEADER; cột ghi chú cố định và xuống dòng
const COL_W = [80, 95, 170, 130, 85, 70, 150, 115, 90, 100, 210, 135, 110, 160, 280, 150];

/** Chạy mỗi sáng: lưu đêm hôm qua. */
function luuDemHomQua() {
  const d = new Date(Date.now() - 24 * 3600e3);
  luuNgay(Utilities.formatDate(d, CFG.tz, "yyyy-MM-dd"));
}

/** Lưu lại 1 ngày bất kỳ, ví dụ luuNgayTay() sau khi sửa ngày bên dưới. */
function luuNgayTay() { luuNgay("2026-11-07"); }

function luuNgay(iso) {
  const token = dangNhap_();
  const idolNames = tenPromoter_(token);
  const list = layDatBan_(token, iso);
  const tips = layTip_(token, list.map((b) => b.id));
  const rows = list.map((b) => { const t = tips[b.id] || { sum: 0, by: {}, n: 0, added: 0 }; return [
    b.time || "",
    b.salutation || "",
    b.guestName || "",
    b.phone ? "'" + b.phone : "",                 // giữ số 0 đầu
    b.guests || "",
    banCua_(b).join("+"),
    (b.idolIds || []).map((id) => idolNames[id] || id).join(", "),
    trangThai_(b),
    b.code || "",
    t.sum || "",
    Object.entries(t.by).map(([id, v]) => (idolNames[id] || id) + ": " + v.toLocaleString("vi-VN")).join(", "),
    t.n ? (t.added === t.n ? "đã cộng" : t.added ? "cộng " + t.added + "/" + t.n : "chưa cộng") : "",
    b.holdUntil ? Utilities.formatDate(new Date(Number(b.holdUntil)), CFG.tz, "HH:mm") : "",
    b.source === "web" ? "khách đặt trên web" : "quản lý tạo",
    b.note || "",
    b.createdAt ? Utilities.formatDate(new Date(Number(b.createdAt)), CFG.tz, "dd/MM/yyyy HH:mm") : "",
  ]; }).sort((a, b) => ((lateHour_(a[0]) ? "3" : "") + a[0]).localeCompare((lateHour_(b[0]) ? "3" : "") + b[0]));   // giờ sau 0h đứng cuối đêm

  const [y, m, dd] = iso.split("-");
  const label = dd + "-" + m + "-" + y;
  const folder = thuMuc_(thuMuc_(thuMuc_(thuMuc_(DriveApp.getRootFolder(), CFG.rootFolder), y), "Tháng " + Number(m)), label);
  const ss = fileSheet_(folder, "Đặt bàn " + label);
  const loiChiaSe = chiaSeXem_(ss.getId(), "Đặt bàn " + label);   // chia sẻ ngay sau khi tạo / mở file
  const sh = ss.getSheets()[0];
  sh.clear();
  sh.setName("đặt bàn");
  sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight("bold");
  // chữ khách gõ luôn vào Sheet dưới dạng chữ: ô bắt đầu bằng = + - @ thì thêm dấu ' phía trước
  rows.forEach((r) => r.forEach((c, i) => { if (typeof c === "string" && /^[=+\-@\t\r\n]/.test(c)) r[i] = "'" + c; }));
  if (rows.length) sh.getRange(2, 1, rows.length, HEADER.length).setValues(rows);
  else sh.getRange(2, 1).setValue("không có đặt bàn nào đêm này");
  if (rows.length) sh.autoResizeColumns(1, HEADER.length);
  COL_W.forEach((w, i) => sh.setColumnWidth(i + 1, i === 14 || !rows.length ? w : Math.max(w, sh.getColumnWidth(i + 1) + 20)));
  sh.getRange(1, 1, Math.max(rows.length, 1) + 1, HEADER.length).setVerticalAlignment("middle");
  sh.getRange(1, 15, Math.max(rows.length, 1) + 1, 1).setWrap(true);
  sh.setRowHeight(1, 30);
  const tong = rows.length, den = rows.filter((r) => r[7] === "đã đến").length, huy = rows.filter((r) => r[7].indexOf("đã huỷ") === 0).length;
  const tipSum = rows.reduce((s, r) => s + (Number(r[9]) || 0), 0);
  sh.getRange(rows.length + 3, 1, 1, 2).setValues([["tổng", tong + " đơn · " + den + " đã đến · " + huy + " huỷ · tip " + tipSum.toLocaleString("vi-VN") + "đ"]]).setFontWeight("bold");
  if (rows.length) sh.getRange(2, 10, rows.length, 1).setNumberFormat("#,##0");
  sh.setFrozenRows(1);
  console.log("đã lưu " + tong + " đơn vào " + ss.getUrl());
  let loiQC = "";
  try { gomQuangCao_(list, token); } catch (e) { loiQC = "đã lưu file đặt bàn nhưng chưa gom được số đồng ý quảng cáo: " + e.message; }
  // file đã lưu xong; chia sẻ lỗi thì báo lỗi để Apps Script ghi vào mục lỗi (lần chạy sau sẽ thử lại)
  if (loiChiaSe.length) throw new Error("đã lưu file nhưng chưa chia sẻ được: " + loiChiaSe.join("; "));
  if (loiQC) throw new Error(loiQC);
}

/* Số khách tự tick "cho quán dùng số này để hiện quảng cáo…" trong form đặt bàn (30/12/2026), kể cả đơn đã huỷ,
 * và ở trang tham gia tích điểm (31/12/2026, adsOk trong Firestore: khách lẻ quét mã tại quán).
 * File "Số khách đồng ý quảng cáo" trong thư mục BLK46 - Đặt bàn, chỉ blkhnoi46 mở được, script không tự chia sẻ:
 *   tab "danh sách": mỗi số một dòng, kèm lúc tick và câu khách đã đọc (Luật 91/2025 điều 28: quán phải chứng minh được).
 *     Khách gọi xin thôi: gõ x vào cột "đã rút". Đừng xoá dòng, xoá thì lần sau số đó có thể vào lại.
 *   tab "tải lên meta": chỉ số còn đồng ý, đúng định dạng Meta (phone, country). Script viết lại mỗi sáng.
 * Đơn thì dùng lại danh sách vừa đọc; trang tham gia thì đọc các số tick trong 7 ngày qua. Chưa có khách nào tick thì chưa tạo file. */
const CAU_QC = {
  1: "cho quán dùng số này để hiện quảng cáo của blk46 trên facebook, instagram, khoảng vài lần mỗi tuần.",
  2: "cho quán dùng số này để hiện quảng cáo của blk46 trên facebook, instagram.",
};
const COT_QC = ["số điện thoại", "tick lúc", "tick ở đâu (mã đơn)", "câu khách đã đọc", "đã rút (gõ x)"];
function gomQuangCao_(list, token) {
  const ms = (n) => ({ integerValue: String(n) }), nay = Date.now();
  let tg = [];
  try { tg = layKhoang_(token, "adsOk", "at", ms(nay - 7 * 864e5), ms(nay + 6e5)); }
  catch (e) { console.log("chưa đọc được số tick ở trang tham gia (luật Firestore đã dán bản mới chưa?): " + e.message); }
  const moi = list.filter((b) => b.source === "web" && b.ads)
    .concat(tg.map((x) => ({ phone: x.phone, ads: x.ads, createdAt: x.at, id: "tham gia tích điểm" }))).filter((b) => phone84_(b.phone));
  const root = thuMuc_(DriveApp.getRootFolder(), CFG.rootFolder), ten = "Số khách đồng ý quảng cáo";
  if (!moi.length && !root.getFilesByName(ten).hasNext()) return;
  const ss = fileSheet_(root, ten);
  const a = tabQC_(ss, 0, "danh sách"), b = tabQC_(ss, 1, "tải lên meta");
  let cu = a.getDataRange().getDisplayValues().slice(1).filter((r) => phone84_(r[0]));
  const co = new Set(cu.map((r) => phone84_(r[0])));
  const them = [];
  moi.sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0)).forEach((x) => {
    const p = phone84_(x.phone); if (co.has(p)) return; co.add(p);
    them.push(["0" + p.slice(2), Utilities.formatDate(new Date(Number(x.createdAt)), CFG.tz, "dd/MM/yyyy HH:mm"), x.id, CAU_QC[x.ads] || "bản " + x.ads, ""]);
  });
  a.getRange("A:E").setNumberFormat("@");                       // dạng chữ: giữ số 0 đầu
  a.getRange(1, 1, 1, COT_QC.length).setValues([COT_QC]).setFontWeight("bold");
  if (them.length) a.getRange(a.getLastRow() + 1, 1, them.length, COT_QC.length).setValues(them);
  a.setFrozenRows(1);
  const con = cu.concat(them).filter((r) => !String(r[4] || "").trim()).map((r) => [phone84_(r[0]), "VN"]);
  b.clear();
  b.getRange("A:B").setNumberFormat("@");
  b.getRange(1, 1, con.length + 1, 2).setValues([["phone", "country"]].concat(con));
  console.log("quảng cáo: thêm " + them.length + " số, đang có " + con.length + " số dùng được");
}
function tabQC_(ss, i, name) {
  const s = ss.getSheetByName(name);
  if (s) return s;
  return i === 0 && ss.getSheets().length === 1 && ss.getSheets()[0].getLastRow() === 0 ? ss.getSheets()[0].setName(name) : ss.insertSheet(name, i);
}

/* cột trạng thái. đơn đã cọc mà huỷ: ghi luôn giờ huỷ, quán giữ hay trả cọc (30/12/2026) */
function trangThai_(b) {
  if (b.merged) return "đã ghép vào đơn khác";
  const t = STATUS_VI[b.status] || b.status || "";
  if (b.status !== "cancelled" || !b.cancelledAt) return t;
  return t + " " + Utilities.formatDate(new Date(Number(b.cancelledAt)), CFG.tz, "HH:mm") +
    (b.deposit && b.depEnd ? " · " + (b.depEnd === "tra" ? "trả khách cọc " : "quán giữ cọc ") + Number(b.deposit).toLocaleString("vi-VN") + "đ" : "");
}

/** Chạy 1 lần: chia sẻ quyền xem (không gửi email) mọi file "Đặt bàn dd-mm-yyyy" đã có trong thư mục BLK46 - Đặt bàn. */
function chiaSeFileCu() {
  const it = DriveApp.getRootFolder().getFoldersByName(CFG.rootFolder);
  if (!it.hasNext()) { console.log("chưa có thư mục " + CFG.rootFolder); return; }
  let n = 0;
  const loi = [];
  const walk = (f) => {
    const fi = f.getFiles();
    while (fi.hasNext()) {
      const x = fi.next();
      if (x.getMimeType() === MimeType.GOOGLE_SHEETS && /^Đặt bàn \d{2}-\d{2}-\d{4}$/.test(x.getName())) { n++; loi.push(...chiaSeXem_(x.getId(), x.getName())); }
    }
    const sf = f.getFolders();
    while (sf.hasNext()) walk(sf.next());
  };
  walk(it.next());
  console.log("đã kiểm " + n + " file đặt bàn");
  if (loi.length) throw new Error("chưa chia sẻ được: " + loi.join("; "));
}

/** Đặt lịch chạy mỗi sáng. Chạy hàm này 1 lần. */
function caiDatHangNgay() {
  ScriptApp.getProjectTriggers().forEach((t) => { if (t.getHandlerFunction() === "luuDemHomQua") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("luuDemHomQua").timeBased().everyDays(1).atHour(CFG.runHour).inTimezone(CFG.tz).create();
  console.log("đã đặt lịch mỗi ngày khoảng " + CFG.runHour + "h sáng");
}

/* ---------- báo cáo tuần ---------- */

/** Lịch thứ 2 hằng tuần: lưu tuần vừa hết (thứ 2 → chủ nhật). */
function baoCaoTuanTruoc() { baoCaoTuan(isoAdd_(mondayOf_(todayVN_()), -7)); }
/** Chạy tay: tuần đang chạy, số tới lúc bấm (chạy lại thì ghi đè cùng file). */
function baoCaoTuanNay() { baoCaoTuan(mondayOf_(todayVN_())); }
/** Chạy tay một tuần bất kỳ: sửa ngày thứ 2 của tuần đó bên dưới. */
function baoCaoTuanTay() { baoCaoTuan("2026-11-09"); }

/** Đặt lịch báo cáo tuần. Chạy hàm này 1 lần. */
function caiDatHangTuan() {
  ScriptApp.getProjectTriggers().forEach((t) => { if (t.getHandlerFunction() === "baoCaoTuanTruoc") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("baoCaoTuanTruoc").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(CFG.weekHour).inTimezone(CFG.tz).create();
  console.log("đã đặt lịch báo cáo tuần: thứ 2, khoảng " + CFG.weekHour + "h sáng");
}

// các bước khách đi qua trên web (web chỉ đếm, không hiện số; số chỉ xem trong báo cáo tuần này)
const FX_STEPS = [["mo", "mở web"], ["t10", "ở lại từ 10 giây"], ["t30", "ở lại từ 30 giây"], ["t60", "ở lại từ 1 phút"], ["t180", "ở lại từ 3 phút"],
  ["prof", "xem hồ sơ promoter"], ["form", "mở form đặt bàn"], ["dien", "bắt đầu điền"], ["gui", "bấm gửi"], ["xong", "gửi xong"], ["goi", "bấm gọi hotline"], ["vform", "mở form voucher"], ["vc", "nhận voucher"]];
const FX_ERRS = [["e_dx", "quên chọn Mr/Miss"], ["e_ngay", "ngày sai hoặc đã qua"], ["e_gio", "giờ sai hoặc đã qua"], ["e_sdt", "số điện thoại sai"], ["e_ban", "bàn vừa có người"], ["e_full", "promoter đã kín"], ["e_mang", "lỗi mạng, chưa gửi được"]];
const SRC_NAMES = { "fb": "facebook (không gắn mã)", "ig": "instagram (không gắn mã)", "tiktok": "tiktok (không gắn mã)", "zalo": "zalo", "google": "google",
  "threads": "threads (không gắn mã)",
  "fb-ads": "quảng cáo facebook vào web", "ig-ads": "quảng cáo instagram vào web", "mess-fb": "link gửi trong tin nhắn facebook", "mess-ig": "link gửi trong tin nhắn instagram",
  "fb-bio": "trang facebook của quán", "ig-bio": "trang instagram của quán", "threads-bio": "trang threads của quán", "tiktok-bio": "trang tiktok của quán", "qr-ban": "qr tại bàn", "khong-ro": "không rõ (gõ địa chỉ, qr cũ…)", "chua-gan": "đặt khi chưa có mã nguồn", "quan-ly": "quản lý tạo (gọi điện, chat, tại quán)" };
const srcName_ = (v) => SRC_NAMES[v] || (/^nv-?\d+$/.test(v) ? "nhân viên " + v.replace(/^nv-?/, "") : v);
const WD_VI = ["chủ nhật", "thứ 2", "thứ 3", "thứ 4", "thứ 5", "thứ 6", "thứ 7"];

function baoCaoTuan(mon) {
  const token = dangNhap_();
  const sun = isoAdd_(mon, 6), next = isoAdd_(mon, 7), prev = isoAdd_(mon, -7);
  const ms = (iso) => Date.parse(iso + "T00:00:00+07:00");
  // tuần này + tuần trước (để so), mỗi loại một lần đọc
  let funnel = [];
  try { funnel = layKhoang_(token, "funnel", "date", { stringValue: prev }, { stringValue: next }); }
  catch (e) { console.log("chưa đọc được bộ đếm nguồn khách (chưa dán luật Firebase mới?): " + e.message); }
  const visits = layKhoang_(token, "visits", "date", { stringValue: prev }, { stringValue: next });
  const byNight = layKhoang_(token, "bookings", "date", { stringValue: prev }, { stringValue: next }).filter((b) => !b.merged);   // đơn đã ghép vào đơn khác: không đếm là đơn huỷ
  const bySent = layKhoang_(token, "bookings", "createdAt", { integerValue: String(ms(mon)) }, { integerValue: String(ms(next)) });
  const inWeek = (iso, a) => iso >= a && iso < isoAdd_(a, 7);

  const step = (a, k) => funnel.filter((x) => inWeek(x.date, a)).reduce((t, x) => t + (Number(x[k]) || 0), 0);
  const nights = (a) => byNight.filter((b) => inWeek(b.date || "", a));
  // ngày đã đo thời gian ở lại (có ít nhất một người qua mốc 10 giây): chỉ so các mốc với người mở web của những ngày này
  const moDo = (a) => { const fw = funnel.filter((x) => inWeek(x.date, a)), d = new Set(fw.filter((x) => x.t10).map((x) => x.date));
    return fw.filter((x) => d.has(x.date)).reduce((t, x) => t + (Number(x.mo) || 0), 0); };
  const sum = (a) => {
    const nb = nights(a), seated = nb.filter((b) => b.status === "seated");
    return {
      visits: visits.filter((v) => inWeek(v.date, a)).reduce((t, v) => t + (Number(v.n) || 0), 0),
      mo: step(a, "mo"), moT: moDo(a), t10: step(a, "t10"), t30: step(a, "t30"), t60: step(a, "t60"), t180: step(a, "t180"), prof: step(a, "prof"),
      form: step(a, "form"), dien: step(a, "dien"), gui: step(a, "gui"), xong: step(a, "xong"), goi: step(a, "goi"), vc: step(a, "vc"),
      don: nb.filter((b) => b.status !== "cancelled").length, web: nb.filter((b) => b.source === "web" && b.status !== "cancelled").length,
      den: seated.length, huy: nb.filter((b) => b.status === "cancelled").length,
      khach: seated.reduce((t, b) => t + (Number(b.guests) || 0), 0),
    };
  };
  const A = sum(mon), B = sum(prev);
  const Z = zaloTuan_(byNight, mon, prev), L = tichDiemTuan_(token, byNight, mon, prev);
  const pct = (x, y) => (y ? x / y : "");
  const now = Utilities.formatDate(new Date(), CFG.tz, "dd/MM/yyyy HH:mm");
  const done = Date.now() >= ms(next);
  const title = "BLK46 · báo cáo tuần " + dmy_(mon) + " đến " + dmy_(sun);
  const noFunnel = !funnel.some((x) => inWeek(x.date, mon));

  const folder = thuMuc_(thuMuc_(DriveApp.getRootFolder(), CFG.weekFolder), mon.slice(0, 4));
  const ss = fileSheet_(folder, "Báo cáo tuần " + dmy_(mon) + " đến " + dmy_(sun));

  /* 1. tổng quan: tuần này so với tuần trước */
  // mỗi dòng: [chữ, tuần này, tuần trước, kiểu]. kiểu: "" số, "%" tỉ lệ, "h" dòng tiêu đề, "đ" tiền
  const ofMo = (k) => [pct(A[k], A.mo), pct(B[k], B.mo)];
  // số mới từ 27/12 (thời gian ở lại, xem hồ sơ): tuần chưa đo thì để trống, không ghi 0
  const moi = (k) => [A.moT ? A[k] : "", B.moT ? B[k] : ""];
  const ofT = (k) => [A.moT ? pct(A[k], A.moT) : "", B.moT ? pct(B[k], B.moT) : ""];
  const ov = [
    ["TRUY CẬP", "", "", "h"],
    ["lượt mở web (đếm cũ: mỗi máy 1 lần / 30 phút)", A.visits, B.visits, ""],
    ["người mở web (bộ đếm nguồn khách)", A.mo, B.mo, ""],
    ["người mở web trong các ngày đã đo thời gian ở lại", ...moi("moT"), ""],
    ["ở lại từ 10 giây (chỉ tính lúc web đang mở trước mặt khách)", ...moi("t10"), ""],
    ["   tỉ lệ", ...ofT("t10"), "%"],
    ["ở lại từ 30 giây", ...moi("t30"), ""],
    ["   tỉ lệ", ...ofT("t30"), "%"],
    ["ở lại từ 1 phút", ...moi("t60"), ""],
    ["   tỉ lệ", ...ofT("t60"), "%"],
    ["ở lại từ 3 phút", ...moi("t180"), ""],
    ["   tỉ lệ", ...ofT("t180"), "%"],
    ["thời gian ở lại của người giữa (một nửa ở lâu hơn, ước theo mốc)", giuaMoc_(A), giuaMoc_(B), "t"],
    ["PHỄU ĐẶT BÀN (tỉ lệ = so với người mở web)", "", "", "h"],
    ["xem hồ sơ promoter", ...moi("prof"), ""],
    ["   tỉ lệ", A.moT ? pct(A.prof, A.mo) : "", B.moT ? pct(B.prof, B.mo) : "", "%"],
    ["mở form đặt bàn", A.form, B.form, ""],
    ["   tỉ lệ", ...ofMo("form"), "%"],
    ["bắt đầu điền form", A.dien, B.dien, ""],
    ["   tỉ lệ", ...ofMo("dien"), "%"],
    ["bấm gửi", A.gui, B.gui, ""],
    ["   tỉ lệ", ...ofMo("gui"), "%"],
    ["gửi đặt bàn xong trên web", A.xong, B.xong, ""],
    ["   tỉ lệ", ...ofMo("xong"), "%"],
    ["bấm gọi hotline", A.goi, B.goi, ""],
    ["nhận voucher", A.vc, B.vc, ""],
    ["ĐẶT BÀN (các đêm trong tuần, theo ngày khách đến)", "", "", "h"],
    ["bàn đặt (không tính huỷ)", A.don, B.don, ""],
    ["trong đó khách tự đặt trên web", A.web, B.web, ""],
    ["bàn khách đã đến", A.den, B.den, ""],
    ["tổng số người ở các bàn đã đến", A.khach, B.khach, ""],
    ["bàn huỷ", A.huy, B.huy, ""],
    ["ZALO XÁC NHẬN ĐẶT BÀN", "", "", "h"],
    ["tin gửi được (theo lúc gửi)", Z.A.ok, Z.B.ok, ""],
    ["tin lỗi, đã thôi thử (sau 3 lần)", Z.A.bo, Z.B.bo, ""],
    ["tin lỗi, còn đang thử lại", Z.A.thu, Z.B.thu, ""],
    ["phí ước tính (500đ/tin, chưa VAT)", Z.A.ok * 500, Z.B.ok * 500, "đ"],
    ["bàn đã xác nhận / đã đến của các đêm trong tuần", Z.A.can, Z.B.can, ""],
    ["   trong đó khách đã có tin Zalo", Z.A.co, Z.B.co, ""],
    ["   tỉ lệ có tin", pct(Z.A.co, Z.A.can), pct(Z.B.co, Z.B.can), "%"],
    ["TÍCH ĐIỂM", "", "", "h"],
    ["thành viên mới", L.A.moi, L.B.moi, ""],
    ["   trong đó qua link có mã nguồn", L.A.moiSrc, L.B.moiSrc, ""],
    ["lượt cộng điểm (bàn hoặc khách lẻ)", L.A.cong, L.B.cong, ""],
    ["điểm đã cộng", L.A.diem, L.B.diem, ""],
    ["tiền bill đã tính điểm", L.A.bill, L.B.bill, "đ"],
    ["lượt khách dùng điểm", L.A.dung, L.B.dung, ""],
    ["điểm khách dùng", L.A.diemDung, L.B.diemDung, ""],
    ["tiền giảm trên bill nhờ điểm", L.A.diemDung * 1000, L.B.diemDung * 1000, "đ"],
    ["dòng sửa điểm (cộng hoặc trừ tay)", L.A.sua, L.B.sua, ""],
    ["tin Zalo báo điểm đã gửi (theo đêm)", L.A.tin, L.B.tin, ""],
    ["phí tin báo điểm ước tính (300đ/tin, chưa VAT)", L.A.tin * 300, L.B.tin * 300, "đ"],
    ["đêm đã chốt sổ", L.A.chot, L.B.chot, ""],
    ["đêm có khách đến mà chưa chốt sổ", L.A.chuaChot.length, L.B.chuaChot.length, ""],
  ].map((r) => [r[0], r[1], r[2], r[3] !== "%" && r[3] !== "t" && typeof r[1] === "number" && typeof r[2] === "number" ? r[1] - r[2] : "", r[3]]);
  const s1 = tab_(ss, 0, "tổng quan");
  s1.getRange(1, 1).setValue(title).setFontWeight("bold").setFontSize(14);
  s1.getRange(2, 1).setValue((done ? "số chốt lúc " : "tuần chưa hết, số tới lúc ") + now + " · tuần trước = " + dmy_(prev) + " đến " + dmy_(isoAdd_(prev, 6)));
  if (noFunnel) s1.getRange(3, 1).setValue("tuần này chưa có số liệu bộ đếm nguồn khách (bộ đếm chạy từ khi dán luật Firebase mới).");
  if (Z.note) s1.getRange(4, 1).setValue(Z.note);
  s1.getRange(5, 1, 1, 4).setValues([["", "tuần này", "tuần trước", "chênh"]]).setFontWeight("bold");
  s1.getRange(6, 1, ov.length, 4).setValues(ov.map((r) => r.slice(0, 4)));
  ov.forEach((r, i) => {
    const g = s1.getRange(6 + i, 2, 1, 3);
    if (r[4] === "h") s1.getRange(6 + i, 1).setFontWeight("bold");
    else g.setNumberFormat(r[4] === "%" ? "0%" : r[4] === "đ" ? "#,##0\" đ\"" : r[4] === "t" ? "@" : "#,##0");
  });
  const ghiChu = [];
  if (L.loi) ghiChu.push("chưa đọc được số tích điểm (" + L.loi.slice(0, 120) + "): các dòng tích điểm đang là 0.");
  if (L.A.chuaChot.length) ghiChu.push("đêm chưa chốt sổ: " + L.A.chuaChot.map((d) => d.slice(8) + "/" + d.slice(5, 7)).join(", "));
  if (!A.moT && A.mo) ghiChu.push("chưa có số thời gian ở lại: web bắt đầu đo từ khi gộp bản 27/12/2026 và dán luật Firebase mới.");
  if (ghiChu.length) s1.getRange(7 + ov.length, 1, ghiChu.length, 1).setValues(ghiChu.map((x) => [x]));
  [420, 110, 110, 90].forEach((w, i) => s1.setColumnWidth(i + 1, w));

  /* 2. theo nguồn: khách đến từ đâu, dừng ở bước nào */
  const rows = {};
  const add = (src, k, n) => { const r = rows[src] = rows[src] || { src }; r[k] = (r[k] || 0) + n; };
  funnel.filter((x) => inWeek(x.date, mon)).forEach((x) => FX_STEPS.concat(FX_ERRS).forEach(([k]) => { if (x[k]) add(x.src || "khong-ro", k, Number(x[k])); }));
  bySent.forEach((b) => { const v = b.source === "web" ? (b.src || "chua-gan") : "quan-ly";
    add(v, "b_all", 1); if (b.status === "confirmed" || b.status === "seated") add(v, "b_ok", 1);
    if (b.status === "seated") add(v, "b_came", 1); if (b.status === "cancelled" && !b.merged) add(v, "b_huy", 1); });
  const list = Object.values(rows).sort((a, b) => (b.mo || 0) - (a.mo || 0) || (b.b_all || 0) - (a.b_all || 0));
  const head2 = ["nguồn", "mã"].concat(FX_STEPS.map((x) => x[1]), ["gửi xong / mở web", "bàn đặt trong tuần", "quản lý xác nhận", "khách đã đến", "huỷ"]);
  const line = (r, name, code) => [name, code].concat(FX_STEPS.map(([k]) => r[k] || 0), [pct(r.xong || 0, r.mo || 0), r.b_all || 0, r.b_ok || 0, r.b_came || 0, r.b_huy || 0]);
  const tot = { src: "tổng" }; list.forEach((r) => Object.keys(r).forEach((k) => { if (k !== "src") tot[k] = (tot[k] || 0) + r[k]; }));
  const body2 = list.map((r) => line(r, srcName_(r.src), r.src));
  if (list.length > 1) body2.push(line(tot, "tổng", ""));
  const s2 = tab_(ss, 1, "theo nguồn");
  s2.getRange(1, 1).setValue(title + " · theo nguồn").setFontWeight("bold");
  s2.getRange(2, 1).setValue("bước trên web: mỗi máy đếm 1 lần mỗi bước trong một phiên, nên ≈ số người. bàn đặt: tính theo lúc gửi trong tuần, trạng thái tới lúc chạy báo cáo.");
  s2.getRange(4, 1, 1, head2.length).setValues([head2]).setFontWeight("bold").setWrap(true);
  if (body2.length) {
    s2.getRange(5, 1, body2.length, head2.length).setValues(safe_(body2));
    s2.getRange(5, 3, body2.length, head2.length - 2).setNumberFormat("#,##0");
    s2.getRange(5, 3 + FX_STEPS.length, body2.length, 1).setNumberFormat("0%");
    if (list.length > 1) s2.getRange(4 + body2.length, 1, 1, head2.length).setFontWeight("bold");
  } else s2.getRange(5, 1).setValue("chưa có số liệu tuần này");
  s2.setColumnWidth(1, 260); s2.setColumnWidth(2, 110);
  for (let c = 3; c <= head2.length; c++) s2.setColumnWidth(c, 95);
  s2.setRowHeight(4, 48); s2.setFrozenRows(4); s2.setFrozenColumns(1);

  /* 3. lỗi khi bấm gửi: ô nào làm khách bị chặn */
  const s3 = tab_(ss, 2, "lỗi khi gửi");
  s3.getRange(1, 1).setValue(title + " · khách bị chặn khi bấm gửi").setFontWeight("bold");
  const errs = FX_ERRS.map(([k, l]) => [l, step(mon, k), step(prev, k)]);
  s3.getRange(3, 1, 1, 3).setValues([["lỗi", "tuần này", "tuần trước"]]).setFontWeight("bold");
  s3.getRange(4, 1, errs.length, 3).setValues(errs);
  [260, 110, 110].forEach((w, i) => s3.setColumnWidth(i + 1, w));

  /* 4. các đêm trong tuần (theo ngày khách đến) */
  const s4 = tab_(ss, 3, "các đêm");
  s4.getRange(1, 1).setValue(title + " · từng đêm (theo ngày khách đến)").setFontWeight("bold");
  const head4 = ["đêm", "bàn đặt", "khách tự đặt web", "quản lý tạo", "đã xác nhận", "đã đến", "số người đã đến", "huỷ", "còn chờ xác nhận"];
  const body4 = [];
  for (let i = 0; i < 7; i++) {
    const d = isoAdd_(mon, i), nb = byNight.filter((b) => b.date === d);
    if (!nb.length) continue;
    const live = nb.filter((b) => b.status !== "cancelled");
    body4.push([WD_VI[new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8))).getUTCDay()] + " " + d.slice(8) + "/" + d.slice(5, 7),
      live.length, live.filter((b) => b.source === "web").length, live.filter((b) => b.source !== "web").length,
      nb.filter((b) => b.status === "confirmed").length, nb.filter((b) => b.status === "seated").length,
      nb.filter((b) => b.status === "seated").reduce((t, b) => t + (Number(b.guests) || 0), 0),
      nb.filter((b) => b.status === "cancelled").length, nb.filter((b) => b.status === "requested").length]);
  }
  s4.getRange(3, 1, 1, head4.length).setValues([head4]).setFontWeight("bold").setWrap(true);
  if (body4.length) s4.getRange(4, 1, body4.length, head4.length).setValues(body4);
  else s4.getRange(4, 1).setValue("không có bàn nào cho các đêm tuần này");
  s4.setColumnWidth(1, 130); for (let c = 2; c <= head4.length; c++) s4.setColumnWidth(c, 100);
  s4.setRowHeight(3, 48);

  ss.setActiveSheet(s1);
  console.log("đã lưu báo cáo tuần " + dmy_(mon) + " đến " + dmy_(sun) + ": " + ss.getUrl());
  // chia sẻ quyền xem như file "Đặt bàn …" (file này không có tên hay số điện thoại khách)
  chiaSeXem_(ss.getId(), ss.getName()).forEach((e) => console.log("chưa chia sẻ được: " + e));
}

/* thời gian ở lại của người đứng giữa (một nửa khách ở lâu hơn), ước từ các mốc 10 giây, 30 giây, 1 phút, 3 phút */
function giuaMoc_(r) {
  if (!r.moT) return "";
  const half = r.moT / 2;
  if (r.t180 >= half) return "từ 3 phút trở lên";
  if (r.t60 >= half) return "1 đến 3 phút";
  if (r.t30 >= half) return "30 giây đến 1 phút";
  if (r.t10 >= half) return "10 đến 30 giây";
  return "dưới 10 giây";
}

/* Zalo trong tuần: đọc dấu "đã gửi" trong Script Properties (docDau_, giữ ZNS.keepDays ngày).
   tin tính theo lúc gửi; "có tin" tính theo bàn của các đêm trong tuần. */
function zaloTuan_(byNight, mon, prev) {
  const ms = (iso) => Date.parse(iso + "T00:00:00+07:00");
  const marks = docDau_(PropertiesService.getScriptProperties());
  const one = (a) => {
    const lo = ms(a), hi = ms(isoAdd_(a, 7)), r = { ok: 0, bo: 0, thu: 0, can: 0, co: 0 };
    Object.values(marks).forEach((m) => {
      if (!(m.at >= lo && m.at < hi)) return;
      if (m.ok) r.ok++; else if ((m.n || 0) >= ZNS.maxTries) r.bo++; else r.thu++;
    });
    byNight.filter((b) => b.date >= a && b.date < isoAdd_(a, 7) && (b.status === "confirmed" || b.status === "seated"))
      .forEach((b) => { r.can++; if ((marks[b.id] || {}).ok) r.co++; });
    return r;
  };
  const oldest = Date.now() - ZNS.keepDays * 864e5;
  const note = ms(prev) < oldest ? "zalo tuần trước có thể thiếu: script chỉ giữ dấu đã gửi " + ZNS.keepDays + " ngày." : "";
  return { A: one(mon), B: one(prev), note };
}

/* tích điểm trong tuần: members (joinedAt), points (at), nights (chốt sổ theo đêm). chỉ đếm, không ghi số khách. */
function tichDiemTuan_(token, byNight, mon, prev) {
  const ms = (iso) => Date.parse(iso + "T00:00:00+07:00"), next = isoAdd_(mon, 7);
  const int = (iso) => ({ integerValue: String(ms(iso)) });
  const dau = PropertiesService.getScriptProperties().getProperties();
  let mem = [], pts = [], nights = [], loi = "";
  try {
    mem = layKhoang_(token, "members", "joinedAt", int(prev), int(next));
    pts = layKhoang_(token, "points", "at", int(prev), int(next));
    nights = layKhoang_(token, "nights", "date", { stringValue: prev }, { stringValue: next });
  } catch (e) { loi = e.message; console.log("chưa đọc được số tích điểm: " + e.message); }
  const one = (a) => {
    const lo = ms(a), hi = ms(isoAdd_(a, 7)), e = isoAdd_(a, 7);
    const m = mem.filter((x) => x.joinedAt >= lo && x.joinedAt < hi);
    const p = pts.filter((x) => x.at >= lo && x.at < hi);
    const earn = p.filter((x) => x.kind === "earn"), use = p.filter((x) => x.kind === "use");
    const closed = nights.filter((n) => n.date >= a && n.date < e && n.status === "closed").map((n) => n.date);
    const seatedNights = [...new Set(byNight.filter((b) => b.status === "seated" && b.date >= a && b.date < e).map((b) => b.date))];
    return {
      moi: m.length, moiSrc: m.filter((x) => x.src).length,
      cong: earn.length, diem: earn.reduce((t, x) => t + (Number(x.points) || 0), 0), bill: earn.reduce((t, x) => t + (Number(x.amount) || 0), 0),
      dung: use.length, diemDung: use.reduce((t, x) => t - (Number(x.points) || 0), 0),
      sua: p.filter((x) => x.kind !== "earn" && x.kind !== "use").length,
      tin: Object.keys(dau).filter((k) => k.indexOf("DIEM_DEM_") === 0 && k.slice(9) >= a && k.slice(9) < e)
        .reduce((t, k) => t + Object.values(JSON.parse(dau[k])).filter((v) => v === 1).length, 0),
      chot: closed.length, chuaChot: seatedNights.filter((d) => !closed.includes(d) && d < todayVN_()).sort(),
    };
  };
  return { A: one(mon), B: one(prev), loi };
}

/* đọc một khoảng [lo, hi) của một trường, ví dụ date từ thứ 2 tới thứ 2 tuần sau */
function layKhoang_(token, col, field, lo, hi) {
  const f = (op, value) => ({ fieldFilter: { field: { fieldPath: field }, op, value } });
  const res = fs_(token, ":runQuery", { structuredQuery: { from: [{ collectionId: col }],
    where: { compositeFilter: { op: "AND", filters: [f("GREATER_THAN_OR_EQUAL", lo), f("LESS_THAN", hi)] } } } });
  return res.filter((x) => x.document).map((x) => doc_(x.document));
}

/* lấy tab thứ i (tạo nếu chưa có), xoá sạch, đặt tên */
function tab_(ss, i, name) {
  const all = ss.getSheets();
  const sh = all[i] || ss.insertSheet(name, i);
  sh.clear(); sh.setName(name);
  return sh;
}
/* chữ đưa vào Sheet: ô bắt đầu bằng = + - @ thì thêm dấu ' để Sheet không coi là công thức */
const safe_ = (rows) => rows.map((r) => r.map((c) => (typeof c === "string" && /^[=+\-@\t\r\n]/.test(c) ? "'" + c : c)));
const todayVN_ = () => Utilities.formatDate(new Date(), CFG.tz, "yyyy-MM-dd");
const isoAdd_ = (iso, n) => { const p = iso.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const mondayOf_ = (iso) => { const p = iso.split("-").map(Number); const dow = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay(); return isoAdd_(iso, -((dow + 6) % 7)); };
const dmy_ = (iso) => iso.slice(8) + "-" + iso.slice(5, 7) + "-" + iso.slice(0, 4);

/* ---------- Zalo: nhắn xác nhận đặt bàn cho khách (thêm 27/11/2026) ----------
 * Khi quản lý bấm "xác nhận" một đặt bàn trên web, trong vòng ~5 phút khách nhận 1 tin Zalo
 * theo mẫu đã được Zalo duyệt (ZBS template, trước gọi là ZNS). Mỗi đặt bàn chỉ gửi 1 lần.
 * Mặc định TẮT: thiếu Script Properties bên dưới thì không gửi gì, không báo lỗi.
 *
 * Script Properties (Project Settings → Script Properties). Không dán các giá trị này vào chat hay repo:
 *   ZALO_APP_ID      App ID của app trên developers.zalo.me
 *   ZALO_SECRET      Khóa bí mật (Secret Key) của app đó
 *   ZALO_REFRESH     Refresh Token lấy ở API Explorer. Script tự thay bằng token mới mỗi lần làm mới
 *   ZNS_TEMPLATE_ID  ID mẫu "xác nhận đặt bàn" sau khi Zalo duyệt
 *   ZNS_CHI_GUI      chạy thử: chỉ gửi cho các số này (cách nhau dấu phẩy), số khác bỏ qua
 *   ZNS_BAT          = co  → gửi cho mọi khách. Chưa có dòng này thì chỉ gửi cho số trong ZNS_CHI_GUI
 * Script tự ghi thêm: ZALO_ACCESS, ZALO_ACCESS_HET (token dùng tạm, 25 giờ), DAU_ZALO_1, 2, 3… (đơn nào đã nhắn)
 * và QUET_ZALO_NGAY (ngày đã quét bù). Đừng xoá các dòng DAU_ZALO: mất dấu thì khách bị nhắn lại.
 *
 * Quét bù (thêm 22/12/2026): Zalo chỉ cho gửi khi đêm đặt còn trong 7 ngày, nên đơn xác nhận sớm hơn
 * (ví dụ đơn 31/12 xác nhận ngày 22/12) không gửi được lúc xác nhận. Mỗi ngày một lần, sau 10h sáng,
 * script quét thêm mọi đơn đã xác nhận của 7 ngày tới và gửi đơn nào chưa có tin. Đơn đã gửi thì không gửi lại.
 *
 * Đêm có cọc (thêm 23/12/2026): mẫu tin nói "quán đã giữ bàn", nên đơn của các đêm trong ZNS.demCoc chỉ được
 * nhắn sau khi quán nhận cọc (quản lý bấm "đã nhận cọc", hoặc bàn có số tiền trong sheet cọc). Chỗ GA (trừ đêm ZNS.gaCoc) không cần
 * cọc (24/12/2026): quản lý bấm xác nhận là nhắn, như đêm thường. Giờ giữ bàn của đơn đã cọc
 * trong tin là ZNS.giuCoc theo quy định cọc, không phải mốc 8h sáng mà web dùng để khoá sơ đồ bàn.
 * Đơn nào chưa gửi được thì nhật ký ghi mã đơn và lý do.
 * kiemZaloCoc()   chạy tay, chỉ đọc: từng đơn đã cọc đã được nhắn chưa, chưa thì vì sao. Không gửi gì.
 * guiLaiTinCoc()  chạy tay, GỬI TIN THẬT: nhắn lại khách đã cọc từng nhận tin của bản cũ (ghi giữ bàn đến 08:00).
 *
 * Cách bật: thuZaloMot() gửi 1 tin mẫu tới số đầu tiên trong ZNS_CHI_GUI → nhận được thì chạy caiDatZalo()
 * (lịch 5 phút/lần). Tắt hẳn: chạy tatZalo().
 */
const ZNS = {
  sendUrl: "https://business.openapi.zalo.me/message/template",
  tokenUrl: "https://oauth.zaloapp.com/v4/oa/access_token",
  lookbackMin: 90,        // xem lại các đặt bàn được sửa trong 90 phút gần nhất (lịch chạy 5 phút, dư phòng khi lỡ lượt)
  maxDaysAhead: 7,        // Zalo chỉ cho gửi trong 7 ngày quanh ngày giao dịch
  maxTries: 3,            // gửi lỗi thì thử lại tối đa 3 lượt rồi thôi
  keepDays: 16,           // xoá dấu "đã gửi" cũ hơn 16 ngày (báo cáo tuần thứ 2 cần đủ 2 tuần để so)
  sweepHour: 10,          // quét bù mỗi ngày một lần, lượt đầu tiên sau giờ này (giờ Hà Nội)
  gaCoc: ["2026-12-31"],  // đêm mà chỗ GA cũng phải cọc (28/12: 1 triệu). sửa cùng lúc với GA_DEP trong public/index.html
  demCoc: ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31"],   // sửa cùng lúc với DEP_NIGHTS trong public/index.html
  giuCoc: "22:45",        // đã cọc thì quán giữ bàn tới giờ này. sửa cùng lúc với DEP_BY trong public/index.html (28/12: 22:30 → 22:45)
};

/** Lịch 5 phút/lần: tìm đặt bàn vừa được xác nhận và nhắn Zalo. */
function guiZaloXacNhan() {
  const p = PropertiesService.getScriptProperties();
  const cfg = znsCfg_(p);
  if (!cfg) return;                                        // chưa cài đủ → không làm gì
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;                         // lượt trước chưa chạy xong
  try {
    const now = Date.now(), today = todayVN_(), last = isoAdd_(today, ZNS.maxDaysAhead);
    const token = dangNhapNhanh_();
    const list = layKhoang_(token, "bookings", "updatedAt",
      { integerValue: String(now - ZNS.lookbackMin * 60e3) }, { integerValue: String(now + 60e3) });
    // quét bù mỗi ngày một lần: đơn của 7 ngày tới, kể cả đơn xác nhận từ trước khi đêm đó vào khung 7 ngày
    const quet = p.getProperty("QUET_ZALO_NGAY") !== today && Number(Utilities.formatDate(new Date(now), CFG.tz, "H")) >= ZNS.sweepHour;
    if (quet) {
      const seen = {};
      list.forEach((b) => { seen[b.id] = 1; });
      layKhoang_(token, "bookings", "date", { stringValue: today }, { stringValue: isoAdd_(last, 1) })
        .forEach((b) => { if (!seen[b.id]) list.push(b); });
    }
    let gui = 0, loi = 0;
    const dau = docDau_(p);
    const cho = [];                                        // đơn chưa gửi kèm lý do, để tra nhật ký khi khách hỏi
    list.forEach((b) => {
      if ((b.status !== "confirmed" && b.status !== "requested") || !b.date || b.date < today) return;
      const phone = phone84_(b.phone), st = dauGui_(dau, b, phone);
      if (st.ok || (st.n || 0) >= ZNS.maxTries) return;
      const lyDo = lyDoCho_(b, now, last);
      if (lyDo) { cho.push(maDat_(b) + " " + lyDo); return; }
      if (!cfg.all && !cfg.only.includes(phone)) { cho.push(maDat_(b) + " đang chạy thử, ZNS_BAT chưa phải là co"); return; }   // không đánh dấu
      const mau = duLieuMau_(b), r = guiMau_(p, cfg, phone, mau, b.id), so = phone.slice(-3);
      ghiDau_(p, b.id, r.ok ? { at: now, ok: 1, so, giu: mau.giu_den } : { at: now, so, n: (st.n || 0) + 1, err: r.err });
      r.ok ? gui++ : loi++;
      console.log((r.ok ? "đã gửi Zalo " : "chưa gửi được Zalo ") + b.id + " · " + an_(phone) + (r.ok ? "" : " · " + r.err));
    });
    if (gui || loi) console.log("Zalo: " + gui + " gửi được · " + loi + " lỗi");
    if (cho.length) console.log("chưa gửi: " + cho.join(" · "));
    if (quet) { p.setProperty("QUET_ZALO_NGAY", today); console.log("đã quét bù đơn 7 ngày tới (" + today + ")"); }
    donDauCu_(p, now);
    try { guiDiem_(p, cfg, token, now); } catch (e) { console.log("tin báo điểm lỗi, không ảnh hưởng tin đặt bàn: " + e.message); }
    try { thangDiem_(p, token, now); } catch (e) { console.log("báo cáo điểm tháng lỗi, một tiếng sau thử lại: " + e.message); }
  } finally { lock.releaseLock(); }
}

/* đơn đêm có cọc mà quán chưa nhận cọc. chỗ GA (GA1–GA6) chỉ cần cọc ở các đêm trong ZNS.gaCoc: sửa cùng lúc với depNeed trong public/index.html */
function choCoc_(b) {
  if (!ZNS.demCoc.includes(b.date) || b.deposit) return false;
  return !/^GA\d/i.test(String(b.table || "")) || ZNS.gaCoc.includes(b.date);
}

/* vì sao đơn này chưa được nhắn ("" = nhắn được ngay) */
function lyDoCho_(b, now, last) {
  if (b.status === "requested") return "chưa bấm xác nhận";
  if (choCoc_(b)) return "đêm có cọc, chưa nhận cọc";
  if (b.date > last) {
    const tu = isoAdd_(b.date, -ZNS.maxDaysAhead);
    return "đêm còn hơn " + ZNS.maxDaysAhead + " ngày, sẽ gửi sau " + ZNS.sweepHour + "h ngày " + tu.slice(8) + "/" + tu.slice(5, 7);
  }
  if (!arrivalMs_(b)) return "thiếu giờ đến";
  if (arrivalMs_(b) <= now) return "giờ đến đã qua";      // gồm khách vãng lai quản lý tạo lúc xếp bàn
  if (!phone84_(b.phone)) return "thiếu hoặc sai số điện thoại";
  return "";
}

/* dấu đã gửi của một đơn. đổi số điện thoại (sửa số sai, hoặc bàn trong sheet cọc đổi khách) thì tính là chưa gửi.
   chỉ nhớ 3 số cuối. dấu "số không hợp lệ" của bản trước 23/12 bỏ qua, để thêm số vào sau vẫn gửi được */
function dauGui_(dau, b, phone) {
  const st = dau[b.id] || {};
  if (st.so && phone && st.so !== phone.slice(-3)) return {};
  return st.err === "số điện thoại không hợp lệ" ? {} : st;
}

/* đơn của các đêm từ hôm nay tới 15 ngày sau, đang chờ hoặc đã xác nhận, xếp theo đêm rồi theo bàn */
function donSapToi_(today) {
  return layKhoang_(dangNhapNhanh_(), "bookings", "date", { stringValue: today }, { stringValue: isoAdd_(today, 16) })
    .filter((b) => b.status === "confirmed" || b.status === "requested")
    .sort((a, b) => (a.date + String(a.table || "")).localeCompare(b.date + String(b.table || "")));
}

/** Chạy tay, CHỈ ĐỌC: từng đơn đã cọc đã được nhắn Zalo chưa, chưa thì vì sao. Không in tên, số khách đã che. */
function kiemZaloCoc() {
  const p = PropertiesService.getScriptProperties(), cfg = znsCfg_(p);
  if (!cfg) { console.log("chưa đủ Script Properties của Zalo, script không gửi gì"); return; }
  const now = Date.now(), today = todayVN_(), last = isoAdd_(today, ZNS.maxDaysAhead), list = donSapToi_(today);
  const daQuet = p.getProperty("QUET_ZALO_NGAY") === today, luc = (ms) => Utilities.formatDate(new Date(ms), CFG.tz, "HH:mm dd/MM");
  let gui = 0, cu = 0, chua = 0;
  const dau = docDau_(p), coc = list.filter((b) => b.deposit);
  coc.forEach((b) => {
    const phone = phone84_(b.phone), st = dauGui_(dau, b, phone), lyDo = lyDoCho_(b, now, last);
    let kq;
    if (st.ok) { gui++; kq = "ĐÃ GỬI " + luc(st.at); if (!st.giu) { cu++; kq += " (bản cũ, có thể ghi giữ đến 08:00)"; } }
    else {
      chua++;
      kq = "CHƯA GỬI: " + ((st.n || 0) >= ZNS.maxTries ? "Zalo từ chối, " + st.err : lyDo ? lyDo :
        !cfg.all && !cfg.only.includes(phone) ? "đang chạy thử, ZNS_BAT chưa phải là co" :
          !daQuet || Number(b.updatedAt) > now - ZNS.lookbackMin * 60e3 ? "lượt chạy tới sẽ gửi" : "sẽ gửi sau " + ZNS.sweepHour + "h sáng mai");
      if (st.n && st.n < ZNS.maxTries) kq += " (lần trước Zalo báo " + st.err + ")";
    }
    console.log(b.date.slice(8) + "/" + b.date.slice(5, 7) + " · bàn " + (b.table || "?") + " · mã " + maDat_(b) + " · " + (phone ? an_(phone) : "không có số") + " · " + kq);
  });
  console.log("TỔNG: " + coc.length + " đơn đã cọc · " + gui + " đã gửi (" + cu + " tin bản cũ) · " + chua + " chưa gửi");
  console.log("đêm có cọc mà chưa nhận cọc: " + list.filter(choCoc_).length + " đơn, script không nhắn");
  console.log("quét bù hôm nay: " + (daQuet ? "đã chạy" : "chưa chạy"));
}

/** Chạy tay, GỬI TIN THẬT: nhắn lại khách đã cọc từng nhận tin của bản cũ, lần này giờ giữ bàn đúng. Mỗi đơn chỉ nhắn lại 1 lần. */
function guiLaiTinCoc() {
  const p = PropertiesService.getScriptProperties(), cfg = znsCfg_(p);
  if (!cfg) throw new Error("chưa đủ Script Properties của Zalo");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error("lượt khác đang chạy, chờ 1 phút rồi bấm lại");
  try {
    const now = Date.now(), today = todayVN_(), last = isoAdd_(today, ZNS.maxDaysAhead);
    let gui = 0, loi = 0;
    const dau = docDau_(p);
    donSapToi_(today).forEach((b) => {
      const phone = phone84_(b.phone), st = dauGui_(dau, b, phone);
      if (!b.deposit || !st.ok || st.giu || lyDoCho_(b, now, last) || (!cfg.all && !cfg.only.includes(phone))) return;
      const mau = duLieuMau_(b), r = guiMau_(p, cfg, phone, mau, b.id + "x2");
      if (r.ok) ghiDau_(p, b.id, { at: now, ok: 1, so: phone.slice(-3), giu: mau.giu_den });
      r.ok ? gui++ : loi++;
      console.log((r.ok ? "đã nhắn lại " : "chưa nhắn lại được ") + maDat_(b) + " · " + an_(phone) + (r.ok ? "" : " · " + r.err));
    });
    console.log("nhắn lại: " + gui + " gửi được · " + loi + " lỗi");
  } finally { lock.releaseLock(); }
}

/** Chạy tay sau khi Zalo duyệt mẫu: gửi 1 tin mẫu (dữ liệu giả) tới số đầu tiên trong ZNS_CHI_GUI. */
function thuZaloMot() {
  const p = PropertiesService.getScriptProperties();
  const cfg = znsCfg_(p);
  if (!cfg) throw new Error("chưa đủ Script Properties: ZALO_APP_ID, ZALO_SECRET, ZALO_REFRESH, ZNS_TEMPLATE_ID");
  if (!cfg.only.length) throw new Error("điền số của anh vào ZNS_CHI_GUI trước, ví dụ 0912345678");
  const d = new Date(Date.now() + 24 * 3600e3), iso = Utilities.formatDate(d, CFG.tz, "yyyy-MM-dd");
  const mau = { id: "bthuzalo" + Utilities.formatDate(new Date(), CFG.tz, "HHmmss"), salutation: "Mr", guestName: "Thử Zalo",
    date: iso, time: "22:30", guests: "4", table: "V1", holdUntil: new Date(iso + "T23:00:00+07:00").getTime() };
  const r = guiMau_(p, cfg, cfg.only[0], duLieuMau_(mau), mau.id);
  console.log(r.ok ? "đã gửi tin thử tới " + an_(cfg.only[0]) + ". mở Zalo trên máy đó để xem." : "chưa gửi được: " + r.err);
}

/** Chạy 1 lần để bật lịch 5 phút/lần. Chạy lại không tạo trùng. */
function caiDatZalo() {
  tatZalo();
  ScriptApp.newTrigger("guiZaloXacNhan").timeBased().everyMinutes(5).create();
  console.log("đã đặt lịch gửi Zalo 5 phút/lần");
}

/** Tắt gửi Zalo (xoá lịch). Script Properties giữ nguyên. */
function tatZalo() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "guiZaloXacNhan").forEach((t) => ScriptApp.deleteTrigger(t));
}

/* mã đặt bàn khách thấy trên web: 6 ký tự cuối của id */
const maDat_ = (b) => String(b.id).slice(-6).toUpperCase();

/* tên tham số phải trùng đúng tên trong mẫu đăng ký với Zalo */
function duLieuMau_(b) {
  const d = lateHour_(b.time) ? isoAdd_(b.date, 1) : b.date;      // khách tới 00:30 đêm 24: tin ghi đúng ngày trên lịch, 25
  const ngay = d.slice(8) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4);
  return {
    ten_khach: ((b.salutation ? b.salutation + " " : "") + (b.guestName || "")).trim().slice(0, 30) || "quý khách",
    ma_dat: maDat_(b),
    ngay_den: ngay,
    gio_den: b.time || "",
    so_khach: String(b.guests || "").slice(0, 3) || "chưa rõ",
    ban: String(b.table || "").toUpperCase().slice(0, 10) || "xếp khi đến",
    // đơn đã cọc: holdUntil là 8h sáng hôm sau (để khoá sơ đồ bàn), không phải giờ quán giữ bàn cho khách
    giu_den: b.deposit ? ZNS.giuCoc : b.holdUntil ? Utilities.formatDate(new Date(Number(b.holdUntil)), CFG.tz, "HH:mm") : (b.time || ""),
  };
}

function znsCfg_(p) {
  const v = (k) => String(p.getProperty(k) || "").trim();
  if (!v("ZALO_APP_ID") || !v("ZALO_SECRET") || !v("ZALO_REFRESH") || !v("ZNS_TEMPLATE_ID")) return null;
  return { appId: v("ZALO_APP_ID"), template: v("ZNS_TEMPLATE_ID"), all: v("ZNS_BAT").toLowerCase() === "co",
    only: v("ZNS_CHI_GUI").split(/[,;\n]+/).map(phone84_).filter(Boolean) };   // số có dấu cách vẫn được
}

/* gửi 1 tin; token hết hạn giữa chừng thì làm mới và thử lại 1 lần */
function guiMau_(p, cfg, phone, data, trackingId) {
  for (let lan = 0; lan < 2; lan++) {
    const r = UrlFetchApp.fetch(ZNS.sendUrl, { method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { access_token: tokenZalo_(p, lan > 0) },
      payload: JSON.stringify({ phone, template_id: cfg.template, template_data: data, tracking_id: String(trackingId).slice(0, 48) }) });
    let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { j = { error: "http" + r.getResponseCode(), message: r.getContentText().slice(0, 120) }; }
    if (Number(j.error) === 0) return { ok: true, msgId: (j.data || {}).msg_id };
    const tokenLoi = /token/i.test(String(j.message || "")) || [-124, -216].includes(Number(j.error));
    if (!tokenLoi || lan > 0 || cfg.giuToken) return { ok: false, tokenLoi, ma: Number(j.error), err: String(j.error) + " " + String(j.message || "").slice(0, 120) };
  }
}

/* access token dùng tạm 25 giờ; còn dưới 1 giờ thì đổi refresh token lấy cặp mới (refresh token cũ hết dùng được) */
function tokenZalo_(p, ep) {
  const het = Number(p.getProperty("ZALO_ACCESS_HET") || 0);
  if (!ep && p.getProperty("ZALO_ACCESS") && het - Date.now() > 3600e3) return p.getProperty("ZALO_ACCESS");
  const r = UrlFetchApp.fetch(ZNS.tokenUrl, { method: "post", muteHttpExceptions: true,
    contentType: "application/x-www-form-urlencoded", headers: { secret_key: p.getProperty("ZALO_SECRET") },
    payload: { refresh_token: p.getProperty("ZALO_REFRESH"), app_id: p.getProperty("ZALO_APP_ID"), grant_type: "refresh_token" } });
  let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { /* để báo lỗi bên dưới */ }
  if (!j.access_token || !j.refresh_token) {
    // không in token ra nhật ký; chỉ in mã lỗi Zalo trả về
    throw new Error("không làm mới được token Zalo (" + (j.error || r.getResponseCode()) + " " + String(j.error_description || j.message || "").slice(0, 120) +
      "). lấy Refresh Token mới ở API Explorer rồi dán đè vào ZALO_REFRESH.");
  }
  p.setProperties({ ZALO_ACCESS: j.access_token, ZALO_REFRESH: j.refresh_token,
    ZALO_ACCESS_HET: String(Date.now() + (Number(j.expires_in) || 90000) * 1000) });
  return j.access_token;
}

/* đăng nhập Firebase, nhớ 50 phút để lịch 5 phút không phải đăng nhập lại mỗi lượt */
function dangNhapNhanh_() {
  const c = CacheService.getScriptCache(), t = c.get("BLK_ID_TOKEN");
  if (t) return t;
  const token = dangNhap_();
  c.put("BLK_ID_TOKEN", token, 50 * 60);
  return token;
}

/* 0912345678 / +84 912 345 678 / 84912345678 → 84912345678; sai thì "" */
function phone84_(s) {
  let d = String(s || "").replace(/\D/g, "");
  if (/^0\d{9}$/.test(d)) d = "84" + d.slice(1);
  return /^84\d{9}$/.test(d) ? d : "";
}
const an_ = (phone) => phone.slice(0, 4) + "•••" + phone.slice(-3);   // nhật ký không in đủ số khách
/* ngày đặt là đêm khách tới (24/12): giờ trước 8h sáng là rạng sáng hôm sau. khớp với arrivalMs trên web */
const lateHour_ = (t) => /^0[0-7]:/.test(t || "");
const arrivalMs_ = (b) => /^\d{2}:\d{2}$/.test(b.time || "") ? new Date((lateHour_(b.time) ? isoAdd_(b.date, 1) : b.date) + "T" + b.time + ":00+07:00").getTime() : 0;

/* dấu "đã nhắn" của từng đơn: { mã đơn: { at, ok, so, giu } } hoặc { at, so, n, err }.
   31/12/2026: trước đây mỗi đơn một dòng ZNS_<mã đơn>, làm trang Thuộc tính tập lệnh đầy 50 dòng, anh Minh không thêm tay được nữa.
   giờ gộp nhiều đơn vào vài dòng DAU_ZALO_1, 2, 3… Google cho mỗi dòng tối đa 9 KB nên đầy DAU.coi ký tự thì sang dòng mới.
   dòng kiểu cũ vẫn được đọc, donDauCu_ chuyển dần sang dòng gộp: chép xong mới xoá, đứt giữa chừng cũng không mất dấu. */
const DAU = { ten: "DAU_ZALO_", coi: 6500, chuyen: 40 };
const dauCuKey_ = (k) => k.indexOf("ZNS_") === 0 && k !== "ZNS_TEMPLATE_ID" && k !== "ZNS_CHI_GUI" && k !== "ZNS_BAT";
function dauKho_(all) {
  return Object.keys(all).filter((k) => k.indexOf(DAU.ten) === 0).sort((a, b) => a.slice(DAU.ten.length) - b.slice(DAU.ten.length))
    .map((k) => ({ k, m: JSON.parse(all[k] || "{}") }));   // dòng hỏng thì dừng cả lượt, thà chưa nhắn còn hơn nhắn trùng
}
function docDau_(p) {
  const all = p.getProperties(), out = {};
  Object.keys(all).filter(dauCuKey_).forEach((k) => { try { const st = JSON.parse(all[k]); if (st && st.at) out[k.slice(4)] = st; } catch (e) { /* bỏ qua dòng lạ */ } });
  dauKho_(all).forEach((x) => Object.keys(x.m).forEach((id) => { if (!out[id] || (x.m[id].at || 0) >= (out[id].at || 0)) out[id] = x.m[id]; }));
  return out;
}
/* ghi ngay sau từng tin. đơn đã có dấu thì ghi đè đúng chỗ cũ */
function ghiDau_(p, id, st) { ghiNhieuDau_(p, { [id]: st }); }
function ghiNhieuDau_(p, moi) {
  const kho = dauKho_(p.getProperties()), doi = {};
  Object.keys(moi).forEach((id) => {
    let x = kho.find((y) => y.m[id]) || kho.find((y) => JSON.stringify(y.m).length < DAU.coi);
    if (!x) { x = { k: DAU.ten + (kho.reduce((n, y) => Math.max(n, Number(y.k.slice(DAU.ten.length)) || 0), 0) + 1), m: {} }; kho.push(x); }
    x.m[id] = moi[id]; doi[x.k] = x.m;
  });
  Object.keys(doi).forEach((k) => p.setProperty(k, JSON.stringify(doi[k])));
}

/* mỗi lượt chạy: chuyển dòng kiểu cũ sang dòng gộp, bỏ dấu quá ZNS.keepDays ngày. chỉ chạy khi đang giữ khoá của guiZaloXacNhan */
function donDauCu_(p, now) {
  const han = now - ZNS.keepDays * 864e5, all = p.getProperties(), gop = docDau_(p), chuyen = {}, xoa = [];
  Object.keys(all).filter(dauCuKey_).slice(0, DAU.chuyen).forEach((k) => {
    let st = null; try { st = JSON.parse(all[k]); } catch (e) { return; }
    if (!st || typeof st !== "object" || !st.at) return;                      // dòng lạ, không phải dấu của script: để nguyên
    if ((st.at || 0) >= han) chuyen[k.slice(4)] = gop[k.slice(4)];
    xoa.push(k);
  });
  if (Object.keys(chuyen).length) ghiNhieuDau_(p, chuyen);
  xoa.forEach((k) => p.deleteProperty(k));
  dauKho_(p.getProperties()).forEach((x) => {
    const cu = Object.keys(x.m).filter((id) => (x.m[id].at || 0) < han);
    if (!cu.length) return;
    cu.forEach((id) => delete x.m[id]);
    if (Object.keys(x.m).length) p.setProperty(x.k, JSON.stringify(x.m)); else p.deleteProperty(x.k);
  });
}

/* ---------- Đăng nhập xem điểm trên web (thêm 1/1/2027) ----------
 * Khách gõ số điện thoại ở blk46.com/diem → script gửi mã 6 số qua Zalo → khách nhập mã → web mở trang điểm riêng của số đó.
 * Không có mật khẩu. Khách bấm nút trong tin báo điểm thì vào thẳng, không cần mã.
 * Phần này chạy dạng "ứng dụng web" của Apps Script: Triển khai → Tuỳ chọn triển khai mới → Ứng dụng web.
 * Sửa code của phần này thì phải vào Quản lý các bản triển khai, chọn Phiên bản mới, web mới chạy theo bản mới.
 * Mặc định TẮT: chưa có DN_MAU_ID thì không gửi gì.
 *
 * Script Properties:
 *   DN_MAU_ID  ID mẫu "mã đăng nhập xem điểm" (loại Mẫu chứa mã xác thực, tham số otp) sau khi Zalo duyệt
 *   DN_TRAN    số tiền tối đa một tháng, tính bằng đồng. Không có dòng này thì dùng DN.tran
 *   DN_CHAN_DEM  script tự ghi "co" khi Zalo báo không cho gửi loại tin này lúc 22h–7h. Xoá dòng này để thử lại
 * Script tự ghi thêm DN_THANG: tháng này đã gửi bao nhiêu mã.
 * thuMaDangNhap()  chạy tay, GỬI 1 MÃ MẪU tới số đầu tiên trong ZNS_CHI_GUI.
 * kiemDangNhap()   chạy tay, chỉ đọc: đang bật hay tắt, tháng này đã gửi bao nhiêu mã, còn bao nhiêu tiền.
 */
const DN = {
  tran: 300000,           // anh Minh chốt 1/1/2027: tối đa 300.000đ một tháng, hết thì web ngừng gửi mã tới đầu tháng sau
  gia: 440,               // tiền một mã: 400đ và 10% VAT. Zalo đổi giá thì sửa ở đây
  hanMa: 300,             // mã dùng được 5 phút, khớp câu trong mẫu tin
  saiToiDa: 5,            // nhập sai 5 lần thì phải lấy mã mới
  cachGiay: 60,           // 60 giây mới được lấy mã tiếp
  moiSo: 3, moiSoGiay: 21600,   // mỗi số lấy tối đa 3 mã trong 6 giờ
  luot: 60, luotGiay: 600,      // cả web tối đa 60 lượt xin mã trong 10 phút
  cham: 2500,             // mọi lượt xin mã đều trả lời sau ít nhất 2,5 giây
};

/* mở link ứng dụng web bằng trình duyệt: thấy dòng này là đã triển khai đúng */
function doGet() { return dnTra_({ blk46: "đăng nhập xem điểm", bat: !!dnCfg_(PropertiesService.getScriptProperties()) }); }

/* web gọi vào đây. { v: "xin", so } → gửi mã; { v: "vao", so, ma } → đúng mã thì trả mã trang điểm của khách.
   số chưa tham gia cũng nhận câu trả lời y như số đã tham gia, nên không dùng trang này để dò được ai là khách của quán */
function doPost(e) {
  const dau = Date.now();
  let q = {};
  try { q = JSON.parse(e.postData.contents) || {}; } catch (x) { /* gói tin lạ: rơi xuống lỗi số điện thoại */ }
  const s84 = phone84_(q.so);
  if (!s84) return dnTra_({ loi: "so" });
  try { return dnTra_(q.v === "vao" ? dnVao_(s84, String(q.ma || "")) : dnXin_(s84, dau)); }
  catch (x) { console.log("đăng nhập xem điểm lỗi: " + x.message); return dnTra_({ loi: "ban" }); }
}

const dnTra_ = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const dnSo_ = (s84) => "0" + s84.slice(2);   // cách ghi số trong sổ thành viên

function dnCfg_(p) {
  const id = String(p.getProperty("DN_MAU_ID") || "").trim(), cfg = znsCfg_(p);
  return cfg && id ? { appId: cfg.appId, template: id, only: cfg.only, giuToken: true } : null;
}

/* khoá riêng của phần đăng nhập, không đụng khoá của lịch 5 phút: mỗi lúc chỉ một lượt được đọc và sửa bộ đếm */
function dnKhoa_(viec) {
  const k = LockService.getUserLock();
  if (!k.tryLock(8000)) throw new Error("nhiều người cùng lấy mã");
  try { return viec(); } finally { k.releaseLock(); }
}

/* bộ đếm tiền trong tháng. them = 1 giữ chỗ trước khi gửi (hết tiền thì trả false), them = -1 trả chỗ khi Zalo không gửi được */
function dnTran_(p) { const v = String(p.getProperty("DN_TRAN") || "").replace(/\D/g, ""); return v ? Number(v) : DN.tran; }
function dnThang_(p) { const t = todayVN_().slice(0, 7), x = JSON.parse(p.getProperty("DN_THANG") || "{}"); return x.t === t ? x : { t, n: 0 }; }
function dnDem_(p, them) {
  const x = dnThang_(p);
  if (them >= 0 && (x.n + 1) * DN.gia > dnTran_(p)) return false;
  if (them) { x.n = Math.max(0, x.n + them); p.setProperty("DN_THANG", JSON.stringify(x)); }
  return true;
}

function dnKhach_(token, so) { return layKhoang_(token, "members", "phone", { stringValue: so }, { stringValue: so + "~" })[0] || null; }

function dnXin_(s84, dau) {
  const p = PropertiesService.getScriptProperties(), cfg = dnCfg_(p), cache = CacheService.getScriptCache(), so = dnSo_(s84), h = maSo_("dn", so);
  if (!cfg) return { loi: "tat" };
  const gio = Number(Utilities.formatDate(new Date(), CFG.tz, "H")), khuya = gio >= 22 || gio < 7;
  const ma = dnMaMoi_();
  const chan = dnKhoa_(() => {
    const now = Date.now(), x = JSON.parse(cache.get("DN_X_" + h) || '{"n":0,"at":0}'), cho = DN.cachGiay - Math.floor((now - x.at) / 1000);
    if (x.n && cho > 0) return { loi: "cho", cho };
    if (!dnDem_(p, 0)) return { loi: "tran" };
    if (cache.get("DN_DEM") || (khuya && p.getProperty("DN_CHAN_DEM") === "co")) return { loi: "dem" };
    if (x.n >= DN.moiSo) return { loi: "nhieu" };
    const kl = "DN_LUOT_" + Math.floor(now / 1000 / DN.luotGiay), luot = Number(cache.get(kl) || 0);
    if (luot >= DN.luot) return { loi: "ban" };
    cache.put(kl, String(luot + 1), DN.luotGiay);
    cache.put("DN_X_" + h, JSON.stringify({ n: x.n + 1, at: now }), DN.moiSoGiay);
    cache.put("DN_M_" + h, JSON.stringify({ m: maSo_(ma, so), sai: 0, het: now + DN.hanMa * 1000 }), DN.hanMa);
    return null;
  });
  if (chan) return chan;
  if (dnKhach_(dangNhapNhanh_(), so)) {
    if (!dnKhoa_(() => dnDem_(p, 1))) return { loi: "tran" };
    let r = null;
    try { r = dnGui_(p, cfg, s84, ma); } finally { if (!r || !r.ok) dnKhoa_(() => dnDem_(p, -1)); }
    console.log((r.ok ? "đã gửi mã đăng nhập " : "chưa gửi được mã đăng nhập ") + an_(s84) + (r.ok ? "" : " · " + r.err));
    if (r.ma === -133) {   // zalo chặn giờ khuya: nhớ luôn, từ đó 22h–7h trả lời ngay cho mọi số, không gọi zalo nữa
      cache.put("DN_DEM", "1", 1800); if (khuya) p.setProperty("DN_CHAN_DEM", "co");
      return { loi: "dem" };
    }
  }
  Utilities.sleep(Math.max(0, DN.cham - (Date.now() - dau)));
  return { ok: 1, cho: DN.cachGiay };
}

/* access token còn hạn thì dùng luôn. sắp hết hạn hoặc Zalo báo token hỏng thì phải giữ khoá chung với lịch 5 phút rồi mới làm mới:
   refresh token chỉ dùng được một lần, hai nơi cùng làm mới là hỏng cả tin đặt bàn lẫn tin báo điểm */
function dnGui_(p, cfg, s84, ma) {
  const gui = (c) => guiMau_(p, c, s84, { otp: ma }, "dn" + Utilities.getUuid().replace(/-/g, ""));
  if (p.getProperty("ZALO_ACCESS") && Number(p.getProperty("ZALO_ACCESS_HET") || 0) - Date.now() > 3600e3) {
    const r = gui(cfg);
    if (!r.tokenLoi) return r;
  }
  const k = LockService.getScriptLock();
  if (!k.tryLock(15000)) return { ok: false, err: "đang chờ làm mới token Zalo" };
  try { return gui(Object.assign({}, cfg, { giuToken: false })); } finally { k.releaseLock(); }
}

function dnVao_(s84, ma) {
  const cache = CacheService.getScriptCache(), so = dnSo_(s84), h = maSo_("dn", so), key = "DN_M_" + h;
  const chan = dnKhoa_(() => {
    const now = Date.now(), x = JSON.parse(cache.get(key) || "null");
    if (!x || x.het <= now) return { loi: "het" };
    if (/^\d{6}$/.test(ma) && x.m === maSo_(ma, so)) { cache.remove(key); return null; }
    x.sai++;
    if (x.sai >= DN.saiToiDa) { cache.remove(key); return { loi: "het" }; }
    cache.put(key, JSON.stringify(x), Math.max(1, Math.ceil((x.het - now) / 1000)));
    return { loi: "sai", con: DN.saiToiDa - x.sai };
  });
  if (chan) return chan;
  const token = dangNhapNhanh_(), m = dnKhach_(token, so), now = Date.now();
  if (!m) return { loi: "het" };
  const s = soDu_(layKhoang_(token, "points", "phone", { stringValue: so }, { stringValue: so + "~" }), now);
  return { ok: 1, ma: trangDiem_(token, so, m, s, now) };
}

/* 6 số ngẫu nhiên, lấy từ mã UUID của Google chứ không dùng Math.random */
function dnMaMoi_() {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).map((x) => (x + 256) % 256);
  return ("000000" + ((b[0] * 16777216 + b[1] * 65536 + b[2] * 256 + b[3]) % 1000000)).slice(-6);
}

/** Chạy tay sau khi Zalo duyệt mẫu mã đăng nhập: gửi 1 mã mẫu tới số đầu tiên trong ZNS_CHI_GUI. Mã này không đăng nhập được. */
function thuMaDangNhap() {
  const p = PropertiesService.getScriptProperties(), c = dnCfg_(p);
  if (!c) throw new Error("chưa có DN_MAU_ID trong Script Properties");
  if (!c.only.length) throw new Error("điền số của anh vào ZNS_CHI_GUI trước, ví dụ 0912345678");
  const r = dnGui_(p, c, c.only[0], "482916");
  console.log(r.ok ? "đã gửi mã thử 482916 tới " + an_(c.only[0]) + ". mở Zalo trên máy đó để xem." : "chưa gửi được: " + r.err);
}

/** Chạy tay, CHỈ ĐỌC: tháng này đã gửi bao nhiêu mã đăng nhập, còn bao nhiêu tiền. */
function kiemDangNhap() {
  const p = PropertiesService.getScriptProperties(), n = dnThang_(p).n, tran = dnTran_(p), tien = (x) => String(x).replace(/\B(?=(\d{3})+$)/g, ".") + "đ";
  console.log(dnCfg_(p) ? "đăng nhập xem điểm đang BẬT" : "đăng nhập xem điểm đang TẮT: chưa có DN_MAU_ID");
  console.log("tháng này đã gửi " + n + " mã, khoảng " + tien(n * DN.gia) + " trên trần " + tien(tran) + ". còn gửi được " + Math.max(0, Math.floor(tran / DN.gia) - n) + " mã");
}

/* ---------- Zalo: nhắn điểm cho khách sau mỗi đêm (thêm 29/12/2026) ----------
 * Quy trình anh Minh duyệt 17/11 và 19/11: quản lý bấm "chốt sổ đêm" trên web, 10h sáng hôm sau mỗi khách đã tham gia
 * tích điểm nhận đúng 1 tin (cộng và dùng trong đêm gộp chung). Chốt sau 10h thì gửi ngay lượt chạy tới.
 * Nút trong tin mở trang riêng blk46.com/diem/<mã>: số điểm, hạn dùng, thể lệ. Không cần mật khẩu.
 * Tin chỉ có số điểm: không tên, không số tiền, phòng khi khách gõ nhầm số người khác. Sửa điểm sau khi đã gửi thì không nhắn đính chính.
 * Chạy chung lịch 5 phút của guiZaloXacNhan(), không phải đặt lịch mới. Mặc định TẮT.
 *
 * Script Properties:
 *   DIEM_MAU_ID  ID mẫu "báo điểm" sau khi Zalo duyệt. Chưa có dòng này thì không gửi gì
 *   DIEM_BAT     = co  → gửi cho mọi thành viên. Chưa có thì chỉ gửi cho số trong ZNS_CHI_GUI (chạy thử).
 *                bật tắt bằng cách chạy tay batZaloDiem() hoặc tatZaloDiem()
 * Script tự ghi thêm DIEM_DEM_<ngày>: ai của đêm đó đã nhận tin, chỉ lưu mã rút gọn, không lưu số điện thoại.
 * thuZaloDiem()   chạy tay, GỬI 1 TIN MẪU (số giả) tới số đầu tiên trong ZNS_CHI_GUI.
 * kiemZaloDiem()  chạy tay, chỉ đọc: các đêm vừa chốt sổ, ai đã nhận tin, ai chưa. Không gửi gì.
 */
const DIEM = {
  gioTu: 10, gioDen: 21,  // chỉ gửi từ 10h tới trước 21h
  hanGio: 48,             // quá 48 giờ kể từ giờ phải gửi thì thôi (mới bật thì không nhắn lại các đêm cũ)
  nghiPhut: 15,           // hết việc thì 15 phút mới xem lại, để không tốn lượt đọc Firestore
  moiLuot: 40,            // mỗi lượt gửi tối đa 40 tin, còn lại để lượt sau
  choGio: 12, thang: 6,   // giống PTS_WAIT_H và PTS_MONTHS trong public/index.html, sửa thì sửa cùng lúc
};

function guiDiem_(p, cfg, token, now) {
  const c = diemCfg_(p, cfg), gio = Number(Utilities.formatDate(new Date(now), CFG.tz, "H")), cache = CacheService.getScriptCache();
  if (!c || gio < DIEM.gioTu || gio >= DIEM.gioDen || cache.get("DIEM_XEM")) return;
  let luot = DIEM.moiLuot, conNua = false, gui = 0, loi = 0;
  demChoTin_(token, now).forEach((n) => {
    const key = "DIEM_DEM_" + n.date, dau = JSON.parse(p.getProperty(key) || "{}"), dem = diemDem_(token, n.date);
    let xong = true;
    Object.keys(dem).forEach((phone) => {
      const h = maSo_(n.date, phone), so = phone84_(phone);
      if (dau[h] === 1 || dau[h] <= -ZNS.maxTries) return;                  // 1 = đã gửi, số âm = số lần lỗi
      if (!c.all && !c.only.includes(so)) { xong = false; return; }         // đang chạy thử: để nguyên, không đánh dấu
      if (luot <= 0) { xong = false; conNua = true; return; }
      const mau = tinDiem_(token, n.date, phone, dem[phone], now);
      if (!mau) return;                                                     // đã rời chương trình, hoặc cộng trừ về 0
      luot--;
      const r = guiMau_(p, c, so, mau, "diem" + n.date.replace(/-/g, "") + h);
      dau[h] = r.ok ? 1 : (dau[h] || 0) - 1;
      p.setProperty(key, JSON.stringify(dau));                              // ghi ngay sau từng tin: lượt chạy có đứt giữa chừng cũng không gửi trùng
      if (r.ok) gui++; else { loi++; if (dau[h] > -ZNS.maxTries) xong = false; }
      console.log((r.ok ? "đã nhắn điểm " : "chưa nhắn được điểm ") + an_(so) + " · đêm " + n.date + (r.ok ? "" : " · " + r.err));
    });
    if (xong) fsGhi_(token, "nights/" + n.date, { sent: true, sentAt: now }, ["sent", "sentAt"]);
  });
  if (gui || loi) console.log("Zalo báo điểm: " + gui + " gửi được · " + loi + " lỗi");
  if (!conNua) cache.put("DIEM_XEM", "1", DIEM.nghiPhut * 60);
  const cu = isoAdd_(todayVN_(), -ZNS.keepDays);
  Object.keys(p.getProperties()).forEach((k) => { if (k.indexOf("DIEM_DEM_") === 0 && k.slice(9) < cu) p.deleteProperty(k); });
}

function diemCfg_(p, cfg) {
  const id = String(p.getProperty("DIEM_MAU_ID") || "").trim();
  if (!cfg || !id) return null;
  return { appId: cfg.appId, template: id, only: cfg.only, all: String(p.getProperty("DIEM_BAT") || "").trim().toLowerCase() === "co" };
}

/* các đêm đã chốt sổ, tới giờ gửi, chưa gửi xong, chưa quá hạn */
function demChoTin_(token, now) {
  const t = todayVN_();
  return layKhoang_(token, "nights", "date", { stringValue: isoAdd_(t, -7) }, { stringValue: isoAdd_(t, 1) })
    .filter((n) => n.status === "closed" && !n.sent && Number(n.sendAt) <= now && Number(n.sendAt) > now - DIEM.hanGio * 3600e3);
}

/* mọi dòng điểm của đêm (12h trưa tới 12h trưa hôm sau), gom theo số: { số: { cong, dung } }. dòng sửa tính vào phần cộng */
function diemDem_(token, date) {
  const a = Date.parse(date + "T12:00:00+07:00"), out = {};
  layKhoang_(token, "points", "at", { integerValue: String(a) }, { integerValue: String(a + 864e5) }).forEach((x) => {
    if (!phone84_(x.phone)) return;
    const o = out[x.phone] || (out[x.phone] = { cong: 0, dung: 0 }), n = Math.round(Number(x.points) || 0);
    if (x.kind === "use") o.dung -= n; else o.cong += n;
  });
  return out;
}

/* nội dung tin của một số, tính lại từ cả sổ điểm ngay trước khi gửi. null = không gửi */
function tinDiem_(token, date, phone, d, now) {
  const den = { stringValue: phone + "~" }, tu = { stringValue: phone };
  const m = d.cong > 0 || d.dung > 0 ? layKhoang_(token, "members", "phone", tu, den)[0] : null;
  if (!m) return null;
  const s = soDu_(layKhoang_(token, "points", "phone", tu, den), now);
  return mauDiem_(date, d, s, trangDiem_(token, phone, m, s, now));   // ghi trang trước rồi mới gửi tin, để bấm nút là có số
}

/* trang điểm riêng của khách: mã ngẫu nhiên tạo một lần, giữ trong hồ sơ thành viên. ghi số điểm mới nhất, trả về mã */
function trangDiem_(token, phone, m, s, now) {
  const ma = m.ma || Utilities.getUuid().replace(/-/g, "").toLowerCase();
  if (!m.ma) fsGhi_(token, "members/" + phone, { ma }, ["ma"]);
  fsGhi_(token, "diem/" + ma, { lo: JSON.stringify(s.lo), at: now });
  return ma;
}

/* tên tham số phải trùng đúng tên trong mẫu đăng ký với Zalo. ma_xem nằm trong link của nút: https://blk46.com/diem/<ma_xem> */
function mauDiem_(date, d, s, ma) {
  return {
    ngay_den: dmy_(date).replace(/-/g, "/"),
    diem_cong: String(Math.max(0, d.cong)),
    diem_dung: String(Math.max(0, d.dung)),
    tong_diem: String(s.tong),
    diem_het_han: s.next ? s.next.n + " điểm, ngày " + Utilities.formatDate(new Date(s.next.exp), CFG.tz, "dd/MM/yyyy") : "chưa có",
    ma_xem: ma,
  };
}

/* số dư theo từng lô, cùng cách tính với ptsBalance trong public/index.html: trừ lô sắp hết hạn trước, mỗi lô hết hạn sau 6 tháng.
   tổng = điểm dùng được + điểm vừa cộng đêm qua (dùng từ lần tới sau) */
function soDu_(list, now) {
  const cho = DIEM.choGio * 3600e3, lots = [], ngay = (ms) => Utilities.formatDate(new Date(ms), CFG.tz, "yyyy-MM-dd");
  list.slice().sort((a, b) => (a.at || 0) - (b.at || 0)).forEach((e) => {
    const n = Math.round(Number(e.points) || 0);
    if (n > 0) { lots.push({ at: e.at, exp: e.exp || hanDiem_(e.at), left: n }); return; }
    let need = -n;
    lots.slice().sort((a, b) => a.exp - b.exp).forEach((l) => {
      if (!need || !l.left || hetDiem_(l.exp) <= e.at || l.at > (e.kind === "use" ? e.at - cho : e.at)) return;
      const t = Math.min(l.left, need); l.left -= t; need -= t;
    });
  });
  let tong = 0, next = null;
  const lo = [];
  lots.sort((a, b) => a.exp - b.exp).forEach((l) => {
    if (!l.left || hetDiem_(l.exp) <= now) return;
    tong += l.left; lo.push([l.left, l.exp]);
    if (!next) next = { exp: l.exp, n: l.left }; else if (ngay(l.exp) === ngay(next.exp)) next.n += l.left;
  });
  return { tong, next, lo };
}

/* giống ptsExp và ptsEnd trong public/index.html: hạn tính từ đêm tới quán, dùng được tới 12h trưa hôm sau ngày ghi trên hạn */
function dauNgay_(ms) { return Math.floor((ms + 252e5) / 864e5) * 864e5 - 252e5; }
function hanDiem_(at) { return congThang_(dauNgay_(at - 432e5) + 864e5 - 1e3, DIEM.thang); }
function hetDiem_(exp) { return dauNgay_(exp) + 1296e5; }

/* cộng tháng theo lịch Hà Nội; ngày 31 sang tháng ít ngày hơn thì lấy ngày cuối tháng */
function congThang_(ms, n) {
  const d = new Date(ms + 7 * 3600e3), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, cuoi = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), cuoi), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) - 7 * 3600e3;
}

/* mã rút gọn của một số trong một đêm, để nhớ đã gửi mà không lưu số điện thoại */
function maSo_(date, phone) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, date + phone).slice(0, 5).map((b) => ("0" + ((b + 256) % 256).toString(16)).slice(-2)).join("");
}

/** Chạy tay sau khi Zalo duyệt mẫu báo điểm: gửi 1 tin mẫu (số điểm giả) tới số đầu tiên trong ZNS_CHI_GUI. */
function thuZaloDiem() {
  const p = PropertiesService.getScriptProperties(), c = diemCfg_(p, znsCfg_(p));
  if (!c) throw new Error("chưa có DIEM_MAU_ID trong Script Properties");
  if (!c.only.length) throw new Error("điền số của anh vào ZNS_CHI_GUI trước, ví dụ 0912345678");
  const now = Date.now(), mau = mauDiem_(isoAdd_(todayVN_(), -1), { cong: 150, dung: 0 }, { tong: 240, next: { exp: congThang_(now, 2), n: 90 } }, "thu");
  const r = guiMau_(p, c, c.only[0], mau, "diemthu" + now);
  console.log(r.ok ? "đã gửi tin báo điểm thử tới " + an_(c.only[0]) + ". mở Zalo trên máy đó để xem." : "chưa gửi được: " + r.err);
}

/** Chạy tay: bật tin báo điểm cho mọi thành viên. Không phải thêm dòng trong Script Properties. */
function batZaloDiem() {
  PropertiesService.getScriptProperties().setProperty("DIEM_BAT", "co");
  kiemZaloDiem();
}

/** Chạy tay: tắt tin báo điểm, chỉ còn số trong ZNS_CHI_GUI nhận (chạy thử). */
function tatZaloDiem() {
  PropertiesService.getScriptProperties().deleteProperty("DIEM_BAT");
  kiemZaloDiem();
}

/** Chạy tay, CHỈ ĐỌC: 7 đêm gần nhất đã chốt sổ chưa, ai đã nhận tin báo điểm. Số khách đã che. */
function kiemZaloDiem() {
  const p = PropertiesService.getScriptProperties(), c = diemCfg_(p, znsCfg_(p)), token = dangNhapNhanh_(), t = todayVN_();
  console.log(!c ? "đang TẮT: chưa có DIEM_MAU_ID" : c.all ? "đang BẬT cho mọi thành viên" : "đang CHẠY THỬ: chỉ gửi cho số trong ZNS_CHI_GUI");
  const list = layKhoang_(token, "nights", "date", { stringValue: isoAdd_(t, -7) }, { stringValue: isoAdd_(t, 1) });
  if (!list.length) console.log("7 đêm qua chưa có đêm nào chốt sổ, nên chưa có điểm để báo");
  list.forEach((n) => {
    const dau = JSON.parse(p.getProperty("DIEM_DEM_" + n.date) || "{}"), dem = diemDem_(token, n.date), so = Object.keys(dem);
    console.log("đêm " + dmy_(n.date) + " · " + so.length + " khách có điểm · " + (n.sent ? "đã gửi xong" : "giờ gửi " + Utilities.formatDate(new Date(Number(n.sendAt)), CFG.tz, "HH:mm dd/MM")));
    so.forEach((s) => {
      const st = dau[maSo_(n.date, s)];
      console.log("   " + an_(phone84_(s)) + " · +" + Math.max(0, dem[s].cong) + " −" + Math.max(0, dem[s].dung) + " · " + (st === 1 ? "ĐÃ GỬI" : st <= -ZNS.maxTries ? "Zalo từ chối 3 lần" : st < 0 ? "lỗi " + -st + " lần, sẽ thử lại" : "chưa gửi"));
    });
  });
}

/* ---------- báo cáo điểm hằng tháng, dọn điểm quá hạn (thêm 1/1/2027) ----------
 * Mùng 1 hằng tháng, sau 14h, lịch 5 phút của Zalo tự lưu file của tháng vừa hết (Google Sheet):
 *   BLK46 - Báo cáo điểm / 2026 / Báo cáo điểm 12-2026
 * Mùng 2 và mùng 3 ghi lại đúng file đó, để đêm chốt sổ muộn cũng có số. Mới dán code giữa tháng thì chạy bù một lần.
 * File không có tên khách, số điện thoại đã che 3 số giữa. Chia sẻ quyền xem cho XEM_CUNG như file báo cáo tuần.
 * Lưu xong lượt mùng 3 thì xoá khỏi sổ mọi dòng điểm quá 6 tháng, xem donDiem_.
 * Không phải đặt lịch hay thêm Script Properties. Script tự ghi DIEM_THANG = ngày chạy gần nhất.
 * baoCaoDiemNay()   chạy tay: file của tháng đang chạy, số tới lúc bấm. Không xoá gì.
 * xemDiemSapXoa()   chạy tay, CHỈ ĐỌC: các dòng điểm sẽ bị xoá ở lượt dọn tới.
 */
const THANG = {
  folder: "BLK46 - Báo cáo điểm",
  gio: 14,                                                // sau giờ chốt sổ và giờ nhắn điểm của đêm cuối tháng
  xongNgay: 3,                                            // ghi lại tới mùng 3, rồi mới dọn
  per: 100000, gain: 3,                                   // giống PTS_PER, PTS_GAIN trong public/index.html, sửa thì sửa cùng lúc
  x3: Date.parse("2026-12-30T12:00:00+07:00"),            // trước mốc này có đêm tính 1 điểm, có đêm tính 3 điểm
};
const demCua_ = (ms) => Utilities.formatDate(new Date(Number(ms) - 432e5), CFG.tz, "yyyy-MM-dd");   // đêm = 12h trưa tới 12h trưa hôm sau
const that_ = (x) => (Number(x.points) || 0) - (Number(x.cu) || 0);   // số điểm thật của dòng, kể cả phần đã trừ vào điểm quá hạn (xem donDiem_)
const luc_ = (ms) => ms ? Utilities.formatDate(new Date(Number(ms)), CFG.tz, "HH:mm dd/MM") : "";
const thangKe_ = (m, n) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

function thangDiem_(p, token, now) {
  const t = todayVN_(), ngay = Number(t.slice(8)), dau = p.getProperty("DIEM_THANG") || "", cache = CacheService.getScriptCache();
  if (Number(Utilities.formatDate(new Date(now), CFG.tz, "H")) < THANG.gio || dau === t) return;
  if (ngay > THANG.xongNgay && dau >= t.slice(0, 8) + "01") return;
  if (cache.get("DIEM_THANG_THU")) return;
  cache.put("DIEM_THANG_THU", "1", 3600);                 // lỗi giữa chừng thì một tiếng sau mới thử lại
  const so = docSoDiem_(token);
  baoCaoDiem_(token, so, thangKe_(t, -1), now);
  if (ngay >= THANG.xongNgay) donDiem_(token, so, now, false);
  p.setProperty("DIEM_THANG", t);
}

/** Chạy tay: báo cáo điểm của tháng đang chạy, số tới lúc bấm. Không xoá gì. */
function baoCaoDiemNay() { const token = dangNhapNhanh_(); baoCaoDiem_(token, docSoDiem_(token), todayVN_().slice(0, 7), Date.now()); }

/** Chạy tay, CHỈ ĐỌC: các dòng điểm quá hạn sẽ bị xoá ở lượt dọn tới. */
function xemDiemSapXoa() { const token = dangNhapNhanh_(); donDiem_(token, docSoDiem_(token), Date.now(), true); }

/* cả sổ điểm, gom theo số khách */
function docSoDiem_(token) {
  const den = { integerValue: String(Date.now() + 864e5) }, tu = { integerValue: "0" };
  const members = layKhoang_(token, "members", "joinedAt", tu, den), points = layKhoang_(token, "points", "at", tu, den), theoSo = {};
  points.forEach((x) => { (theoSo[x.phone] || (theoSo[x.phone] = [])).push(x); });
  return { members, points, theoSo };
}

function baoCaoDiem_(token, so, m, now) {
  const truoc = thangKe_(m, -1), sau = thangKe_(m, 1), tong = (l) => l.reduce((t, x) => t + that_(x), 0), la = (k) => (x) => x.kind === k;
  const nights = layKhoang_(token, "nights", "date", { stringValue: truoc + "-01" }, { stringValue: sau + "-01" });
  const dat = layKhoang_(token, "bookings", "date", { stringValue: truoc + "-01" }, { stringValue: sau + "-01" }).filter((b) => b.status === "seated" && !b.merged);
  const giu = {}, soMem = new Set(so.members.map((x) => x.phone || x.id));
  Object.keys(so.theoSo).forEach((s) => { giu[s] = soDu_(so.theoSo[s], now).tong; });

  const coDiem_ = (x) => x.moi.filter((s) => x.L.some((e) => e.kind === "earn" && e.phone === s)).length;   // khách mới có điểm ngay đêm tham gia
  const ky = (k) => {
    const dau = Date.parse(k + "-01T00:00:00+07:00"), cuoi = Date.parse(thangKe_(k, 1) + "-01T00:00:00+07:00"), dem = {};
    const L = so.points.filter((x) => demCua_(x.at).slice(0, 7) === k), E = L.filter(la("earn")), U = L.filter(la("use")), F = L.filter(la("fix"));
    const of = (d) => dem[d] || (dem[d] = { d, doc: null, ban: 0, L: [], moi: [] });
    so.members.forEach((x) => { const d = demCua_(x.joinedAt || 0); if (d.slice(0, 7) === k) of(d).moi.push(x.phone || x.id); });
    nights.forEach((n) => { if (n.date.slice(0, 7) === k) of(n.date).doc = n; });
    dat.forEach((b) => { if (b.date.slice(0, 7) === k && b.date < todayVN_()) of(b.date).ban++; });
    L.forEach((x) => of(demCua_(x.at)).L.push(x));
    const D = Object.keys(dem).sort().map((d) => dem[d]);
    const thay = {}, trung = [];
    E.forEach((x) => (x.bills || []).forEach((b) => { const key = (x.night || "") + b; if (thay[key] && thay[key] !== x.id) trung.push(x); thay[key] = x.id; }));
    let het = 0;
    Object.keys(so.theoSo).forEach((s) => soDu_(so.theoSo[s], dau).lo.forEach((l) => { if (hetDiem_(l[1]) <= cuoi) het += l[0]; }));
    return { D, L, E, U, F, het, moi: D.reduce((t, x) => t + x.moi.length, 0), moiCo: D.reduce((t, x) => t + coDiem_(x), 0),
      khach: new Set(E.map((x) => x.phone)).size, bill: E.reduce((t, x) => t + (Number(x.amount) || 0), 0),
      chua: D.filter((x) => !x.doc && x.ban).map((x) => x.d),
      lech: E.filter((x) => x.amount && x.points !== Math.floor(x.amount / THANG.per) * THANG.gain && !(x.at < THANG.x3 && x.points === Math.floor(x.amount / THANG.per))),
      trung, la: L.filter((x) => !soMem.has(x.phone)) };
  };
  const A = ky(m), B = ky(truoc), ten = m.slice(5) + "-" + m.slice(0, 4);
  const ss = fileSheet_(thuMuc_(thuMuc_(DriveApp.getRootFolder(), THANG.folder), m.slice(0, 4)), "Báo cáo điểm " + ten);
  const ghi = (i, name, head, rows, rong) => {
    const sh = tab_(ss, i, name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold").setWrap(true);
    if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(safe_(rows)).setVerticalAlignment("top");
    else sh.getRange(2, 1).setValue("tháng này chưa có");
    rong.forEach((w, c) => sh.setColumnWidth(c + 1, w));
    sh.setFrozenRows(1);
    return sh;
  };
  const noi = (l) => l.slice(0, 20).map((x) => an_(x.phone) + " đêm " + dmy_(demCua_(x.at))).join(", ");
  const s1 = ghi(0, "tổng quan", ["tháng " + ten + " (lập " + luc_(now) + ")", "tháng này", "tháng trước"], [
    ["khách mới tham gia", A.moi, B.moi],
    ["khách mới có điểm ngay đêm tham gia", A.moiCo, B.moiCo],
    ["đêm có khách", A.D.filter((x) => x.ban).length, B.D.filter((x) => x.ban).length],
    ["đêm đã chốt sổ", A.D.filter((x) => x.doc).length, B.D.filter((x) => x.doc).length],
    ["số lần cộng điểm", A.E.length, B.E.length],
    ["số khách được cộng điểm", A.khach, B.khach],
    ["tiền bill tính điểm (đ)", A.bill, B.bill],
    ["điểm cộng", tong(A.E), tong(B.E)],
    ["điểm khách dùng (1 điểm = 1.000đ)", -tong(A.U), -tong(B.U)],
    ["điểm quản lý sửa tay", tong(A.F), tong(B.F)],
    ["điểm hết hạn trong tháng", A.het, B.het],
    ["", "", ""],
    ["tổng khách đã tham gia, lúc lập file", so.members.length, ""],
    ["tổng điểm khách đang giữ, lúc lập file", Object.keys(giu).reduce((t, s) => t + giu[s], 0), ""],
    ["", "", ""],
    ["TỰ KIỂM", "", ""],
    ["đêm có khách mà chưa chốt sổ", A.chua.map(dmy_).join(", ") || "không có", ""],
    ["số điểm không khớp tiền bill", noi(A.lech) || "không có", ""],
    ["bill được cộng hai lần", noi(A.trung) || "không có", ""],
    ["điểm ghi cho số chưa tham gia", noi(A.la) || "không có", ""],
  ], [300, 260, 120]);
  s1.getRange(2, 2, 14, 2).setNumberFormat("#,##0").setHorizontalAlignment("left");
  s1.getRange(17, 1).setFontWeight("bold"); s1.getRange(18, 2, 4, 1).setWrap(true);
  const s2 = ghi(1, "từng đêm", ["đêm", "thứ", "bàn có khách", "chốt sổ lúc", "khách được cộng", "tiền bill tính điểm", "điểm cộng", "điểm dùng", "tin zalo", "khách mới tham gia", "khách mới có điểm đêm đó", "tổng khách tới đêm đó"], A.D.map((x) => {
    const E = x.L.filter(la("earn")), n = x.doc;
    return [dmy_(x.d), WD_VI[new Date(x.d + "T00:00:00Z").getUTCDay()], x.ban, n ? luc_(n.closedAt) : x.ban ? "CHƯA CHỐT" : "", new Set(E.map((e) => e.phone)).size,
      E.reduce((t, e) => t + (Number(e.amount) || 0), 0), tong(E), -tong(x.L.filter(la("use"))),
      !n ? "" : n.sent ? (E.length ? "đã gửi " + luc_(n.sentAt) : "không có khách") : now > Number(n.sendAt) + DIEM.hanGio * 3600e3 ? "quá " + DIEM.hanGio + " giờ, không gửi" : "chưa gửi xong",
      x.moi.length, coDiem_(x), so.members.filter((y) => demCua_(y.joinedAt || 0) <= x.d).length];
  }), [100, 80, 90, 110, 110, 140, 90, 90, 170, 90, 110, 110]);
  const K = so.members.map((x) => { const s = x.phone || x.id, l = A.L.filter((e) => e.phone === s); return { s, x, l, giu: giu[s] || 0 }; })
    .filter((k) => k.l.length || k.giu || demCua_(k.x.joinedAt || 0).slice(0, 7) === m).sort((a, b) => b.giu - a.giu);
  ghi(2, "từng khách", ["số khách (đã che)", "tham gia ngày", "điểm cộng trong tháng", "điểm trừ trong tháng", "đang giữ, lúc lập file"], K.map((k) => [an_(k.s), dmy_(demCua_(k.x.joinedAt || 0)),
    tong(k.l.filter((e) => that_(e) > 0)), -tong(k.l.filter((e) => that_(e) < 0)), k.giu]), [150, 120, 120, 120, 130]);
  const LOAI = { earn: "cộng theo bill", use: "dùng điểm", fix: "sửa tay" };
  const s4 = ghi(3, "từng lần", ["đêm", "số khách (đã che)", "loại", "bàn", "mã bàn", "tiền bill", "điểm", "hết hạn", "số phiếu", "lý do", "người ghi"],
    A.L.slice().sort((a, b) => a.at - b.at).map((e) => [dmy_(demCua_(e.at)), an_(e.phone), LOAI[e.kind] || e.kind || "", e.table || "", e.code || "", Number(e.amount) || "", that_(e),
      e.points > 0 ? dmy_(Utilities.formatDate(new Date(Number(e.exp) || hanDiem_(e.at)), CFG.tz, "yyyy-MM-dd")) : "", (e.bills || []).join(", "), e.reason || "", e.by || ""]),
    [100, 150, 110, 80, 90, 120, 70, 100, 200, 200, 180]);
  if (A.D.length) s2.getRange(2, 6, A.D.length, 1).setNumberFormat("#,##0");
  if (A.L.length) s4.getRange(2, 6, A.L.length, 1).setNumberFormat("#,##0");
  ss.setActiveSheet(s1);
  console.log("đã lưu báo cáo điểm tháng " + ten + ": " + ss.getUrl());
  chiaSeXem_(ss.getId(), ss.getName()).forEach((e) => console.log("chưa chia sẻ được: " + e));
}

/* dọn sổ: xoá mọi dòng quá 6 tháng. lần dùng điểm còn trong 6 tháng mà đã trừ vào điểm vừa xoá thì thay bằng dòng mới:
   points = phần trừ vào điểm còn hạn, cu = phần đã trừ vào điểm quá hạn (web và báo cáo cộng lại hai phần khi tính điểm khách đã dùng).
   luật Firestore không cho sửa dòng điểm, nên thay = xoá dòng cũ và tạo dòng mới trong cùng một lượt ghi.
   trước khi ghi tính lại số dư: điểm khách đang giữ lệch đi dù 1 điểm thì để nguyên khách đó và báo trong nhật ký. */
function donDiem_(token, so, now, chiXem) {
  const dau = "projects/" + CFG.projectId + "/databases/(default)/documents/points/", het = (x) => hetDiem_(Number(x.exp) || hanDiem_(x.at)) <= now;
  let loat = [], xoa = 0, khach = 0;
  const gui = () => { if (loat.length && !chiXem) fs_(token, ":commit", { writes: loat }); loat = []; };
  Object.keys(so.theoSo).forEach((s) => {
    const l = so.theoSo[s], bo = l.filter(het);
    if (!bo.length) return;
    const cu = truVaoCu_(l, het), thay = l.filter((x) => !het(x) && cu[x.id]).map((x) => {
      const o = {}, tong = (Number(x.cu) || 0) + cu[x.id];
      Object.keys(x).forEach((k) => { if (k !== "id") o[k] = x[k]; });
      return Object.assign(o, { points: Number(x.points) + cu[x.id], cu: tong, id: x.id.replace(/~\d+$/, "") + "~" + now, tu: x.id });
    });
    const con = l.filter((x) => !het(x) && !cu[x.id]).concat(thay);
    if (JSON.stringify(soDu_(con, now).lo) !== JSON.stringify(soDu_(l, now).lo)) { console.log("KHÔNG xoá " + an_(s) + ": xoá xong thì số dư lệch, cần xem lại"); return; }
    const ghi = bo.map((x) => ({ delete: dau + x.id }));
    thay.forEach((x) => { const f = Object.assign({}, x); delete f.id; delete f.tu; ghi.push({ delete: dau + x.tu }, { update: { name: dau + x.id, fields: fsFields_(f) }, currentDocument: { exists: false } }); });
    if (loat.length + ghi.length > 400) gui();            // một khách luôn nằm gọn trong một lượt ghi: được cả hoặc không gì cả
    loat = loat.concat(ghi); xoa += bo.length; khach++;
    if (chiXem) console.log(an_(s) + ": " + bo.map((x) => dmy_(demCua_(x.at)) + " " + (x.points > 0 ? "+" : "") + x.points).join(", "));
  });
  gui();
  console.log((chiXem ? "sẽ xoá " : "đã xoá ") + xoa + " dòng điểm quá 6 tháng của " + khach + " khách");
}

/* mỗi lần dùng (hoặc sửa bớt) đã trừ bao nhiêu vào các lô quá hạn. cùng cách trừ với soDu_ */
function truVaoCu_(list, het) {
  const cho = DIEM.choGio * 3600e3, lots = [], out = {};
  list.slice().sort((a, b) => (a.at || 0) - (b.at || 0)).forEach((e) => {
    const n = Math.round(Number(e.points) || 0);
    if (n > 0) { lots.push({ at: e.at, exp: e.exp || hanDiem_(e.at), left: n, cu: het(e) }); return; }
    let need = -n;
    lots.slice().sort((a, b) => a.exp - b.exp).forEach((l) => {
      if (!need || !l.left || hetDiem_(l.exp) <= e.at || l.at > (e.kind === "use" ? e.at - cho : e.at)) return;
      const t = Math.min(l.left, need); l.left -= t; need -= t;
      if (l.cu) out[e.id] = (out[e.id] || 0) + t;
    });
  });
  return out;
}

/* ---------- Sheet cọc → khoá bàn trên web (thêm 21/12/2026) ----------
 * Quản lý ghi bàn đã nhận cọc vào sheet cọc: mỗi đêm một tab, tên tab là ngày (24/12, 25/12, 31/12).
 * Tab phải có dòng tiêu đề với cột "Bàn" và cột "Cọc". Các cột "Tên khách", "Số lượng người", "Tgian lên",
 * "SĐT", "SALE" có thì lấy thêm, không có cũng được. Tab có tên không phải ngày thì bỏ qua.
 * Dòng nào có số bàn đúng sơ đồ (V1–V6, C1–C14, D1–D2, SV1–SV4, GA1–GA6) và có số tiền ở cột Cọc thì script:
 *   - tạo đặt bàn trên web: đã xác nhận, đã cọc, nguồn "sheet cọc", hiện trong trang quản lý như mọi đặt bàn;
 *   - khoá bàn đó trên sơ đồ khách tới 8h sáng hôm sau.
 * Xoá số cọc (hoặc xoá dòng) trong sheet: đặt bàn do script tạo chuyển "đã huỷ", bàn mở lại.
 * Đặt bàn khách đã đến (quản lý bấm "khách đã đến") thì script không đụng nữa.
 * Sửa trên web được giữ: script chỉ ghi lên web ô nào vừa đổi trong sheet kể từ lần đọc trước (trường sh của đơn), không kéo cả dòng về như cũ.
 * Quản lý ghép bàn trên web (28/12/2026, trường extra): dòng của bàn ghép trong sheet không tạo đơn mới. Đừng xoá số cọc của dòng nào.
 * Quản lý bấm huỷ trên web (30/12/2026, trường cancelledAt): dòng của khách đó còn trong sheet cũng không tạo lại đơn, bàn vẫn mở.
 *   Dòng đó đổi sang khách khác (khác số điện thoại, hoặc khác tên khi thiếu số) và có số cọc thì tạo đơn mới, đơn đã huỷ được chép riêng để giữ lịch sử cọc.
 * Bàn đang có khách khác giữ trên web thì script không ghi đè, chỉ ghi vào nhật ký để quản lý xử lý.
 * Chỉ đọc Firestore khi sheet có thay đổi (so dấu vân tay từng tab), để không tốn lượt đọc miễn phí.
 *
 * Cài đặt (1 lần):
 *   Script Properties → thêm COC_SHEET_ID = mã file sheet cọc (đoạn giữa /d/ và /edit trong link).
 *   File sheet cọc phải mở được bằng tài khoản chạy script (blkhnoi46). Link không cần để công khai.
 *   Chạy thuKhoaBan() để xem script đọc được gì (chỉ đọc, không ghi lên web), rồi chạy caiDatKhoaBan():
 *   khoá ngay khi sửa sheet + lịch 10 phút/lần dự phòng. Tắt: tatKhoaBan().
 */
const COC = {
  tables: ["V1", "V2", "V3", "V4", "V5", "V6", "C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10", "C11", "C12", "C13", "C14",
    "D1", "D2", "SV1", "SV2", "SV3", "SV4", "GA1", "GA2", "GA3", "GA4", "GA5", "GA6"],
  source: "sheet cọc",
  fields: ["guestName", "phone", "time", "guests", "note", "deposit"],   // các ô lấy từ sheet. thứ tự phải khớp sheetBase trên web
  every: 10,              // phút, lịch dự phòng
};

/** Lịch + mỗi lần sửa sheet cọc: đồng bộ bàn đã cọc lên web. */
function khoaBanDaCoc() { dongBoCoc_(false); }

/** Chạy tay: in ra script đọc được những bàn nào trong sheet cọc, không ghi gì lên web. */
function thuKhoaBan() { dongBoCoc_(true); }

/** Chạy tay sau khi sửa tay trên web mà muốn đồng bộ lại từ đầu (bỏ dấu vân tay đã nhớ). */
function khoaBanLaiTuDau() {
  const p = PropertiesService.getScriptProperties();
  Object.keys(p.getProperties()).filter((k) => k.indexOf("COC_HASH_") === 0).forEach((k) => p.deleteProperty(k));
  dongBoCoc_(false);
}

/** Chạy 1 lần: khoá bàn ngay khi sửa sheet cọc, thêm lịch 10 phút/lần dự phòng. Chạy lại không tạo trùng. */
function caiDatKhoaBan() {
  tatKhoaBan();
  const id = idSheetCoc_();
  ScriptApp.newTrigger("khoaBanDaCoc").forSpreadsheet(id).onEdit().create();
  ScriptApp.newTrigger("khoaBanDaCoc").timeBased().everyMinutes(COC.every).create();
  console.log("đã bật: khoá bàn khi sửa sheet cọc + lịch " + COC.every + " phút/lần");
  khoaBanDaCoc();
}

/** Tắt khoá bàn từ sheet cọc (xoá lịch). Bàn đã khoá giữ nguyên. */
function tatKhoaBan() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "khoaBanDaCoc").forEach((t) => ScriptApp.deleteTrigger(t));
}

function idSheetCoc_() {
  const id = String(PropertiesService.getScriptProperties().getProperty("COC_SHEET_ID") || "").trim();
  if (!id) throw new Error("chưa điền COC_SHEET_ID trong Script Properties");
  return id;
}

function dongBoCoc_(chiXem) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;                        // lượt khác đang chạy
  try {
    const p = PropertiesService.getScriptProperties();
    const night = Utilities.formatDate(new Date(Date.now() - 8 * 3600e3), CFG.tz, "yyyy-MM-dd");   // trước 8h sáng vẫn là đêm hôm trước
    const ss = SpreadsheetApp.openById(idSheetCoc_());
    const tabs = [];
    ss.getSheets().forEach((sh) => {
      const iso = ngayTab_(sh.getName(), night);
      if (!iso) { if (chiXem) console.log("tab \"" + sh.getName() + "\": tên không phải ngày, bỏ qua"); return; }
      if (iso < night) return;                             // đêm đã qua
      const r = docTabCoc_(sh);
      if (chiXem) {
        console.log("tab \"" + sh.getName() + "\" → đêm " + iso + (r.err ? ": " + r.err : ": " + (r.rows.length ?
          r.rows.map((x) => x.table + " cọc " + x.amt.toLocaleString("vi-VN")).join(", ") : "chưa có bàn nào ghi cọc")));
        return;
      }
      if (r.err) { console.log("tab \"" + sh.getName() + "\": " + r.err); return; }
      const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(r.rows), Utilities.Charset.UTF_8));
      if (p.getProperty("COC_HASH_" + iso) === hash) return;   // sheet không đổi từ lượt trước: không đọc Firestore
      tabs.push({ iso, rows: r.rows, hash });
    });
    if (chiXem || !tabs.length) return;
    const token = dangNhapNhanh_();
    tabs.forEach((t) => { dongBoDem_(token, t.iso, t.rows); p.setProperty("COC_HASH_" + t.iso, t.hash); });
  } finally { lock.releaseLock(); }
}

/* "24/12", "24-12", "24.12", "24/12/2026", "Noel 25/12" → yyyy-mm-dd. thiếu năm: lấy năm gần đêm nay nhất */
function ngayTab_(name, night) {
  const m = /(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?/.exec(String(name || ""));
  if (!m) return "";
  const d = Number(m[1]), mo = Number(m[2]);
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return "";
  const pad = (n) => String(n).padStart(2, "0");
  let y = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : Number(night.slice(0, 4));
  let iso = y + "-" + pad(mo) + "-" + pad(d);
  if (!m[3] && isoAdd_(iso, 0) !== iso) return "";        // ngày không có thật (31/11)
  if (!m[3] && iso < isoAdd_(night, -180)) iso = (y + 1) + "-" + pad(mo) + "-" + pad(d);   // tháng 1 xem từ tháng 12
  return isoAdd_(iso, 0) === iso ? iso : "";
}

/* đọc 1 tab: tìm dòng tiêu đề trong 10 dòng đầu, lấy các dòng có bàn hợp lệ và có số tiền ở cột Cọc */
function docTabCoc_(sh) {
  const v = sh.getDataRange().getDisplayValues();
  const norm = (x) => String(x || "").normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
  let h = -1, col = {};
  for (let i = 0; i < Math.min(10, v.length) && h < 0; i++) {
    const r = v[i].map(norm);
    const ban = r.indexOf("bàn"), coc = r.indexOf("cọc");
    if (ban < 0 || coc < 0) continue;
    h = i;
    const find = (re) => r.findIndex((c) => re.test(c));
    col = { ban, coc, ten: find(/^tên/), sdt: find(/^(sđt|sdt|số điện thoại)/), khach: find(/^(số lượng|số người|sl)/), gio: find(/^(tgian|thời gian|giờ)/), sale: find(/^sale/) };
  }
  if (h < 0) return { err: "không thấy dòng tiêu đề có cột \"Bàn\" và cột \"Cọc\"", rows: [] };
  const cell = (r, i) => (i >= 0 ? String(r[i] || "").trim() : "");
  const rows = [], seen = {};
  v.slice(h + 1).forEach((r) => {
    const table = String(cell(r, col.ban)).normalize("NFC").toUpperCase().replace(/^BÀN\s*/, "").replace(/[^A-Z0-9]/g, "").replace(/^([A-Z]+)0+(?=\d)/, "$1");
    if (COC.tables.indexOf(table) < 0 || seen[table]) return;
    const raw = cell(r, col.coc);
    let amt = /tr/i.test(raw) ? Math.round(parseFloat(raw.replace(",", ".").replace(/[^\d.]/g, "")) * 1e6) : Number(raw.replace(/\D/g, ""));
    if (!amt) return;
    if (amt < 1000) amt *= 1e6;                            // "2tr", "2,5tr", "2" → triệu đồng
    seen[table] = 1;
    const gio = /^([01]?\d|2[0-3])[:hH.]([0-5]\d)?/.exec(cell(r, col.gio));
    rows.push({ table, amt, ten: cell(r, col.ten).slice(0, 40), sdt: cell(r, col.sdt).replace(/\D/g, "").slice(0, 11),
      khach: cell(r, col.khach).replace(/\D/g, "").slice(0, 3), gio: gio ? String(gio[1]).padStart(2, "0") + ":" + (gio[2] || "00") : "",
      sale: cell(r, col.sale).slice(0, 40) });
  });
  return { rows };
}

/* đồng bộ 1 đêm: tạo / cập nhật / huỷ đặt bàn do script tạo, và giữ bàn trên sơ đồ */
function dongBoDem_(token, iso, rows) {
  const now = Date.now(), p = iso.split("-").map(Number), until = Date.UTC(p[0], p[1] - 1, p[2] + 1, 1, 0);   // 8h sáng hôm sau
  const idOf = (t) => "coc" + iso.replace(/-/g, "") + t.toLowerCase();
  const all = layDatBan_(token, iso);
  const holds = {};
  fs_(token, ":runQuery", { structuredQuery: { from: [{ collectionId: "tableHolds" }],
    where: { fieldFilter: { field: { fieldPath: "date" }, op: "EQUAL", value: { stringValue: iso } } } } })
    .filter((x) => x.document).map((x) => doc_(x.document)).forEach((h) => { holds[h.id] = h; });
  const byId = {};
  all.forEach((b) => { byId[b.id] = b; });
  const want = {};
  rows.forEach((r) => { want[idOf(r.table)] = 1; });
  let tao = 0, sua = 0, huy = 0, trung = 0, daCoc = 0, ghep = 0, huyWeb = 0;
  // huỷ trước: dòng không còn số cọc. đơn đang ghép thì mở hết các bàn của đơn; bàn ghép nào còn dòng cọc riêng được tạo lại ở vòng dưới
  all.filter((b) => b.source === COC.source && !want[b.id] && b.status === "confirmed").forEach((b) => {
    fsGhi_(token, "bookings/" + b.id, { status: "cancelled", updatedAt: now }, ["status", "updatedAt"]);
    b.status = "cancelled";
    banCua_(b).forEach((t) => { const hk = iso + "_" + t; if (holds[hk] && holds[hk].bookingId === b.id) { fsXoa_(token, "tableHolds/" + hk); delete holds[hk]; } });
    huy++;
  });
  rows.forEach((r) => {
    const id = idOf(r.table), cur = byId[id], hk = iso + "_" + r.table, song = !!cur && cur.status !== "cancelled";
    if (cur && cur.status === "seated") return;                       // khách đã đến: không đụng
    const chinh = cur && !song && cur.merged ? byId[cur.merged.into] : null;
    if (chinh && chinh.status === "seated") return;                    // đã ghép vào đơn khác và nhóm đó đang ngồi: quản lý tự mở bàn trên web
    const goc = song ? null : chinh || cur;
    if (goc && goc.status === "cancelled" && goc.cancelledAt) {         // quản lý đã bấm huỷ trên web: dòng cũ còn trong sheet không làm đơn sống lại
      if (!khachKhac_(cur, r)) { huyWeb++; return; }
      if (cur.cancelledAt) { const luu = Object.assign({}, cur); delete luu.id; fsGhi_(token, "bookings/huy" + now.toString(36) + id.slice(-6), luu); }   // cùng 6 ký tự cuối: giữ nguyên mã đặt bàn
    }
    const doiBan = song && banCua_(cur).indexOf(r.table) < 0;         // quản lý đã đổi khách sang bàn khác trên web: không kéo về bàn trong sheet
    if (!doiBan) {
      const other = all.find((b) => b.id !== id && banCua_(b).indexOf(r.table) >= 0 && b.status !== "cancelled" && !b.leftAt &&   // leftAt: khách đã về, bàn trống lại
        (b.status === "seated" || !b.holdUntil || Number(b.holdUntil) > now));
      const h = holds[hk];
      const hOther = h && h.bookingId !== id && (h.seated || !h.until || Number(h.until) > now);
      if (other || hOther) {
        if (other && other.deposit) { banCua_(other).indexOf(r.table) > 0 ? ghep++ : daCoc++; return; }   // bàn ghép của đơn đã cọc, hoặc khách web đã cọc bàn này: đúng rồi, không báo
        if (!song) { trung++; console.log("đêm " + iso + " bàn " + r.table + ": đang có khách khác giữ trên web (" + (other ? "mã " + String(other.id).slice(-6).toUpperCase() : "giữ bàn") + "), chưa khoá theo sheet. quản lý xem lại."); }
        return;
      }
    }
    const note = ("cọc ghi ở sheet" + (r.sale ? " · sale " + r.sale : "")).slice(0, 160);
    const body = { salutation: "", guestName: r.ten || "khách cọc " + r.table, phone: r.sdt, date: iso, time: r.gio, guests: r.khach,
      table: r.table, idolIds: [], note, status: "confirmed", source: COC.source, code: "", deposit: r.amt,
      depositAt: cur && cur.depositAt ? Number(cur.depositAt) : now, holdUntil: until, createdAt: cur && cur.createdAt ? Number(cur.createdAt) : now, updatedAt: now };
    const chu = (o) => COC.fields.map((k) => String(o[k] == null ? "" : o[k])), moi = chu(body);
    if (!song) {
      fsGhi_(token, "bookings/" + id, Object.assign({ sh: JSON.stringify(moi) }, body));
      tao++;
    } else {
      // so với lần đọc sheet trước (sh), không so với đơn trên web: ô nào sheet không đổi thì giữ bản quản lý sửa trên web
      const cu = cur.sh ? JSON.parse(cur.sh) : chu(cur), doi = {};
      COC.fields.forEach((k, i) => { if (moi[i] !== cu[i]) doi[k] = body[k]; });
      if ("deposit" in doi && banCua_(cur).length > 1) doi.deposit = Math.max(0, (Number(cur.deposit) || 0) + r.amt - (Number(cu[COC.fields.indexOf("deposit")]) || 0));   // đơn ghép: tiền cọc là tổng nhiều bàn, chỉ cộng phần chênh
      if (Object.keys(doi).length) {
        Object.assign(doi, { sh: JSON.stringify(moi), updatedAt: now });
        fsGhi_(token, "bookings/" + id, doi, Object.keys(doi));
        sua++;
      }
    }
    if (doiBan) return;
    const h = holds[hk];
    if (!h || h.bookingId !== id || Number(h.until) !== until)
      fsGhi_(token, "tableHolds/" + hk, { date: iso, table: r.table, bookingId: id, createdAt: now, until, seated: false });
  });
  console.log("sheet cọc đêm " + iso + ": " + rows.length + " bàn đã cọc · tạo " + tao + " · sửa " + sua + " · huỷ " + huy + (ghep ? " · " + ghep + " bàn ghép vào đơn khác trên web" : "") + (daCoc ? " · " + daCoc + " bàn đã cọc qua web" : "") + (huyWeb ? " · " + huyWeb + " dòng đã huỷ trên web, không khoá lại" : "") + (trung ? " · " + trung + " bàn trùng khách web" : ""));
}

/* dòng trong sheet đã đổi sang khách khác so với đơn cũ chưa. ghi thêm chữ "huỷ" vào tên thì vẫn là khách cũ */
function khachKhac_(cur, r) {
  const cu = cur.sh ? JSON.parse(cur.sh) : [cur.guestName, cur.phone], so = String(cu[1] || "").replace(/\D/g, "");
  if (r.sdt && so) return r.sdt !== so;
  const ten = (x) => String(x || "").normalize("NFC").trim().toLowerCase();
  return !!ten(r.ten) && !/huỷ|hủy/.test(ten(r.ten)) && ten(r.ten) !== ten(cu[0]);
}

/* ghi 1 document (PATCH). fields = chỉ ghi các trường này; không có thì ghi đè cả document */
function fsGhi_(token, path, obj, fields) {
  const base = "https://firestore.googleapis.com/v1/projects/" + CFG.projectId + "/databases/(default)/documents/";
  const mask = fields ? "?" + fields.map((f) => "updateMask.fieldPaths=" + encodeURIComponent(f)).join("&") : "";
  const r = UrlFetchApp.fetch(base + path + mask, { method: "patch", contentType: "application/json", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + token, Referer: CFG.referer }, payload: JSON.stringify({ fields: fsFields_(obj) }) });
  if (r.getResponseCode() !== 200) throw new Error("Firestore " + r.getResponseCode() + " khi ghi " + path + ": " + r.getContentText().slice(0, 200));
}

function fsXoa_(token, path) {
  const base = "https://firestore.googleapis.com/v1/projects/" + CFG.projectId + "/databases/(default)/documents/";
  const r = UrlFetchApp.fetch(base + path, { method: "delete", muteHttpExceptions: true, headers: { Authorization: "Bearer " + token, Referer: CFG.referer } });
  if (r.getResponseCode() !== 200) throw new Error("Firestore " + r.getResponseCode() + " khi xoá " + path);
}

function fsFields_(obj) {
  const enc = (v) => v === null || v === undefined ? { nullValue: null }
    : typeof v === "boolean" ? { booleanValue: v }
    : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
    : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } }
    : { stringValue: String(v) };
  const out = {};
  Object.keys(obj).forEach((k) => { out[k] = enc(obj[k]); });
  return out;
}

/* ---------- phần bên dưới không cần sửa ---------- */

function dangNhap_() {
  const p = PropertiesService.getScriptProperties();
  const email = p.getProperty("BLK_EMAIL"), pass = p.getProperty("BLK_PASSWORD");
  if (!email || !pass) throw new Error("chưa điền BLK_EMAIL / BLK_PASSWORD trong Script Properties");
  const r = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + CFG.apiKey, {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { Referer: CFG.referer },
    payload: JSON.stringify({ email, password: pass, returnSecureToken: true }),
  });
  const j = JSON.parse(r.getContentText());
  if (!j.idToken) throw new Error("đăng nhập không được: " + r.getContentText().slice(0, 300));
  return j.idToken;
}

function fs_(token, path, body) {
  const base = "https://firestore.googleapis.com/v1/projects/" + CFG.projectId + "/databases/(default)/documents";
  const opt = { method: body ? "post" : "get", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + token, Referer: CFG.referer } };
  if (body) { opt.contentType = "application/json"; opt.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(base + path, opt);
  if (r.getResponseCode() !== 200) throw new Error("Firestore " + r.getResponseCode() + ": " + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}

/* mọi bàn của một đơn: bàn chính trước, rồi các bàn ghép thêm trên web */
const banCua_ = (b) => [b.table].concat(b.extra || []).map((t) => String(t || "").toUpperCase()).filter((t, i, a) => t && a.indexOf(t) === i);

function val_(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(val_);
  if ("mapValue" in v) { const o = {}; Object.entries(v.mapValue.fields || {}).forEach(([k, x]) => o[k] = val_(x)); return o; }
  return null;
}
const doc_ = (d) => { const o = {}; Object.entries(d.fields || {}).forEach(([k, x]) => o[k] = val_(x)); o.id = d.name.split("/").pop(); return o; };

function layDatBan_(token, iso) {
  const res = fs_(token, ":runQuery", { structuredQuery: {
    from: [{ collectionId: "bookings" }],
    where: { fieldFilter: { field: { fieldPath: "date" }, op: "EQUAL", value: { stringValue: iso } } },
  } });
  return res.filter((x) => x.document).map((x) => doc_(x.document));
}

/* Tip khách để lại khi chấm điểm (notes/*: bookingId, idolId, tip, tipAdded). Chỉ quản lý đọc được. */
function layTip_(token, ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    const res = fs_(token, ":runQuery", { structuredQuery: {
      from: [{ collectionId: "notes" }],
      where: { fieldFilter: { field: { fieldPath: "bookingId" }, op: "IN",
        value: { arrayValue: { values: chunk.map((x) => ({ stringValue: x })) } } } },
    } });
    res.filter((x) => x.document).map((x) => doc_(x.document)).forEach((n) => {
      const tip = Number(n.tip) || 0; if (!tip) return;
      const o = out[n.bookingId] || (out[n.bookingId] = { sum: 0, by: {}, n: 0, added: 0 });
      o.sum += tip; o.by[n.idolId] = (o.by[n.idolId] || 0) + tip; o.n++; if (n.tipAdded) o.added++;
    });
  }
  return out;
}

function tenPromoter_(token) {
  const out = {};
  let page = "";
  do {
    const j = fs_(token, "/idolsPrivate?pageSize=300&mask.fieldPaths=stageName" + (page ? "&pageToken=" + page : ""));
    (j.documents || []).forEach((d) => { out[d.name.split("/").pop()] = val_((d.fields || {}).stageName) || ""; });
    page = j.nextPageToken || "";
  } while (page);
  return out;
}

/* thêm quyền Người xem cho các email trong XEM_CUNG, không gửi email thông báo. trả về danh sách lỗi (rỗng = ổn).
   ai đã có quyền (xem, sửa hay chủ file) thì bỏ qua, nên không bao giờ hạ hay nâng quyền của ai. */
function chiaSeXem_(fileId, name) {
  const emails = String(PropertiesService.getScriptProperties().getProperty("XEM_CUNG") || "")
    .split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (!emails.length) return [];
  if (typeof Drive === "undefined" || !Drive.Permissions) return [name + ": chưa bật dịch vụ Drive API (trình soạn code → Dịch vụ + → Drive API → Thêm)"];
  const v3 = typeof Drive.Permissions.create === "function";   // dịch vụ Drive bản v3 (mặc định) hoặc v2
  let have;
  try {
    const r = v3 ? Drive.Permissions.list(fileId, { fields: "permissions(emailAddress,role)" }) : Drive.Permissions.list(fileId);
    have = ((v3 ? r.permissions : r.items) || []).map((p) => String(p.emailAddress || "").toLowerCase());
  } catch (e) { return [name + ": không đọc được danh sách chia sẻ (" + e.message + ")"]; }
  const loi = [];
  emails.forEach((e) => {
    if (have.includes(e)) { console.log(name + ": " + e + " đã có quyền, giữ nguyên"); return; }
    try {
      if (v3) Drive.Permissions.create({ role: "reader", type: "user", emailAddress: e }, fileId, { sendNotificationEmail: false });
      else Drive.Permissions.insert({ role: "reader", type: "user", value: e }, fileId, { sendNotificationEmails: false });
      console.log(name + ": đã chia sẻ quyền xem cho " + e + " (không gửi email)");
    } catch (err) { loi.push(name + " → " + e + ": " + err.message); }
  });
  return loi;
}

function thuMuc_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function fileSheet_(folder, name) {
  const it = folder.getFilesByName(name);
  if (it.hasNext()) return SpreadsheetApp.open(it.next());
  const ss = SpreadsheetApp.create(name);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}
