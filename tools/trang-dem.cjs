#!/usr/bin/env node
/* Mỗi đêm có event một trang riêng: blk46.com/dem/2026-12-24/ (kế hoạch SEO khi chuyển tên miền, việc 2).

Chạy lúc đưa web lên blk46.com, sau bước xoá ghi chú:  node tools/trang-dem.cjs _site [--strict] [--now 2026-12-18T09:00:00+07:00]

Vì sao:
- gửi link một đêm qua Zalo, Messenger, Facebook thì khung xem trước hiện đúng poster và tên đêm đó (trang chính chỉ có ảnh chung).
- Google và bot AI có một trang cho từng đêm: tên đêm, ngày, giờ mở, guest dj, poster, dữ liệu Event. dễ hiện ra khi khách tìm tên đêm.
- nút "giữ bàn đêm này" mở form đặt bàn trên trang chính với ngày đêm đó điền sẵn (link /#dat-2026-12-24).

Lấy gì: chỉ các đêm ghi trong EVENTS của index.html (đúng những gì trang chính đang hiện: tên, câu mô tả, guest dj, poster,
"đêm này có" trong MOMENTS). không thêm chữ nào khác. đêm quán nghỉ thì không có trang.
Ghi ra: <thư mục>/dem/<ngày>/index.html cho từng đêm, và <thư mục>/sitemap.xml (trang chính + các đêm chưa qua).
Đêm đã qua lúc đưa web lên: vẫn có trang (link cũ không chết) nhưng báo "đêm này qua rồi", nút chuyển sang đặt đêm khác,
Google không đưa vào kết quả (noindex). đêm qua sau lần đưa web lên thì một đoạn script nhỏ trong trang tự đổi như vậy.

Không có --strict: lỗi gì thì báo ::warning:: và không ghi gì, web vẫn đưa lên bình thường (chỉ thiếu các trang đêm).
Có --strict (bước kiểm ở PR): lỗi là dừng với mã thoát 1.
Chỉ dùng thư viện có sẵn của node, không cài gì thêm. */
"use strict";
const fs = require("fs");
const path = require("path");
const { napLich, esc } = require("./ghi-san-lich.cjs");

const THEM = ["MOMENTS", "TITLE_ART", "titleOf", "HOTLINE", "MAP_URL", "ICO_ARW", "NYE_FROM", "inNye"];
const KEM = ["HOTLINE_SHOW", "MENU_URL", "NYE_TO", "NYE_0H"]; // khai báo chung dòng với HOTLINE, MAP_URL, NYE_FROM
const SO_DEM_KHAC = 6; // số đêm sắp tới liệt kê cuối trang

/* link quảng cáo trỏ thẳng vào trang đêm (?src=...): nhớ nguồn vào đúng chỗ readSrc() của trang chính đọc, để khách bấm
   "giữ bàn đêm này" vẫn tính đúng nguồn. trang chính tự làm sạch chữ khi đọc. khách từ google thì chỉ ghi khi chưa có nguồn nào. */
const NHO_NGUON = `try{const q=new URLSearchParams(location.search),k="blk46:src",v=q.get("src")||[q.get("utm_source"),q.get("utm_campaign")].filter(Boolean).join("-")||(q.get("fbclid")?/Instagram/i.test(navigator.userAgent)?"ig":"fb":!localStorage.getItem(k)&&/google\\./i.test(document.referrer)?"google":"");if(/[a-z0-9]/i.test(v))localStorage.setItem(k,JSON.stringify({v:v.slice(0,60),t:Date.now()}))}catch(_){}`;

// kích thước ảnh (rộng, cao) đọc thẳng từ đầu file webp / jpg / png, không cần thư viện. không đọc được thì null
function coAnh(file) {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const loai = b.toString("ascii", 12, 16);
    if (loai === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (loai === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (loai === "VP8L") return [1 + (((b[22] & 0x3f) << 8) | b[21]), 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6))];
    return null;
  }
  if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

