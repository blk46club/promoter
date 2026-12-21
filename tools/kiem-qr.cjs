#!/usr/bin/env node
/* Kiểm public/qr.js (mã QR chuyển cọc). Chạy:  node tools/kiem-qr.cjs
   1. Chuỗi VietQR tĩnh của tài khoản nhận cọc phải giống hệt chuỗi đọc từ mã QR VPBank của chính tài khoản đó
      (mã CRC 1DF2 khớp), để chắc cấu trúc chuỗi và mã ngân hàng đúng.
   2. Chế độ byte: ma trận phải giống từng ô với tools/tao-qr.py (bản Python đang chạy cho mã QR đánh giá Google).
   3. Chế độ chữ-số: đọc ngược ma trận bằng bộ giải mã riêng trong file này (không dùng code của qr.js),
      kiểm mã sửa lỗi từng khối, rồi so chuỗi đọc được với chuỗi gốc.
   Lỗi thì in lý do và thoát mã 1. Chỉ dùng node và python3 có sẵn, không cài gì thêm. */
"use strict";
const path=require("path"),{execFileSync}=require("child_process");
const ROOT=path.resolve(__dirname,"..");
require(path.join(ROOT,"public","qr.js"));
const Q=globalThis.BLKQR;
let bad=0;const fail=m=>{bad++;console.log("LỖI: "+m)};const ok=m=>console.log("ổn: "+m);

/* 1. chuỗi VietQR */
const BANK_STATIC="00020101021138530010A0000007270123000697043201092385995980208QRIBFTTA53037045802VN63041DF2";
const s1=Q.vietqr({bin:"970432",acct:"238599598"});
s1===BANK_STATIC?ok("chuỗi VietQR tĩnh khớp mã QR của ngân hàng"):fail("chuỗi VietQR tĩnh lệch:\n  "+s1+"\n  "+BANK_STATIC);
const s2=Q.vietqr({bin:"970432",acct:"238599598",amount:5000000,memo:"blk46 ab12cd v3"});
/^000201010212.*540750000005802VN62190815BLK46 AB12CD V36304[0-9A-F]{4}$/.test(s2)?ok("chuỗi có số tiền + nội dung: "+s2):fail("chuỗi có số tiền lệch: "+s2);
Q.crc16(s2.slice(0,-4))===s2.slice(-4)?ok("CRC chuỗi có số tiền"):fail("CRC sai");

/* 2. chế độ byte so với tools/tao-qr.py */
const PY=`import importlib.util,sys,json
s=importlib.util.spec_from_file_location("t",sys.argv[1]);t=importlib.util.module_from_spec(s);s.loader.exec_module(t)
out=[]
for u in json.loads(sys.argv[2]):
  v,mk,m=t.build(u);out.append(["".join("1" if c else "0" for c in r) for r in m])
print(json.dumps(out))`;
const BYTE=["https://g.page/r/CSpNn6JNSnO4EAE/review","https://blk46.com/#tich-diem","đặt bàn ở blk46, tầng 1, 46 mã mây · số tiền 5.000.000đ","https://blk46.com/dem/2026-12-24/?utm_source=zalo&utm_medium=chat&utm_campaign=noel-2026#dat-2026-12-24-ban-v3-khach-7"];
let py=null;
try{py=JSON.parse(execFileSync("python3",["-I","-c",PY,path.join(ROOT,"tools","tao-qr.py"),JSON.stringify(BYTE)],{encoding:"utf8"}))}
catch(e){fail("không chạy được tools/tao-qr.py: "+e.message)}
if(py)BYTE.forEach((u,k)=>{const js=Q.matrix(u).map(r=>r.map(c=>c?"1":"0").join(""));
  JSON.stringify(js)===JSON.stringify(py[k])?ok(`chế độ byte giống tao-qr.py (${js.length}x${js.length}): ${u.slice(0,40)}`):fail("chế độ byte lệch tao-qr.py: "+u)});

