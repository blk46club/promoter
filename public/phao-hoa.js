/* pháo hoa năm mới (anh Minh 29/12: "giống bên menu"): bắn trên nền tờ rơi đầu trang, nằm sau chữ và poster.
   cùng 4 kiểu bông, bảng màu, độ rơi và quầng sáng với pháo hoa ở trang menu của quán (nye.js), viết gọn lại cho web này.
   - index.html chỉ tải file này trong mấy ngày năm mới (NYE_FROM..NYE_TO), hết ngày thì khách không tải nữa.
   - vẽ bằng canvas (tấm vẽ trong trang), không ảnh, không video, không đọc hay ghi Firestore.
   - cuộn qua tờ rơi, chuyển tab, tắt màn hình thì ngừng vẽ để khỏi tốn pin.
   - máy bật "giảm chuyển động" thì chỉ có một khung pháo hoa đứng yên. */
const MAU=[["#FFFDF5","#FFD98E","#D98E32"],["#FFF3DC","#FF7D2C","#E62206"],["#FFFFFF","#CFE4FF","#7AA4DC"],["#FFEBE6","#FF5C42","#C40B22"]]; // lõi, giữa, đuôi: vàng, cam, bạc, đỏ
const TAU=Math.PI*2,GOC=Math.PI*(3-Math.sqrt(5)),TOI_DA=1200,R=Math.random,tinh=matchMedia("(prefers-reduced-motion:reduce)");
let cv,g,vet,gv,sang,gs,tan=[],lap,W=0,H=0,tl=1,fly=null,chay=false,thay=true,io,ro,cu=0,sau=0,dem=0,tia=[],chop=[],het=0,moc=0,muc=0,tb=16,so=-90;