// màu, chữ, cỡ chữ lấy từ :root của index.html (bộ thiết kế dùng chung), chỉ giữ biến trang đêm có dùng
function layToken(html, css) {
  const r0 = html.indexOf(":root{"), r1 = html.indexOf("}", r0);
  if (r0 < 0 || r1 < 0) throw new Error("không thấy :root trong index.html");
  const can = new Set(css.match(/--[\w-]+/g));
  can.delete("--ar"); // đặt ngay trên thẻ ảnh tiêu đề
  const dong = html.slice(r0 + 6, r1).split(";").map(x => x.trim()).filter(x => can.has(x.split(":")[0].trim()));
  for (const t of can) if (!dong.some(x => x.startsWith(t + ":"))) throw new Error(`:root thiếu ${t}`);
  return `:root{${dong.join(";")};color-scheme:dark}`;
}

const CSS = `*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--ink);color:var(--paper);font-family:var(--body);font-size:var(--fs-body);line-height:1.55}
a{color:inherit}
:focus-visible{outline:2px solid var(--acid);outline-offset:3px}
.wrap{max-width:1180px;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
header.top{background:var(--ink);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-block:12px}
.mark{display:inline-flex;padding:10px 0}
.mark img{height:18px;width:auto;display:block}
.hbook{display:inline-flex;align-items:center;background:var(--acid);color:var(--ink);font-family:var(--display);font-size:var(--fs-body);letter-spacing:.06em;padding:0 14px;min-height:38px;text-decoration:none}
.hbook:hover{background:var(--paper)}
.fly{position:relative;background:var(--acid);color:var(--ink);box-shadow:0 0 0 100vmax var(--acid);clip-path:inset(0 -100vmax);display:grid;grid-template-columns:minmax(0,1fr);gap:36px;padding-block:24px 40px}
.fly :focus-visible{outline-color:var(--ink)}
.fly-main{display:grid;gap:14px;min-width:0;align-content:start}
.fly-pre{margin:0;font-family:var(--display);font-size:var(--fs-body);letter-spacing:.22em}
h1{margin:0;font-family:var(--display);font-weight:400;font-size:clamp(52px,13vw,120px);line-height:1.08;text-transform:uppercase;overflow-wrap:anywhere;text-wrap:balance}
h1.art{line-height:0;font-size:var(--fs-body)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
h1.art img{display:block;width:100%;max-width:min(540px,calc(var(--ar,9)*240px));height:auto}
.fly-row{display:flex;flex-wrap:wrap;background:var(--ink);color:var(--paper);font-family:var(--display);font-size:var(--fs-lead);letter-spacing:.02em;margin:0;padding:0;list-style:none}
.fly-row li{padding:10px;flex:1 1 auto;white-space:nowrap;border-right:2px dashed var(--acid)}
.fly-row li:last-child{border-right:0}
.fly-row .yr{display:none}
.fly-ev{margin:0;font-size:var(--fs-md);font-weight:500;max-width:46ch;text-wrap:pretty}
.fly-ev .x{display:block;margin-top:4px;font-size:var(--fs-body);font-weight:400;color:var(--muted-p)}
.fly-ev .x.lu{color:var(--ink);font-weight:500}
.fly-mo{margin:0;max-width:60ch;font-weight:500;text-wrap:pretty}
.fly-mo b{display:block;font-family:var(--display);font-weight:400;font-size:var(--fs-ui);letter-spacing:.08em}
.qua-note{margin:0;font-weight:700;display:none}
.fly-btns{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-top:6px}
.btn-ink{display:inline-flex;align-items:center;justify-content:center;gap:12px;flex:1 1 100%;background:var(--ink);color:var(--acid);text-decoration:none;font-family:var(--display);font-size:var(--fs-d-xs);letter-spacing:.06em;padding:0 24px;min-height:56px}
.btn-ink:hover{background:var(--paper);color:var(--ink)}
.btn-ink.qua{display:none}
body.qua .btn-ink.con{display:none}body.qua .btn-ink.qua{display:inline-flex}body.qua .qua-note{display:block}
.fly-call{display:inline-flex;align-items:center;justify-content:center;flex:1 1 0;min-height:44px;border:2px solid var(--ink);color:var(--ink);font-size:var(--fs-ui);font-weight:500;text-decoration:none;padding:0 8px;white-space:nowrap}
.fly-call:hover{background:var(--ink);color:var(--acid)}
.fly-art{position:relative;margin:0;padding:18px 18px 0;width:100%;max-width:392px;justify-self:center}
.fly-art .pic{display:block;transform:rotate(2.5deg);box-shadow:var(--hard-lg) var(--ink);background:var(--ink);cursor:zoom-in}
.fly-art .pic img{display:block;width:100%;height:auto}
.fly-art.wide .pic{aspect-ratio:4/5;overflow:hidden}
.fly-art.wide .pic img{height:100%;object-fit:cover}
.fly-art .tape{position:absolute;height:28px;background:rgba(0,0,0,.88);z-index:1}
.fly-art .tape.l{left:-12px;top:10px;width:120px;transform:rotate(-15deg)}
.fly-art .tape.r{right:-8px;top:38px;width:100px;transform:rotate(18deg)}
.duo{display:grid;gap:34px}
.duo .tam{position:relative}
.duo .tam:first-child .pic{transform:rotate(-2deg)}
.duo .tape.l{left:-14px;top:-6px}
.duo .tape.r{right:-12px;top:0}
.next{padding-block:40px 24px}
.next h2{margin:0 0 12px;font-family:var(--display);font-weight:400;font-size:var(--fs-d-s);letter-spacing:.02em;line-height:1.1}
.next ul{margin:0;padding:0;list-style:none;border-top:1px solid var(--line)}
.next li a{display:flex;align-items:baseline;gap:16px;padding:14px 0;border-bottom:1px solid var(--line);text-decoration:none}
.next li b{flex:0 0 auto;min-width:118px;font-family:var(--display);font-weight:400;font-size:var(--fs-md);color:var(--acid);letter-spacing:.02em}
.next li span{flex:1 1 auto;font-family:var(--display);font-size:var(--fs-xl);line-height:1.1;text-transform:uppercase;overflow-wrap:anywhere}
.next li a:hover span{color:var(--acid)}
.next .home{display:inline-block;margin-top:18px;font-weight:700;text-underline-offset:4px}
footer{border-top:1px solid var(--line);color:var(--concrete);font-size:var(--fs-ui)}
footer p{margin:0;padding-block:20px 28px}
footer a{text-underline-offset:3px}
@media (min-width:900px){
  .fly{grid-template-columns:minmax(0,1fr) 392px;gap:56px;align-items:start;padding-block:40px 56px}
  .fly-art{padding-top:26px}
  .fly:has(.duo){grid-template-columns:minmax(0,1fr) min(476px,42vw);gap:clamp(24px,3vw,40px)}
  .fly-art.duo{display:flex;gap:0;max-width:none;padding:26px 10px 30px 0}
  .duo .tam{flex:none;width:53%}
  .duo .tam+.tam{top:28px;margin-left:-6%}
  .duo .pic{box-shadow:var(--hard) var(--ink)}
  .duo .tape.l,.duo .tape.r{width:88px}
  .btn-ink{flex:0 0 auto}
  .fly-call{flex:0 0 auto;border:0;padding:0 4px;text-decoration:underline;text-underline-offset:4px;min-height:44px}
  .fly-call:hover{background:none;color:var(--ink)}
  .fly-row{justify-self:start;font-size:var(--fs-xl)}
  .fly-row li{padding:10px 24px}
  .fly-row .yr{display:inline}
}
@media (min-width:1024px) and (max-width:1179px){.fly-row li{padding:10px 16px}.fly-row .yr{display:none}}`;

