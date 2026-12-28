#!/usr/bin/env node
/* Ghi sẵn lịch các đêm sắp tới vào HTML lúc đưa web lên blk46.com (kế hoạch SEO khi chuyển tên miền, việc 1).

Chạy sau bước xoá ghi chú:  node tools/ghi-san-lich.cjs _site/index.html [--strict] [--now 2026-12-18T09:00:00+07:00]

Vì sao: lịch đêm và dữ liệu Event cho Google hiện do JavaScript dựng. Bot AI (ChatGPT, Perplexity, Claude) chỉ đọc HTML,
không chạy JavaScript, nên không biết tối nay quán có gì. Lệnh này ghi sẵn vào HTML hai thứ:
1. <script type="application/ld+json" id="events-ld"> trong <head>: dữ liệu Event, sinh bằng đúng hàm eventsLD() của trang.
   Trang chạy lên thì eventsLD() xoá thẻ này và ghi lại theo giờ thật, nên không bao giờ có hai bản.
2. Một khối chữ ẩn (không hiện trên màn hình) trong <main id="app">: các đêm từ tối nay tới đêm có event xa nhất (ít nhất 2 tuần),
   tên đêm, guest dj, giờ mở, câu mô tả. Đúng những gì trang đang hiện. Trang chạy lên là khối này bị thay, giao diện không đổi.

Cách lấy dữ liệu: đọc thẳng các khai báo EVENTS, eventOn, closeOf, nightInfo, eventsLD... trong index.html rồi chạy trong máy ảo
của node (vm), nên lịch vẫn chỉ sửa ở một chỗ (EVENTS trong index.html).

Không có --strict: lỗi gì thì báo ::warning:: và để nguyên file, bước đưa web lên vẫn chạy (web chỉ thiếu phần ghi sẵn).
Có --strict (bước kiểm ở PR): lỗi là dừng với mã thoát 1, để thấy lỗi trước khi merge.
Chỉ dùng thư viện có sẵn của node, không cài gì thêm. */
"use strict";
const fs = require("fs");
const vm = require("vm");

const CAN = ["OPEN_FROM", "closeOf", "hanoiIso", "SITE_URL", "ART_NOEL", "PST_LDN", "EVENTS", "WD_FLY", "SAT_DEFAULT",
  "SAT_POSTERS", "SUN_DEFAULT", "SUN_POSTERS", "sunPoster", "nightDefault", "eventOn", "upcomingEvents", "pad2", "dowOfIso", "hoursOf", "eventsLD",
  "nightInfo", "DAY_FULL", "addDaysIso", "luText"];

const DAU_TRUOC_REGEX = new Set("(,=:[!&|?{};+-*%<>~^");