const tam=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
/* chấm sáng mờ viền cho từng màu, và ngôi sao 4 cánh lúc tia lấp lánh */
function veChamSang(){
  tan=MAU.map(m=>{const c=tam(36,36),x=c.getContext("2d"),q=x.createRadialGradient(18,18,0,18,18,18);q.addColorStop(0,"#FFFFFF");q.addColorStop(.24,m[1]);q.addColorStop(.55,m[1]+"55");q.addColorStop(1,m[1]+"00");x.fillStyle=q;x.fillRect(0,0,36,36);return c});
  lap=tam(56,56);const x=lap.getContext("2d"),q=x.createRadialGradient(28,28,0,28,28,12);q.addColorStop(0,"rgba(255,255,255,1)");q.addColorStop(.35,"rgba(255,240,220,.65)");q.addColorStop(1,"rgba(255,240,220,0)");x.fillStyle=q;x.fillRect(0,0,56,56);
  x.translate(28,28);for(let i=0;i<2;i++){x.rotate(i*Math.PI/2);const l=x.createLinearGradient(-26,0,26,0);l.addColorStop(0,"rgba(255,255,255,0)");l.addColorStop(.5,"rgba(255,255,255,.95)");l.addColorStop(1,"rgba(255,255,255,0)");x.fillStyle=l;x.fillRect(-26,-1,52,2)}
}
function doCo(){
  const w=document.documentElement.clientWidth,h=Math.max(1,Math.round(fly.getBoundingClientRect().height));if(w===W&&h===H)return;
  W=w;H=h;tl=Math.max(W<700?.8:.55,Math.min(1.15,Math.min(W,H)/760));const d=W<700&&!muc?1.5:1; // máy tính vẽ 1 điểm cho 1 điểm: đủ mịn vì tia nào cũng có quầng
  for(const c of [cv,vet]){c.width=Math.round(W*d);c.height=Math.round(H*d);c.getContext("2d").setTransform(d,0,0,d,0,0)}
  sang.width=Math.max(120,Math.round(W*.32));sang.height=Math.max(120,Math.round(H*.32));
}
const them=(x,y,vx,vy,o)=>{if(tia.length<TOI_DA)tia.push({x,y,vx,vy,t:0,cong:R()*TAU,...o})};
/* nổ một bông ở (x,y). kiểu: 0 liễu (vàng, rủ dài), 1 cúc, 2 mẫu đơn (vành bạc, lõi cam), 3 chớp */
function no(x,y,kieu,m,luc=1){
  const nhieu=(W<680?.68:1)*(muc>1?.55:1)*(tia.length>800?.55:1)*luc,cau=(n,f)=>{for(let i=0;i<n;i++){const y3=1-i/(n-1)*2;f(i,Math.sqrt(Math.max(0,1-y3*y3)),y3)}};
  chop.push({x,y,r:(78+luc*48)*tl,t:0,m:MAU[m][1]});
  if(kieu===0){const v0=(240+R()*68)*tl*luc;cau(Math.max(46,Math.round(135*nhieu)),(i,r3,y3)=>{const a=GOC*i+(R()-.5)*.18,v=v0*(.64+R()*.44);
    them(x,y,Math.cos(a)*r3*v,y3*v-30*tl,{doi:2.25+R()*.9,can:1.25,roi:165*tl,to:(1.35+R()*.9)*tl,m,nhay:i%5?0:18+R()*14,rac:true})})}
  else if(kieu===1){const v0=(275+R()*75)*tl*luc;cau(Math.max(52,Math.round(145*nhieu)),(i,r3,y3)=>{const a=GOC*i+(R()-.5)*.14,v=v0*(.85+R()*.24);
    them(x,y,Math.cos(a)*r3*v,y3*v-14*tl,{doi:1.55+R()*.55,can:2.1,roi:130*tl,to:(1.55+R()*.9)*tl,m,nhay:i%6?0:22+R()*14})})}
  else if(kieu===2){
    cau(Math.max(40,Math.round(96*nhieu)),(i,r3,y3)=>{const a=GOC*i+(R()-.5)*.16,v=285*tl*luc*(.86+R()*.22);them(x,y,Math.cos(a)*r3*v,y3*v,{doi:1.8+R()*.45,can:2,roi:135*tl,to:1.65*tl,m:2,nhay:i%4?0:24})});
    cau(Math.max(26,Math.round(54*nhieu)),(i,r3,y3)=>{const v=155*tl*luc*(.82+R()*.28);them(x,y,Math.cos(GOC*i)*r3*v,y3*v,{doi:1.35+R()*.35,can:2.2,roi:115*tl,to:1.8*tl,m:1,nhay:0})})}
  else for(let i=0,n=Math.max(44,Math.round(110*nhieu));i<n;i++){const a=R()*TAU,v=245*tl*luc*(.2+Math.pow(R(),.6)*.9);them(x,y,Math.cos(a)*v,Math.sin(a)*v-10*tl,{doi:2+R()*.9,can:2.55,roi:76*tl,to:1.7*tl,m:i%2?2:0,nhay:16+R()*22})}
}
function ban(){ // chọn chỗ nổ: phần trên của tờ rơi, chừa phần chữ nhỏ và nút ở dưới
  const r=R(),kieu=r<.36?0:r<.66?1:r<.85?2:3,m=R()*4|0;let x,y;
  if(W>=980){if(R()<.5){x=W*(.38+R()*.52);y=H*(.1+R()*.26)}else{x=W*(.14+R()*.34);y=H*(.1+R()*.22)}}else{x=W*(.12+R()*.76);y=H*(.07+R()*.26)}
  no(x,y,kieu,m,.84+R()*.32);
}
/* đi thêm dt giây: tia cũ mờ dần để lại vệt, tia mới vẽ thêm một đoạn */
function buoc(dt){
  gv.globalCompositeOperation="destination-out";gv.globalAlpha=1;gv.fillStyle=`rgba(0,0,0,${++dem%10?Math.min(.32,5.28*dt):.24})`;gv.fillRect(0,0,W,H); // 10 khung một lần xoá mạnh tay hơn, để không còn bóng mờ đọng lại
  gv.globalCompositeOperation="lighter";gv.lineCap="round";
  for(let i=tia.length-1;i>=0;i--){const s=tia[i];s.t+=dt;if(s.t>=s.doi){const c=tia.pop();if(i<tia.length)tia[i]=c;continue}
    const x0=s.x,y0=s.y,k=Math.exp(-s.can*dt),p=s.t/s.doi;s.vx=s.vx*k+Math.sin(s.t*2.3+s.cong)*11*tl*dt;s.vy=s.vy*k+s.roi*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
    if(s.rac&&s.t>.42&&R()<dt*3.8)them(s.x,s.y,(R()-.5)*18*tl,16*tl,{doi:.34+R()*.2,can:2.4,roi:72*tl,to:.95*tl,m:s.m,nhay:0});
    let a=p<.12?p/.12*.78:Math.pow(1-(p-.12)/.88,1.45),sao=false;
    if(s.nhay&&p>.34){if(Math.sin(s.t*s.nhay)>.58){a=Math.min(1,a*1.75);sao=true}else a*=.14}
    if(a<.015)continue;
    gv.strokeStyle=MAU[s.m][p<.14?0:p<.56?1:2];gv.globalAlpha=a*.88;gv.lineWidth=Math.max(.65,s.to*(1-p*.45));gv.beginPath();gv.moveTo(x0,y0);gv.lineTo(s.x,s.y);gv.stroke();
    if(sao){const r=s.to*5.2;gv.globalAlpha=a*.9;gv.drawImage(lap,s.x-r,s.y-r,r*2,r*2)}
    else if(p>.08&&p<.45){const r=s.to*2.2;gv.globalAlpha=a*.52;gv.drawImage(tan[s.m],s.x-r,s.y-r,r*2,r*2)}
  }
}
/* ghép vệt + 2 lớp quầng sáng (vẽ ở 1/3 cỡ cho nhẹ) + chớp lúc nổ */
function ghep(dt){
  g.globalCompositeOperation="source-over";g.globalAlpha=1;g.clearRect(0,0,W,H);g.globalCompositeOperation="lighter";g.drawImage(vet,0,0,W,H);
  for(const [mo,do_] of [[[7,.62],[15,.3]],[[9,.8]],[]][Math.min(muc,2)]){gs.clearRect(0,0,sang.width,sang.height);gs.filter=`blur(${mo}px)`;gs.drawImage(vet,0,0,sang.width,sang.height);gs.filter="none";g.globalAlpha=do_;g.drawImage(sang,0,0,W,H)}
  chop=chop.filter(f=>(f.t+=dt)<.28);
  for(const f of chop){const p=f.t/.28,r=f.r*(.45+p*.72),q=g.createRadialGradient(f.x,f.y,0,f.x,f.y,r);q.addColorStop(0,"#FFFFFF");q.addColorStop(.28,f.m);q.addColorStop(1,"rgba(255,120,40,0)");g.globalAlpha=Math.pow(1-p,2.3)*.34;g.fillStyle=q;g.beginPath();g.arc(f.x,f.y,r,0,TAU);g.fill()}
}
function moMan(){ // mở trang là đã có 2 bông đang rủ xuống, không để trống
  if(W>=980){no(W*.44,H*.2,0,0,.96);no(W*.86,H*.18,1,1,.78)}else{no(W*.2,H*.15,0,0,.86);no(W*.84,H*.18,1,1,.74)}
  for(let i=0;i<34;i++)buoc(1/60);ghep(1/60);
}
/* máy yếu thì tự bớt: mỗi khung quá 38 phần nghìn giây thì bỏ dần quầng sáng, rồi bớt tia, vẫn quá 50 thì đứng yên hẳn. đặt bàn phải mượt trước đã.
   iPhone bật tiết kiệm pin chỉ vẽ 30 khung mỗi giây (33 phần nghìn giây) thì không tính là yếu */