// theme năm mới: lấy thẳng các dòng css html.nye, .nye- của index.html, để trang đêm luôn giống trang chính. mỗi luật một dòng
const cssNye = html => (html.slice(html.indexOf("<style>"), html.indexOf("</style>")).match(/^(?:html\.nye|\.nye-|@media[^{\n]*\{(?:html)?\.nye).*$/gm) || []).join("\n");

function trangMot(L, ev, now, sapToi, token, nyeCss) {
  const nye = !!nyeCss && L.inNye(ev.date);
  const iso = ev.date, [y, m, d] = iso.split("-"), dow = L.dowOfIso(iso), c = L.closeOf(iso);
  const url = `${L.SITE_URL}dem/${iso}/`, het = Date.UTC(+y, +m - 1, +d + 1, c - 7);
  const qua = now > het, ngay = `${d}.${m}.${y}`, thu = L.WD_FLY[dow], thuDu = L.DAY_FULL[dow].toLowerCase(), gio = L.hoursOf(iso);
  const dj = ev.dj ? String(ev.dj) : "", mo = L.MOMENTS[iso] || "", ta = L.titleOf(ev);
  const pst = ev.poster || "", w = ev._w || 0, h = ev._h || 0;
  const lu = L.luText(ev);
  const moTa = [ev.line || "", dj ? `guest dj ${dj.toLowerCase()}.` : "", lu ? `${lu}.` : "", `mở cửa ${gio}, tầng 1, 46 mã mây, hà nội.`].filter(Boolean).join(" ");
  const anh = pst ? { src: L.SITE_URL + (ev._og || pst), w: ev._ogW || w, h: ev._ogH || h, alt: `poster ${ev.name}, ${thuDu} ${ngay} ở BLK46` }
    : { src: `${L.SITE_URL}brand/share-2.jpg`, w: 1200, h: 630, alt: "BLK46, tầng 1, 46 mã mây, hà nội" };
  const ld = ev._ld ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...ev._ld }).replace(/</g, "\\u003c")}</script>` : "";
  const tieuDe = ta
    ? `<h1 class="art"><span class="sr">${esc(ev.name)}</span><img src="/${esc(ta.src)}.webp"${ta.w > 720 ? ` srcset="/${esc(ta.src)}-720.webp 720w, /${esc(ta.src)}.webp ${ta.w}w" sizes="(min-width:900px) 540px, calc(100vw - 32px)"` : ""} width="${ta.w}" height="${ta.h}" style="--ar:${(ta.w / ta.h).toFixed(3)}" alt=""></h1>`
    : `<h1>${esc(ev.name)}</h1>`;
  // đêm có poster line up: 2 tấm dán chồng mép như trang chính. điện thoại: tấm line up nằm dưới tấm của đêm, cuộn tới mới tải
  const tam = (src, w, h, alt, t, tai) => `<div class="tam"><a class="pic" href="/${esc(src)}" aria-label="xem to ${esc(alt)}"><img src="/${esc(src)}"${w ? ` width="${w}" height="${h}"` : ""} alt="${esc(alt)}" ${tai}></a><span class="tape ${t}" aria-hidden="true"></span></div>`;
  const poster = pst && lu
    ? `<figure class="fly-art duo">${tam(pst, w, h, anh.alt, "l", 'fetchpriority="high"')}${tam(ev.lineup.pic, ev._luW, ev._luH, `${lu}, ${thuDu} ${ngay} ở BLK46`, "r", 'loading="lazy"')}</figure>`
    : pst
    ? `<figure class="fly-art${ev.wide ? " wide" : ""}"><span class="tape l" aria-hidden="true"></span><span class="tape r" aria-hidden="true"></span><a class="pic" href="/${esc(pst)}" aria-label="xem poster đầy đủ"><img src="/${esc(pst)}"${w ? ` width="${w}" height="${h}"` : ""} alt="${esc(anh.alt)}"${ev.wide ? ` style="object-position:${esc(ev.pos || "50%")} 50%"` : ""} fetchpriority="high"></a></figure>`
    : "";
  const khac = sapToi.filter(e => e.date !== iso).slice(0, SO_DEM_KHAC).map(e => {
    const [, mm, dd] = e.date.split("-");
    return `<li data-het="${e._het}"><a href="/dem/${e.date}/"><b>${L.WD_FLY[L.dowOfIso(e.date)]} · ${dd}.${mm}</b><span>${esc(e.name)}</span></a></li>`;
  }).join("");
  const arw = L.ICO_ARW;
  return `<!doctype html>
