/* Mã QR chuyển cọc (VietQR) cho các đêm giữ bàn bằng cọc. Tự viết, không dùng thư viện ngoài.
   Chỉ tải khi khách gửi đặt bàn có chọn bàn vào đêm có cọc, trang chính không tải file này.
   Không gửi gì đi đâu: chuỗi QR và ảnh tạo ngay trong trình duyệt.
   1. vietqr({bin, acct, amount, memo}) -> chuỗi theo chuẩn VietQR của NAPAS (EMVCo): có sẵn số tiền và nội dung chuyển khoản.
   2. matrix(text) -> ma trận ô QR theo ISO/IEC 18004, mức sửa lỗi M (khôi phục ~15%), phiên bản 1–10.
      Chuỗi chỉ gồm số, chữ hoa, dấu cách và $%*+-./: thì dùng chế độ chữ-số (mã nhỏ hơn, dễ quét hơn), còn lại chế độ byte
      (chế độ byte cho ra đúng từng ô như tools/tao-qr.py, bước kiểm tools/kiem-qr.cjs so hai bản).
   3. png(text, px) -> ảnh PNG (data URL): khách bấm giữ ảnh để lưu, rồi mở app ngân hàng chọn quét QR từ ảnh. */
(function(g){
"use strict";
const AL="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
/* bảng của chuẩn, mức M, phiên bản 1..10 */
const EC=[0,10,16,26,18,24,16,18,22,22,26],NB=[0,1,1,1,2,2,4,4,4,5,5];
const rawMods=v=>{let n=(16*v+128)*v+64;if(v>=2){const na=Math.floor(v/7)+2;n-=(25*na-10)*na-55;if(v>=7)n-=36}return n};
const dataCw=v=>Math.floor(rawMods(v)/8)-EC[v]*NB[v];
function alignPos(v){
  if(v===1)return [];
  const na=Math.floor(v/7)+2,step=Math.floor((v*4+na*2+1)/(na*2-2))*2,size=v*4+17,r=[];
  for(let i=0;i<na-1;i++)r.push(size-7-i*step);
  return [6,...r.sort((a,b)=>a-b)];
}
/* Reed–Solomon trên GF(256), đa thức 0x11D */
function gmul(x,y){let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x}return z&0xFF}
function rsDiv(deg){
  const r=new Array(deg-1).fill(0).concat([1]);let root=1;
  for(let k=0;k<deg;k++){for(let j=0;j<deg;j++){r[j]=gmul(r[j],root);if(j+1<deg)r[j]^=r[j+1]}root=gmul(root,2)}
  return r;
}
function rsRem(data,div){
  const r=new Array(div.length).fill(0);
  for(const b of data){const f=b^r.shift();r.push(0);div.forEach((c,i)=>{r[i]^=gmul(c,f)})}
  return r;
}
/* dữ liệu -> các từ mã (codeword) đã chia khối, thêm mã sửa lỗi, xếp xen kẽ */
function codewords(text){
  const alnum=[...text].every(c=>AL.includes(c)),bytes=alnum?null:new TextEncoder().encode(text);
  const ccBits=v=>alnum?(v<=9?9:11):(v<=9?8:16);
  const body=alnum?11*Math.floor(text.length/2)+6*(text.length%2):8*bytes.length;
  let ver=1;while(ver<=10&&4+ccBits(ver)+body>dataCw(ver)*8)ver++;
  if(ver>10)throw new Error("chuỗi quá dài cho mã QR phiên bản 10");
  const cap=dataCw(ver)*8,bits=[],put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1)};
  if(alnum){
    put(2,4);put(text.length,ccBits(ver));
    for(let i=0;i+1<text.length;i+=2)put(AL.indexOf(text[i])*45+AL.indexOf(text[i+1]),11);
    if(text.length%2)put(AL.indexOf(text[text.length-1]),6);
  }else{put(4,4);put(bytes.length,ccBits(ver));bytes.forEach(b=>put(b,8))}
  put(0,Math.min(4,cap-bits.length));put(0,(8-bits.length%8)%8);
  for(let pad=0xEC;bits.length<cap;pad^=0xEC^0x11)put(pad,8);
  const data=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=b<<1|bits[i+j];data.push(b)}
  const nb=NB[ver],ecl=EC[ver],raw=Math.floor(rawMods(ver)/8),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),div=rsDiv(ecl),blocks=[];
  for(let i=0,k=0;i<nb;i++){const dl=shortLen-ecl+(i<nShort?0:1),d=data.slice(k,k+dl);k+=dl;blocks.push([d,rsRem(d,div)])}
  const out=[],mx=Math.max(...blocks.map(b=>b[0].length));
  for(let i=0;i<mx;i++)blocks.forEach(b=>{if(i<b[0].length)out.push(b[0][i])});
  for(let i=0;i<ecl;i++)blocks.forEach(b=>out.push(b[1][i]));
  return [ver,out];
}
function fmtBits(mask){let rem=mask;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);return (mask<<10|rem)^0x5412} // mức M = 00
function drawFormat(mask,setf,size){
  const bits=fmtBits(mask),b=i=>((bits>>>i)&1)===1;
  for(let i=0;i<6;i++)setf(8,i,b(i));
  setf(8,7,b(6));setf(8,8,b(7));setf(7,8,b(8));
  for(let i=9;i<15;i++)setf(14-i,8,b(i));
  for(let i=0;i<8;i++)setf(size-1-i,8,b(i));
  for(let i=8;i<15;i++)setf(8,size-15+i,b(i));
  setf(8,size-8,true); // ô tối cố định
}
const MASKS=[
  (x,y)=>(x+y)%2===0,
  (x,y)=>y%2===0,
  (x,y)=>x%3===0,
  (x,y)=>(x+y)%3===0,
  (x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,
  (x,y)=>x*y%2+x*y%3===0,
  (x,y)=>(x*y%2+x*y%3)%2===0,
  (x,y)=>((x+y)%2+x*y%3)%2===0,
];
function penalty(m,size){
  let p=0;const lines=m.slice();for(let x=0;x<size;x++)lines.push(m.map(r=>r[x]));
  for(const line of lines){ // luật 1: chuỗi ≥5 ô cùng màu; luật 3: mẫu giống ô định vị
    let run=0,prev=null;
    for(const v of line){if(v===prev)run++;else{if(run>=5)p+=3+run-5;run=1;prev=v}}
    if(run>=5)p+=3+run-5;
    const s=[false,false,false,false,...line,false,false,false,false];
    for(let k=0;k<s.length-6;k++){
      if(s[k]&&!s[k+1]&&s[k+2]&&s[k+3]&&s[k+4]&&!s[k+5]&&s[k+6]){
        const bf=s.slice(Math.max(0,k-4),k),af=s.slice(k+7,k+11);
        if((bf.length===4&&!bf.some(Boolean))||(af.length===4&&!af.some(Boolean)))p+=40;
      }
    }
  }
  for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){const v=m[y][x];if(v===m[y][x+1]&&v===m[y+1][x]&&v===m[y+1][x+1])p+=3} // luật 2: khối 2x2
  let dark=0;m.forEach(r=>r.forEach(v=>{if(v)dark++})); // luật 4: tỉ lệ ô tối
  const total=size*size,k=Math.floor((Math.abs(dark*20-total*10)+total-1)/total)-1;
  return p+Math.max(0,k)*10;
}
function matrix(text){
  const [ver,cw]=codewords(text),size=ver*4+17,m=[],fn=[];
  for(let y=0;y<size;y++){m.push(new Array(size).fill(false));fn.push(new Array(size).fill(false))}
  const setf=(x,y,d)=>{m[y][x]=d;fn[y][x]=true};
  for(let i=0;i<size;i++){setf(6,i,i%2===0);setf(i,6,i%2===0)} // vạch thời gian
  for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]]) // 3 ô định vị + viền tách
    for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=cx+dx,y=cy+dy;if(x>=0&&x<size&&y>=0&&y<size){const d=Math.max(Math.abs(dx),Math.abs(dy));setf(x,y,d!==2&&d!==4)}}
  const al=alignPos(ver); // ô căn chỉnh
  al.forEach((a,i)=>al.forEach((b,j)=>{
    if((i===0&&j===0)||(i===0&&j===al.length-1)||(i===al.length-1&&j===0))return;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)setf(a+dx,b+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
  }));
  drawFormat(0,setf,size); // giữ chỗ
  if(ver>=7){
    let rem=ver;for(let i=0;i<12;i++)rem=(rem<<1)^((rem>>>11)*0x1F25);
    const vb=ver<<12|rem;
    for(let i=0;i<18;i++){const bit=((vb>>>i)&1)===1,a=size-11+i%3,b=Math.floor(i/3);setf(a,b,bit);setf(b,a,bit)}
  }
  let i=0; // xếp dữ liệu theo đường zic-zắc
  for(let right=size-1;right>=1;right-=2){
    if(right===6)right=5;
    for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){
      const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;
      if(!fn[y][x]&&i<cw.length*8){m[y][x]=((cw[i>>>3]>>>(7-(i&7)))&1)===1;i++}
    }
  }
  let best=null;
  for(let mask=0;mask<8;mask++){
    const t=m.map(r=>r.slice()),f=MASKS[mask];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fn[y][x]&&f(x,y))t[y][x]=!t[y][x];
    drawFormat(mask,(x,y,d)=>{t[y][x]=d},size);
    const p=penalty(t,size);if(!best||p<best[0])best=[p,t];
  }
  return best[1];
}
/* ---------- VietQR ---------- */
const tlv=(id,v)=>id+String(v.length).padStart(2,"0")+v;
function crc16(s){ // CRC-16/CCITT-FALSE, tính trên cả chuỗi kể cả "6304"
  let c=0xFFFF;
  for(const b of new TextEncoder().encode(s)){c^=b<<8;for(let i=0;i<8;i++)c=c&0x8000?((c<<1)^0x1021)&0xFFFF:(c<<1)&0xFFFF}
  return c.toString(16).toUpperCase().padStart(4,"0");
}
function vietqr(o){
  const memo=String(o.memo||"").toUpperCase().replace(/[^A-Z0-9 ]/g,"").slice(0,25);
  const amt=o.amount?String(Math.round(o.amount)):"";
  let s=tlv("00","01")+tlv("01",amt?"12":"11")
    +tlv("38",tlv("00","A000000727")+tlv("01",tlv("00",String(o.bin))+tlv("01",String(o.acct)))+tlv("02","QRIBFTTA"))
    +tlv("53","704")+(amt?tlv("54",amt):"")+tlv("58","VN")+(memo?tlv("62",tlv("08",memo)):"")+"6304";
  return s+crc16(s);
}
function png(text,px){
  const m=matrix(text),n=m.length,q=4,s=Math.max(2,Math.floor((px||320)/(n+2*q))),c=document.createElement("canvas");
  c.width=c.height=(n+2*q)*s;
  const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.fillStyle="#000";
  m.forEach((r,y)=>r.forEach((v,i)=>{if(v)x.fillRect((i+q)*s,(y+q)*s,s,s)}));
  return c.toDataURL("image/png");
}
g.BLKQR={vietqr,matrix,png,crc16};
})(typeof window!=="undefined"?window:globalThis);