function nhinMay(ms){
  if(ms>400)return;tb+=(ms-tb)*.05;if(++so<45||tb<(muc>1?50:38))return;
  so=0;tb=16;muc++;W=0;if(muc>2){chay=false;doCo();tia=[];moMan()}
}
function khung(now){
  if(!chay)return;if(!fly||!fly.isConnected||!thay||document.hidden){chay=false;return}
  requestAnimationFrame(khung);nhinMay(now-cu);if(!chay)return;doCo();const dt=Math.min(Math.max((now-cu)/1000,.008),.045);cu=now;const hoi=Date.now()<het;
  if(now>=sau&&tia.length<(hoi?900:640)){ban();sau=now+(hoi?260+R()*300:1300+R()*1200)}
  buoc(dt);ghep(dt);
}
function noMay(){if(chay||!fly||!thay||document.hidden||tinh.matches||muc>2)return;chay=true;cu=performance.now();requestAnimationFrame(khung)}

/* đồng hồ đếm tới 0h 1/1 (giờ Hà Nội). qua giao thừa thì đổi thành lời chúc và bắn dồn 40 giây */
function dongHo(){
  const e=document.getElementById("nyeCd");if(!e)return;const s=Math.ceil((moc-Date.now())/1000);
  if(s<=0){if(e.dataset.dem&&s>-5){het=Date.now()+40e3;sau=0}delete e.dataset.dem;if(e.children.length)e.textContent="HAPPY NEW YEAR 2027";return}
  e.dataset.dem="1";const h2=n=>String(n).padStart(2,"0"),d=s/86400|0;
  e.innerHTML=`<span>CÒN</span><b>${d?`${d} NGÀY `:""}${h2((s%86400)/3600|0)}:${h2((s%3600)/60|0)}:${h2(s%60)}</b><span>TỚI 2027</span>`;
}
/* gọi lại mỗi lần tờ rơi được vẽ lại (đổi đêm, đổi trang) */
export function gan(mocGiao){
  moc=mocGiao;const f=document.getElementById("fly");if(!f){fly=null;return}
  if(!cv){
    cv=tam(1,1);cv.className="nye-cv";cv.setAttribute("aria-hidden","true");g=cv.getContext("2d");vet=tam(1,1);gv=vet.getContext("2d");sang=tam(1,1);gs=sang.getContext("2d");veChamSang();
    io=new IntersectionObserver(es=>{thay=es[es.length-1].isIntersecting;noMay()});
    ro=new ResizeObserver(()=>{if((tinh.matches||muc>2)&&fly&&fly.isConnected){W=0;doCo();tia=[];moMan()}});
    document.addEventListener("visibilitychange",noMay);setInterval(()=>{if(!document.hidden)dongHo()},1000);
  }
  if(cv.parentNode!==f)f.prepend(cv);
  dongHo();
  if(fly!==f){io.disconnect();ro.disconnect();fly=f;thay=true;doCo();if(!tia.length&&!tinh.matches)moMan();sau=performance.now()+1650;io.observe(f);ro.observe(f);
    // chạm vào chỗ trống trên tờ rơi thì nổ thêm một bông, như bên menu
    f.addEventListener("pointerdown",e=>{if(!chay||e.target.closest("a,button"))return;const r=cv.getBoundingClientRect();no(e.clientX-r.left,e.clientY-r.top,R()<.55?0:2,R()*4|0,1.05)})}
  noMay();
}