<html lang="vi"${nye ? ' class="nye"' : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(ev.name)} · ${esc(thuDu)}, ${ngay} · BLK46, 46 Mã Mây, Hà Nội</title>
<meta name="description" content="${esc(moTa)}">
${qua ? `<meta name="robots" content="noindex">\n` : ""}<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BLK46">
<meta property="og:locale" content="vi_VN">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(ev.name)} · ${esc(thuDu)} ${d}.${m} · BLK46">
<meta property="og:description" content="${esc(moTa)}">
<meta property="og:image" content="${esc(anh.src)}">
${anh.w ? `<meta property="og:image:width" content="${anh.w}">\n<meta property="og:image:height" content="${anh.h}">\n` : ""}<meta property="og:image:alt" content="${esc(anh.alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#000000">
<link rel="icon" type="image/svg+xml" href="/brand/favicon.svg?v=3">
<link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32.png?v=3">
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png?v=3">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Be+Vietnam+Pro:wght@400;500;700&family=Yellowtail&display=swap">
<style>${token}
${CSS}${nye ? `\n${nyeCss}` : ""}</style>
${ld}
</head>
<body${qua ? ' class="qua"' : ""}>
<header class="top"><div class="wrap"><a class="mark" href="/" aria-label="BLK46, về trang chính"><img src="/brand/blk46.svg" alt="BLK46" width="128" height="18"></a><a class="hbook" href="/#dat-${iso}">ĐẶT BÀN</a></div></header>
<main class="wrap">
<article class="fly"${nye ? ' id="fly"' : ""}>
<div class="fly-main">
${nye ? '<div class="nye-top">' : ""}<p class="fly-pre">BLK46 PRESENTS · ${esc(thu)} · ${d}.${m}</p>${nye ? '<p class="nye-cd" id="nyeCd" aria-hidden="true">HAPPY NEW YEAR 2027</p></div>' : ""}
${tieuDe}
<ul class="fly-row"><li>${esc(gio)}</li><li>${esc(thu)} · ${d}.${m}<span class="yr">.${y}</span></li><li>TẦNG 1, 46 MÃ MÂY</li></ul>
${ev.line || dj ? `<p class="fly-ev">${esc(ev.line || "")}${dj ? `<span class="x">guest dj: ${esc(dj.toLowerCase())}</span>` : ""}${lu ? `<span class="x lu">${esc(lu)}</span>` : ""}</p>` : ""}
${mo ? `<p class="fly-mo"><b>ĐÊM NÀY CÓ</b>${esc(mo)}</p>` : ""}
<p class="qua-note">đêm này qua rồi. các đêm sắp tới ở bên dưới.</p>
<div class="fly-btns"><a class="btn-ink con" href="/#dat-${iso}">GIỮ BÀN ĐÊM NÀY${arw}</a><a class="btn-ink qua" href="/#book">ĐẶT BÀN ĐÊM KHÁC${arw}</a><a class="fly-call" href="${esc(L.MENU_URL)}" target="_blank" rel="noopener">xem menu</a><a class="fly-call" href="tel:${esc(L.HOTLINE)}">gọi ${esc(L.HOTLINE_SHOW)}</a></div>
</div>
${poster}
</article>
<section class="next" aria-labelledby="sap-toi">
<h2 id="sap-toi">CÁC ĐÊM SẮP TỚI</h2>
${khac ? `<ul>${khac}</ul>` : ""}
<a class="home" href="/">xem lineup promoter tối nay →</a>
</section>
</main>
<footer><div class="wrap"><p>BLK46® · tầng 1, 46 mã mây, hà nội · <a href="${esc(L.MAP_URL)}" target="_blank" rel="noopener">xem bản đồ</a> · <a href="tel:${esc(L.HOTLINE)}">${esc(L.HOTLINE_SHOW)}</a></p></div></footer>
<script>${NHO_NGUON}</script>
<script>(()=>{const n=Date.now();if(n>${het})document.body.classList.add("qua");document.querySelectorAll("[data-het]").forEach(e=>{if(n>+e.dataset.het)e.remove()})})()</script>
${nye ? `<script type="module">import("/phao-hoa.js").then(m=>m.gan(${L.NYE_0H})).catch(()=>{})</script>\n` : ""}</body>
</html>
`;
}

function dungTrang(dir, now) {
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  const L = napLich(html, now, THEM, KEM);
  const nyeCss = cssNye(html), token = layToken(html, CSS), tokenNye = nyeCss && layToken(html, CSS + nyeCss.replace(/--k-\w+/g, ""));
  const ldTheoNgay = new Map(L.ldGraph().map(e => [e.startDate.slice(0, 10), e]));
  const thay = new Set(), dem = [];
  for (const e of [...L.EVENTS].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (!/^\d{4}-\d\d-\d\d$/.test(e.date || "")) throw new Error(`ngày sai trong EVENTS: ${e.date}`);
    if (thay.has(e.date) || L.closeOf(e.date) == null) continue; // trùng ngày: lấy dòng đầu như trang chính. đêm nghỉ: không có trang
    thay.add(e.date);
    const [y, m, d] = e.date.split("-").map(Number);
    const ev = { ...e, _het: Date.UTC(y, m - 1, d + 1, L.closeOf(e.date) - 7), _ld: ldTheoNgay.get(e.date) || null };
    if (ev._ld && ev._ld.url !== `${L.SITE_URL}dem/${e.date}/`) throw new Error(`Event ${e.date} trỏ sai url (${ev._ld.url}): eventsLD() trong index.html phải trỏ về trang đêm`);
    if (e.poster) {
      const f = path.join(dir, e.poster);
      if (!fs.existsSync(f)) throw new Error(`không thấy poster ${e.poster} của đêm ${e.date}`);
      const k = coAnh(f);
      if (k) [ev._w, ev._h] = k;
      // bản jpg cho khung xem trước khi gửi link (Facebook chỉ ghi nhận jpg/png/gif, Zalo chưa rõ có đọc webp không).
      // poster mới: thêm public/events/og/<tên poster>.jpg (rộng tối đa 1200px). chưa có thì dùng thẳng file poster
      const og = e.poster.replace(/^events\//, "events/og/").replace(/\.\w+$/, ".jpg");
      if (og !== e.poster && fs.existsSync(path.join(dir, og))) { ev._og = og; [ev._ogW, ev._ogH] = coAnh(path.join(dir, og)) || [0, 0] }
    }
    if (e.lineup) {
      const f = path.join(dir, e.lineup.pic);
      if (!e.poster) throw new Error(`đêm ${e.date} có lineup mà chưa có poster: ghi ảnh line up vào poster`);
      if (!fs.existsSync(f)) throw new Error(`không thấy ảnh line up ${e.lineup.pic} của đêm ${e.date}`);
      [ev._luW, ev._luH] = coAnh(f) || [0, 0];
    }
    dem.push(ev);
  }
  if (!dem.length) throw new Error("EVENTS không có đêm nào");
  const sapToi = dem.filter(e => now <= e._het);
  const out = dem.map(e => [path.join(dir, "dem", e.date, "index.html"), trangMot(L, e, now, sapToi, nyeCss && L.inNye(e.date) ? tokenNye : token, nyeCss)]);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${L.SITE_URL}</loc></url>
${sapToi.map(e => `  <url><loc>${L.SITE_URL}dem/${e.date}/</loc></url>`).join("\n")}
</urlset>
`;
  return { out, sitemap, soTrang: dem.length, soSapToi: sapToi.length, soLd: dem.filter(e => e._ld).length };
}