/* 3. bộ giải mã riêng cho chế độ chữ-số */
const EXP=new Array(512),LOG=new Array(256);
{let x=1;for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&0x100)x^=0x11D}for(let i=255;i<512;i++)EXP[i]=EXP[i-255]}
const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
const ECW=[0,10,16,26,18,24,16,18,22,22,26],NBK=[0,1,1,1,2,2,4,4,4,5,5];
function decode(m){
  const size=m.length,ver=(size-17)/4;
  // đọc ô định dạng (bản thứ nhất), bỏ mặt nạ 0x5412
  const pos=[[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  let f=0;pos.forEach(([x,y],i)=>{if(m[y][x])f|=1<<i});f^=0x5412;
  const ecl=f>>13,mask=(f>>10)&7;if(ecl!==0)throw new Error("mức sửa lỗi không phải M");
  const fn=m.map(r=>r.map(()=>false)),mark=(x,y)=>{if(x>=0&&y>=0&&x<size&&y<size)fn[y][x]=true};
  for(let i=0;i<size;i++){mark(6,i);mark(i,6)}
  for(let y=0;y<9;y++)for(let x=0;x<9;x++){mark(x,y);if(x<8){mark(size-1-x,y);mark(y,size-1-x)}} // ô định vị + viền tách + ô định dạng
  if(ver>1){const n=Math.floor(ver/7)+2,st=Math.ceil((size-13)/(n-1)/2)*2,ps=[6];for(let i=1;i<n;i++)ps.push(size-7-(n-1-i)*st);
    for(const a of ps)for(const b of ps){if((a===6&&b===6)||(a===6&&b===size-7)||(a===size-7&&b===6))continue;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)mark(a+dx,b+dy)}}
  if(ver>=7)for(let i=0;i<6;i++)for(let j=0;j<3;j++){mark(size-11+j,i);mark(i,size-11+j)}
  const mf=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2===0,(x,y)=>(x*y)%2+(x*y)%3===0,(x,y)=>((x*y)%2+(x*y)%3)%2===0,(x,y)=>((x+y)%2+(x*y)%3)%2===0][mask];
  const bits=[];
  for(let right=size-1;right>0;right-=2){if(right===6)right--;
    for(let k=0;k<size;k++){const y=((right+1)&2)?k:size-1-k;for(const x of [right,right-1])if(!fn[y][x])bits.push(m[y][x]!==mf(x,y)?1:0)}}
  const cw=[];for(let i=0;i+8<=bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=b<<1|bits[i+j];cw.push(b)}
  const nb=NBK[ver],ec=ECW[ver],total=cw.length,shortLen=Math.floor(total/nb),nShort=nb-total%nb;
  const blocks=[];for(let i=0;i<nb;i++)blocks.push({d:[],e:[]});
  let k=0;const maxD=shortLen-ec+1;
  for(let i=0;i<maxD;i++)for(let b=0;b<nb;b++){if(i<shortLen-ec+(b<nShort?0:1))blocks[b].d.push(cw[k++])}
  for(let i=0;i<ec;i++)for(let b=0;b<nb;b++)blocks[b].e.push(cw[k++]);
  // kiểm mã sửa lỗi: hội chứng (syndrome) của cả khối phải bằng 0 tại α^0..α^(ec-1)
  blocks.forEach((b,i)=>{const all=b.d.concat(b.e);for(let r=0;r<ec;r++){let s=0;for(const c of all)s=mul(s,EXP[r])^c;if(s)throw new Error("khối "+i+" sai mã sửa lỗi")}});
  const data=[].concat(...blocks.map(b=>b.d)),bs=data.map(c=>c.toString(2).padStart(8,"0")).join("");
  let p=0;const rd=n=>{const v=parseInt(bs.slice(p,p+n),2);p+=n;return v};
  const A="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";let out="";const modes=[];
  while(p+4<=bs.length){const md=rd(4);if(!md)break;modes.push(md);
    if(md===2){const L=rd(ver<=9?9:11);for(let i=0;i<L>>1;i++){const v=rd(11);out+=A[Math.floor(v/45)]+A[v%45]}if(L&1)out+=A[rd(6)]}
    else if(md===4){const L=rd(ver<=9?8:16),u=[];for(let i=0;i<L;i++)u.push(rd(8));out+=Buffer.from(u).toString("utf8")}
    else throw new Error("chế độ lạ "+md)}
  return {text:out,ver,mask,modes};
}
for(const t of [s1,s2,Q.vietqr({bin:"970432",acct:"238599598",amount:2000000,memo:"BLK46 ZZ9Q0P C14"})]){
  try{const r=decode(Q.matrix(t));
    r.text===t&&r.modes.join()==="2"?ok(`chế độ chữ-số đọc lại đúng (phiên bản ${r.ver}, mặt nạ ${r.mask}): ${t.slice(-34)}`):fail("đọc lại lệch: "+r.text+" / "+t);
  }catch(e){fail("không đọc lại được "+t+": "+e.message)}
}
// bộ giải mã cũng phải đọc đúng mã byte của tao-qr.py, để chắc chính bộ giải mã không sai
if(py)py.forEach((mx,k)=>{try{const r=decode(mx.map(r=>[...r].map(c=>c==="1")));r.text===BYTE[k]?ok(`bộ giải mã đọc đúng mã của tao-qr.py (phiên bản ${r.ver})`):fail("bộ giải mã đọc sai mã tao-qr.py: "+r.text)}catch(e){fail("bộ giải mã lỗi với mã tao-qr.py: "+e.message)}});

if(bad){console.log(`KẾT QUẢ: ${bad} lỗi`);process.exit(1)}
console.log("KẾT QUẢ: qr.js ổn");