function boChuoi(s, j, q) { // j ở dấu mở, trả về vị trí ngay sau dấu đóng
  j++;
  while (j < s.length) { if (s[j] === "\\") { j += 2; continue } if (s[j] === q) return j + 1; if (s[j] === "\n") break; j++ }
  throw new Error("chuỗi không đóng");
}
function boTemplate(s, j) {
  j++;
  while (j < s.length) {
    const c = s[j];
    if (c === "\\") { j += 2; continue }
    if (c === "`") return j + 1;
    if (c === "$" && s[j + 1] === "{") { j = boMa(s, j + 2, "}"); continue }
    j++;
  }
  throw new Error("template không đóng");
}
function boRegex(s, j) {
  j++; let lop = false;
  while (j < s.length) {
    const c = s[j];
    if (c === "\\") { j += 2; continue }
    if (c === "[") lop = true; else if (c === "]") lop = false;
    else if (c === "/" && !lop) { j++; while (/[a-z]/.test(s[j] || "")) j++; return j }
    else if (c === "\n") break;
    j++;
  }
  throw new Error("regex không đóng");
}
function truocCoNghia(s, j) { let k = j - 1; while (k >= 0 && /\s/.test(s[k])) k--; return k < 0 ? "" : s[k] }
// đọc code từ j tới dấu ngoặc đóng `dong` cùng cấp, trả về vị trí ngay sau nó
function boMa(s, j, dong) {
  let sau = 0;
  while (j < s.length) {
    const c = s[j];
    if (c === '"' || c === "'") { j = boChuoi(s, j, c); continue }
    if (c === "`") { j = boTemplate(s, j); continue }
    if (c === "/" && DAU_TRUOC_REGEX.has(truocCoNghia(s, j))) { j = boRegex(s, j); continue }
    if ("([{".includes(c)) sau++;
    else if (")]}".includes(c)) { if (sau === 0 && c === dong) return j + 1; sau-- }
    j++;
  }
  throw new Error("ngoặc không đóng");
}
// một khai báo cấp ngoài cùng (đầu dòng, không thụt lề): const/let tới dấu ; hoặc hết dòng, function tới hết thân hàm
function layKhaiBao(src, ten) {
  const m = new RegExp(`(^|\\n)(const|let|function)\\s+${ten}\\b`).exec(src);
  if (!m) throw new Error(`không thấy khai báo ${ten}`);
  const dau = m.index + m[1].length;
  let j = dau + m[2].length;
  if (m[2] === "function") { j = src.indexOf("(", j); j = boMa(src, j + 1, ")"); j = src.indexOf("{", j); return [dau, boMa(src, j + 1, "}")] }
  let sau = 0;
  while (j < src.length) {
    const c = src[j];
    if (c === '"' || c === "'") { j = boChuoi(src, j, c); continue }
    if (c === "`") { j = boTemplate(src, j); continue }
    if (c === "/" && DAU_TRUOC_REGEX.has(truocCoNghia(src, j))) { j = boRegex(src, j); continue }
    if ("([{".includes(c)) sau++;
    else if (")]}".includes(c)) sau--;
    else if (sau === 0 && c === ";") return [dau, j + 1];
    else if (sau === 0 && c === "\n" && !/[,=(\[{?:+\-*&|]/.test(truocCoNghia(src, j))) return [dau, j];
    j++;
  }
  return [dau, j];
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// đọc các khai báo cần dùng trong <script type="module"> của index.html rồi chạy trong vm, đồng hồ đặt ở `now`.
// them: tên khai báo cần thêm (tools/trang-dem.cjs dùng). kem: tên khai báo chung dòng với một tên trong them (vd HOTLINE_SHOW), chỉ lấy ra.
// trả về các hàm/hằng của trang + ldGraph() = danh sách Event của eventsLD().
function napLich(html, now, them = [], kem = []) {
  const mo = html.indexOf('<script type="module">');
  if (mo < 0) throw new Error('không thấy <script type="module">');
  const src = html.slice(mo, html.indexOf("</script>", mo));
  const ten = [...new Set([...CAN, ...them])];
  const doan = ten.map(t => layKhaiBao(src, t)).sort((a, b) => a[0] - b[0]);
  const code = doan.map(([a, b]) => src.slice(a, b)).join("\n");
  let the = null;
  const ctx = vm.createContext({
    document: { getElementById: () => null, createElement: () => ({}), head: { appendChild: s => { the = s } } },
  });
  vm.runInContext(`Date.now=()=>${now};`, ctx);
  const L = vm.runInContext(`${code}\n;({${[...ten, ...kem].join(",")}})`, ctx, { timeout: 2000 });
  L.ldText = () => { the = null; L.eventsLD(); return the ? the.textContent : "" };
  L.ldGraph = () => { const t = L.ldText(); return t ? JSON.parse(t)["@graph"] : [] };
  return L;
}

function dungLich(html, now) {
  const L = napLich(html, now);

  // 1. dữ liệu Event: đúng hàm của trang
  const ldT = L.ldText();
  let ld = "", soEvent = 0;
  if (ldT) {
    const g = JSON.parse(ldT)["@graph"];
    for (const e of g) if (!e.name || !e.startDate || !e.location) throw new Error("Event thiếu name/startDate/location");
    ld = `<script type="application/ld+json" id="events-ld">${ldT.replace(/</g, "\\u003c")}</script>`;
    soEvent = g.length;
  }

  // 2. chữ các đêm sắp tới, giống dải lịch tuần: từ tối nay tới đêm có event xa nhất, ít nhất 2 tuần
  const tu = L.nightInfo(now).iso;
  let den = L.addDaysIso(tu, 13);
  for (const e of L.EVENTS) if (e.date > den) den = e.date;
  const dong = [];
  for (let iso = tu; iso <= den; iso = L.addDaysIso(iso, 1)) {
    const c = L.closeOf(iso);
    if (c == null) continue;
    const ev = L.eventOn(iso), [y, m, d] = iso.split("-");
    const dow = new Date(Date.UTC(+y, +m - 1, +d)).getUTCDay();
    const phan = [`${ev ? ev.name : "HOUSE PARTY"}.`];
    if (ev && ev.dj) phan.push(`guest dj ${String(ev.dj).toLowerCase()}.`);
    if (ev && ev.lineup) phan.push(`${L.luText(ev)}.`);
    if (ev && ev.line) phan.push(ev.line);
    phan.push(`mở cửa ${L.hoursOf(iso)}.`);
    dong.push(`<li><time datetime="${iso}">${esc(L.DAY_FULL[dow].toLowerCase())}, ${d}.${m}.${y}</time>: ${esc(phan.join(" "))}</li>`);
  }
  if (!dong.length) throw new Error("không có đêm nào để ghi");
  const [y0, m0, d0] = tu.split("-");
  const khoi = `<section id="lich-tinh" aria-label="lịch các đêm sắp tới" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap">` +
    `<h2>lịch các đêm sắp tới ở blk46</h2><p>blk46, tầng 1, 46 mã mây, hà nội. đặt bàn ngay trên trang này hoặc gọi 0852 839 239. lịch cập nhật ngày ${d0}.${m0}.${y0}.</p>` +
    `<ul>${dong.join("")}</ul></section>`;
  return { ld, khoi, soDem: dong.length, soEvent };
}

function main() {
  const a = process.argv.slice(2);
  const file = a.find(x => !x.startsWith("--") && a[a.indexOf(x) - 1] !== "--now");
  const strict = a.includes("--strict");
  const ni = a.indexOf("--now"), now = ni >= 0 ? Date.parse(a[ni + 1]) : Date.now();
  try {
    if (!file) throw new Error("thiếu đường dẫn file html");
    if (!Number.isFinite(now)) throw new Error("--now không đọc được");
    let html = fs.readFileSync(file, "utf8");
    if (html.includes('<section id="lich-tinh"') || html.includes('<script type="application/ld+json" id="events-ld">')) throw new Error("file đã có phần ghi sẵn, không ghi lần hai");
    const r = dungLich(html, now);
    const main = html.indexOf('<main class="wrap" id="app">'), hetMain = html.indexOf("</main>", main), hetHead = html.indexOf("</head>");
    if (main < 0 || hetMain < 0 || hetHead < 0 || hetHead > main) throw new Error("không thấy </head> hoặc <main id=\"app\">");
    html = html.slice(0, hetHead) + r.ld + html.slice(hetHead, hetMain) + r.khoi + html.slice(hetMain);
    fs.writeFileSync(file, html);
    console.log(`đã ghi sẵn: ${r.soDem} đêm, ${r.soEvent} Event cho Google`);
  } catch (e) {
    if (strict) { console.error(`LỖI ghi sẵn lịch: ${e.message}`); process.exit(1) }
    console.log(`::warning::Không ghi sẵn được lịch (${e.message}). Web vẫn đưa lên bình thường, chỉ thiếu phần lịch ghi sẵn cho bot.`);
  }
}
if (require.main === module) main();
module.exports = { napLich, esc };