function main() {
  const a = process.argv.slice(2);
  const dir = a.find(x => !x.startsWith("--") && a[a.indexOf(x) - 1] !== "--now");
  const strict = a.includes("--strict");
  const ni = a.indexOf("--now"), now = ni >= 0 ? Date.parse(a[ni + 1]) : Date.now();
  try {
    if (!dir) throw new Error("thiếu thư mục web (vd _site)");
    if (!Number.isFinite(now)) throw new Error("--now không đọc được");
    if (fs.existsSync(path.join(dir, "dem"))) throw new Error(`${dir}/dem đã có, không ghi lần hai`);
    const r = dungTrang(dir, now); // dựng xong hết mới ghi: lỗi giữa chừng thì không để lại nửa vời
    for (const [f, t] of r.out) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t) }
    fs.writeFileSync(path.join(dir, "sitemap.xml"), r.sitemap);
    console.log(`đã ghi ${r.soTrang} trang đêm (${r.soSapToi} đêm chưa qua vào sitemap, ${r.soLd} trang có dữ liệu Event)`);
  } catch (e) {
    if (strict) { console.error(`LỖI trang đêm: ${e.message}`); process.exit(1) }
    console.log(`::warning::Không ghi được trang riêng cho từng đêm (${e.message}). Web vẫn đưa lên bình thường, chỉ thiếu các trang /dem/.`);
  }
}
if (require.main === module) main();
module.exports = { coAnh };
