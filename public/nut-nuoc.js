/* nút đặt bàn dạng nước (anh Minh 24/12): khách ở lại web 15 giây thì nước rỉ khỏi nút ĐẶT BÀN trên đầu trang,
   chảy tới chỗ trống trên màn hình rồi phồng thành nút, và đi theo khi khách cuộn.
   - chỉ đậu ở chỗ không có chữ, ảnh, nút. nội dung sắp trôi tới thì thu thành giọt nhỏ, chảy sang chỗ trống khác.
   - hết chỗ trống thì nước chảy ngược về nút trên đầu trang.
   - chỉ chạy ở trang lineup và trang photo moment (anh Minh 2/1) của khách. index.html tải file này khi khách đã ở lại, nên không làm chậm lần mở đầu.
   - đứng yên thì ngừng vẽ, để khỏi tốn pin. máy bật "giảm chuyển động" thì nút chỉ hiện và ẩn, không chảy.
   không đọc hay ghi Firestore. */
const NS="http://www.w3.org/2000/svg",TAU=Math.PI*2,O=4; // O = cạnh ô (px) của bản đồ chỗ trống
const lerp=(a,b,t)=>a+(b-a)*t,kep=(v,a,b)=>Math.max(a,Math.min(b,v)),em=(a,b,x)=>{x=kep((x-a)/(b-a),0,1);return x*x*(3-2*x)};
/* cỡ nút: rộng, cao, cỡ chữ, khoảng cách tối thiểu tới nội dung. cỡ sau dùng khi chỗ trống hẹp */
const CO_DT=[[132,50,18,8],[68,68,15.5,6]],CO_MT=[[166,58,23,12],[84,84,20,9]];
const CSS=`
.nn-svg{position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:21;pointer-events:none;overflow:visible}
.nn-than{fill:var(--acid);transition:fill .16s}.nn-muc .nn-than{fill:var(--ink)}
.nn-vien{fill:none;stroke:var(--white);opacity:.6;transition:opacity .16s}.nn-muc .nn-vien{opacity:.26}
.nn-song{fill:none;stroke:var(--acid);stroke-width:2.5}.nn-muc .nn-song{stroke:var(--ink)}
.nn-nut{position:fixed;left:0;top:0;z-index:22;display:grid;place-items:center;padding:0;border:0;background:none;color:var(--ink);font-family:var(--display);line-height:1.38;letter-spacing:.04em;white-space:pre-line;cursor:pointer;opacity:0;pointer-events:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.nn-nut.nn-muc{color:var(--acid)}
.nn-tinh{background:var(--acid);border-radius:99px}.nn-tinh.nn-muc{background:var(--ink)}
.hbook.nn-voi,.hbook.nn-voi:hover{background:transparent;color:var(--acid);box-shadow:inset 0 0 0 1.5px var(--acid)}
.nn-day{position:absolute;inset:0;display:grid;place-items:center;background:var(--acid);color:var(--ink)}`;

export function batDau({an,cho=0}){
  const app=document.getElementById("app"),foot=document.getElementById("siteFoot"),hb=document.querySelector(".hbook"),top=document.querySelector("header.top");
  if(!app||!hb||!top)return;
  const tinh=matchMedia("(prefers-reduced-motion:reduce)").matches;
  const st=document.createElement("style");st.textContent=CSS;document.head.append(st);
  const el=(n,a,p)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);p.append(e);return e};
  const svg=document.createElementNS(NS,"svg");svg.setAttribute("class","nn-svg");svg.setAttribute("aria-hidden","true");
  svg.innerHTML=`<defs><filter id="nn-dinh" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="6"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 26 -11"/></filter><filter id="nn-mo" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter><clipPath id="nn-cat"><path/></clipPath></defs>`;
  const loc=svg.querySelector("#nn-dinh"),cat=svg.querySelector("#nn-cat path");
  const gThan=el("g",{class:"nn-than"},svg),day=el("rect",{height:9},gThan),than=el("path",{},gThan),con=[9,6.6,4.4,2.8].map(r=>[el("circle",{r:0},gThan),r]);
  const gSang=el("g",{"clip-path":"url(#nn-cat)"},svg),vien=el("path",{class:"nn-vien",filter:"url(#nn-mo)"},gSang);
  const vet=el("path",{fill:"none",stroke:"var(--white)","stroke-linecap":"round"},gSang),cham=el("ellipse",{fill:"var(--white)"},gSang);
  const nut=document.createElement("button");nut.type="button";nut.className="nn-nut";nut.dataset.go="book";nut.tabIndex=-1; // bàn phím đã có nút trên đầu trang
  const lop=document.createElement("span");lop.className="nn-day";lop.setAttribute("aria-hidden","true");lop.textContent=hb.textContent;

  /* ---- bản đồ chỗ trống: chia trang thành ô 4px, ô nào có chữ, ảnh, nút, khung thì đánh dấu ---- */
  let W=0,cot=0,hang=0,tong=null,vang=[0,0];
  function quet(){
    W=document.documentElement.clientWidth;const sy=scrollY;cot=Math.ceil(W/O);hang=Math.ceil(document.documentElement.scrollHeight/O);
    const g=new Uint8Array(cot*hang),ghi=(l,t,r,b)=>{if(r-l<2||b<=t)return;
      const x0=kep(Math.floor(l/O),0,cot),x1=kep(Math.ceil(r/O),0,cot),y0=kep(Math.floor((t+sy)/O),0,hang),y1=kep(Math.ceil((b+sy)/O),0,hang);
      if(x1>x0)for(let y=y0;y<y1;y++)g.fill(1,y*cot+x0,y*cot+x1)};
    const rg=document.createRange(),lon=W*innerHeight*.4;
    for(const goc of [app,foot]){if(!goc)continue;
      const tw=document.createTreeWalker(goc,NodeFilter.SHOW_TEXT);
      for(let n;n=tw.nextNode();){if(!n.data.trim())continue;rg.selectNodeContents(n);for(const r of rg.getClientRects())ghi(r.left,r.top,r.right,r.bottom)}
      for(const e of [goc,...goc.querySelectorAll("*")]){const r=e.getBoundingClientRect();if(r.width<2)continue;const c=getComputedStyle(e);if(c.visibility==="hidden")continue;
        const khoi=/^(img|svg|button|a|input|video)$/i.test(e.tagName)||(r.width*r.height<lon&&(!/, 0\)$|^transparent$/.test(c.backgroundColor)||parseFloat(c.borderLeftWidth)>0));
        if(khoi&&e!==goc)ghi(r.left,r.top,r.right,r.bottom);
        else{if(parseFloat(c.borderTopWidth)>0)ghi(r.left,r.top,r.right,r.top+1);if(parseFloat(c.borderBottomWidth)>0)ghi(r.left,r.bottom-1,r.right,r.bottom)}}}
    const f=app.querySelector(".fly");if(f&&!document.documentElement.classList.contains("nye")){const r=f.getBoundingClientRect();vang=[r.top+sy,r.bottom+sy]}else vang=[0,0];
    const w=cot+1;tong=new Uint32Array(w*(hang+1)); // tổng dồn, để hỏi "ô này trống không" chỉ mất 4 phép tính
    for(let y=0;y<hang;y++)for(let x=0,s=0;x<cot;x++){s+=g[y*cot+x];tong[(y+1)*w+x+1]=tong[y*w+x+1]+s}
  }
  let dau=64; // mép dưới của đầu trang
  /* khung w×h quanh (x,y) trên màn hình có trống không, khi trang cuộn ở sy. không đậu vắt ngang mép nền vàng */
  function trong(x,y,w,h,le,sy){
    const l=x-w/2-le,r=x+w/2+le,t=y-h/2-le,b=y+h/2+le;
    if(l<4||r>W-4||t<dau+6||b>innerHeight-(W<700?18:10))return false;
    const T=t+sy,B=b+sy;if(T<vang[1]&&B>vang[1])return false;
    const x0=Math.floor(l/O),x1=Math.min(cot,Math.ceil(r/O)),y0=Math.floor(T/O),y1=Math.ceil(B/O),k=cot+1;
    return y1<=hang&&tong[y1*k+x1]-tong[y0*k+x1]-tong[y1*k+x0]+tong[y0*k+x0]===0;
  }
  const neo=(x,y)=>Math.hypot(x-W*(W<700?.8:.58),(y-innerHeight*.58)*1.2); // chỗ ưa thích: tầm ngón cái phải ở điện thoại, giữa hơi lệch phải ở máy tính
  function tim(sy,gan){
    let n=null;(W<700?CO_DT:CO_MT).forEach(([w,h,fs,le],i)=>{
      for(let y=dau+30;y<innerHeight-30;y+=6)for(let x=30;x<W-30;x+=8){
        const c=Math.hypot(x-P.x,y-P.y)*(gan?.7:.12)+neo(x,y)*(gan?.4:.8)+i*(W<700?90:160);
        if((!n||c<n.c)&&trong(x,y,w,h,le,sy))n={c,x,y,w,h,fs,le,i}}});
    return n}

  function rong(sy){const [w,h,fs,le]=(W<700?CO_DT:CO_MT)[0];for(const dx of [0,-14,14,-28,28])for(const dy of [0,-8,8])if(trong(dich.x+dx,dich.y+dy,w,h,le,sy))return{x:dich.x+dx,y:dich.y+dy,w,h,fs,le,i:0};return null} // quanh giọt tròn có đủ chỗ cho nút dài không

  /* ---- giọt nước: tâm chạy bằng lò xo, mặt nước là 4 bậc sóng tắt dần ---- */
  const P={x:0,y:0,vx:0,vy:0,s:0,vs:0,w:132,h:50,vw:0,vh:0},M=[[2,2.6,.13,1],[3,4.1,.14,.5],[4,5.7,.16,.3],[5,7.4,.18,.15]].map(([n,f,z,k])=>({n,om:TAU*f,z,k,a:0,v:0,p:0}));
  const dong=k=>M.forEach(m=>m.v+=k*m.k*m.om);
  let nhan=null,toi=0,tt="tat",ts=0,dich=null,muc=1,syCu=0,vsy=0,nghi=0,T=0,vet4=[],song=[];
  function duong(w,h,vx,vy,k){
    const a=w/2,b=h/2,r=Math.min(a,b),lx=2*(a-r),ly=2*(b-r),cv=TAU*r/4,sp=Math.hypot(vx,vy),g=Math.atan2(vy,vx),ca=Math.cos(g),sa=Math.sin(g),keo=Math.min(.42,sp/2600),N=48,q=[];
    for(let i=0;i<N;i++){let d=i/N*(2*lx+2*ly+4*cv),x=0,y=0,nx=0,ny=0;
      for(let c=0;c<4;c++){const L=c%2?ly:lx,g0=(c-1)*Math.PI/2,cx=c===0||c===1?lx/2:-lx/2,cy=c===1||c===2?ly/2:-ly/2;
        if(d<L||(c===3&&d<L)){nx=[0,1,0,-1][c];ny=[-1,0,1,0][c];const s=d-L/2;x=nx*a-ny*s;y=ny*b+nx*s;break}
        d-=L;if(d<cv||c===3){const t=g0+d/r;nx=Math.cos(t);ny=Math.sin(t);x=cx+nx*r;y=cy+ny*r;break}d-=cv}
      const th=Math.atan2(y/b,x/a);let e=0;for(const m of M)e+=m.a*Math.cos(m.n*th-m.p);e=kep(e*k,-r*.34,r*.34);x+=nx*e;y+=ny*e;
      let u=x*ca+y*sa,v=y*ca-x*sa;const sau=Math.max(0,-u/Math.max(a,b));u=u*(1+keo)-sau**3*sp*.018;v*=(1-keo*.55)*(1-sau*sau*Math.min(.6,sp/1500)); // kéo dài theo hướng chạy, đuôi thon
      q.push([P.x+u*ca-v*sa,P.y+u*sa+v*ca])}
    const f=v=>v.toFixed(1);let s=`M${f(q[0][0])} ${f(q[0][1])}`;
    for(let i=0;i<N;i++){const A=q[(i+N-1)%N],B=q[i],D=q[(i+1)%N],E=q[(i+2)%N];s+=`C${f(B[0]+(D[0]-A[0])/6)} ${f(B[1]+(D[1]-A[1])/6)} ${f(D[0]-(E[0]-B[0])/6)} ${f(D[1]-(E[1]-B[1])/6)} ${f(D[0])} ${f(D[1])}`}
    return s+"Z"}
  const nha=()=>{const r=hb.getBoundingClientRect();return{x:r.left+r.width/2,y:r.bottom,l:r.left,t:r.top,w:r.width}};
  const doi=(t,s=0)=>{tt=t;ts=s};

  function buoc(dt){ // một khung hình. trả về true nếu còn chuyển động
    T+=dt;ts+=dt;const sy=scrollY,dsy=sy-syCu;syCu=sy;vsy=lerp(vsy,dsy/dt,.35);if(Math.abs(vsy)<1)vsy=0;dau=top.getBoundingClientRect().bottom;
    const h=nha(),don=kep(vsy*.14,-80,80);let r=13,dinh=0; // don = nhìn trước chỗ trang sắp trôi tới
    if(tt==="ri"){const k=em(0,1.15,ts);r=lerp(3,11,k);P.x=h.x;P.y=h.y-8+k*k*16;P.vx=P.vy=0;dinh=1;muc=Math.min(muc,1-k*.6);if(ts>1.15){doi("chay");P.vy=260;dong(3);dich=null}}
    else if(tt==="chay"){muc=Math.max(0,muc-dt*3);
      if(dich){const ok=(y,s)=>trong(dich.x,y,dich.w,dich.h,dich.le,s);
        if(ok(dich.y,sy)&&ok(dich.y,sy+don)){ // vẫn trống: đứng yên trên màn hình, trang trôi bên dưới
          if(Math.abs(vsy)<30){nghi+=dt;if(nghi>.04&&!nhan){nghi=-1e9;const n=toi?dich.i?rong(sy):null:tim(sy);if(n)dich=n}}else nghi=0} // còn đang bay thì chọn chỗ đẹp nhất. đã đậu thì đứng yên cho khách bấm, chỉ giãn ra tại chỗ
        else if(ok(dich.y-dsy,sy)){dich.y-=dsy;P.y-=dsy;vet4.forEach(p=>p[1]-=dsy);nghi=0} // chữ sắp tới: trôi cùng trang
        else{dich=tim(sy+don,1);nghi=0}}
      else if(ts>.05){dich=tim(sy);if(!dich)doi("ve")}}
    else if(tt==="ve"){const n=ts>.25&&Math.abs(vsy)<900?tim(sy+don,1):null;if(n){doi("chay");dich=n}else if(Math.hypot(P.x-h.x,P.y-h.y)<16){doi("nha");P.vx=P.vy=0}}
    else if(tt==="nha"){const k=em(0,.3,ts);r=13*(1-k);P.x=h.x;P.y=h.y-12*k;dinh=k<1?1:0;muc=Math.min(1,muc+dt*2.6);if(ts>.6&&Math.abs(vsy)<30){ts=.6;if(tim(sy))doi("ri",.35)}}
    const chay=tt==="chay"&&dich,ve=tt==="ve",tx=chay?dich.x:h.x,ty=chay?dich.y:h.y+2,d=Math.hypot(tx-P.x,ty-P.y);
    const to=chay&&(d<7||(d<(P.s>.5?120:46)&&trong(P.x,P.y,dich.w-6,dich.h-6,0,sy)))?1:0,cu=P.s,B=Math.ceil(dt/.005),b=dt/B;let gt=0;toi=to;
    const de=!to&&P.s>.2&&!trong(P.x,P.y,Math.max(8,P.w*P.s-6),Math.max(8,P.h*P.s-6),0,sy); // đang đè lên nội dung lúc cuộn nhanh: thu nhanh gấp đôi
    for(let i=0;i<B;i++){
      if(chay||ve){const k=(ve?85:72)*(1-.9*kep(to?0:P.s,0,1)),c=1.6*Math.sqrt(k),ax=(tx-P.x)*k-P.vx*c,ay=(ty-P.y)*k-P.vy*c;P.vx+=ax*b;P.vy+=ay*b;P.x+=P.vx*b;P.y+=P.vy*b;gt=Math.max(gt,Math.hypot(ax,ay))}
      const ks=to?120:de?900:210;P.vs+=((to-P.s)*ks-P.vs*2*(to?.42:.75)*Math.sqrt(ks))*b;P.s+=P.vs*b;
      if(chay){P.vw+=((dich.w-P.w)*110-P.vw*12.6)*b;P.w+=P.vw*b;P.vh+=((dich.h-P.h)*110-P.vh*12.6)*b;P.h+=P.vh*b}
      for(const m of M){m.v-=(m.om*m.om*m.a+2*m.z*m.om*m.v)*b;m.a+=m.v*b}}
    if(gt>500)M.forEach(m=>m.v+=gt*dt*.012*m.k);if(cu<.4&&P.s>=.4&&to)dong(4.2); // phồng ra thì mặt nước dợn
    M.forEach(m=>m.p+=dt*.5);
    ve_(r,dinh,h,sy,dt);
    return tt!=="chay"&&!(tt==="nha"&&ts>=.6&&!vsy)||vsy||d>.4||Math.abs(P.s-1)>.004||Math.hypot(P.vx,P.vy)>2||song.length||M.some(m=>Math.abs(m.a)>.12||Math.abs(m.v)>1.5)||nghi>=0;
  }
  function ve_(r,dinh,h,sy,dt){
    const s=kep(P.s,-.05,1.25),w=Math.max(2*r,lerp(2*r,P.w,s)),H=Math.max(2*r,lerp(2*r,P.h,s)),co=tt!=="tat"&&r>.5,sp=Math.hypot(P.vx,P.vy);
    const muc_=tt==="chay"&&P.y+sy>vang[0]&&P.y+sy<vang[1];svg.classList.toggle("nn-muc",muc_);nut.classList.toggle("nn-muc",muc_); // nền vàng thì nước đen, nền đen thì nước vàng
    const p=co?duong(w,H,P.vx,P.vy,lerp(.45,1,kep(s,0,1))):"";for(const e of [than,cat,vien])e.setAttribute("d",p);
    vet4.unshift([P.x,P.y]);vet4.length=Math.min(vet4.length,40);
    con.forEach(([e,R],i)=>{const q=vet4[Math.min(vet4.length-1,Math.round((i+1)*.03/dt))];e.setAttribute("cx",q[0]);e.setAttribute("cy",q[1]);e.setAttribute("r",tt==="chay"||tt==="ve"?R*em(180,620,sp)*(1-kep(s,0,1)):0)});
    day.setAttribute("x",h.x-22);day.setAttribute("y",h.y-9);day.setAttribute("width",dinh*44);
    if(s<.97||dinh){const x=Math.min(P.x-w/2,dinh?h.l:1e9)-90,y=Math.min(P.y-H/2,dinh?h.t:1e9)-90;loc.setAttribute("x",x);loc.setAttribute("y",y);loc.setAttribute("width",w+180+dinh*h.w);loc.setAttribute("height",H+240);gThan.setAttribute("filter","url(#nn-dinh)")}else gThan.removeAttribute("filter");
    const q=Math.max(1,Math.min(w,H))/2,d=kep((Math.max(w,H)/2/q-1)/.8,0,1),m=(a,b)=>q*lerp(a,b,d),x=P.x-w/2,y=P.y-H/2+M[0].a*.5,sang=kep((Math.min(w,H)-14)/30,0,1);
    gSang.style.opacity=sang;vien.setAttribute("stroke-width",lerp(2,7,sang));
    vet.setAttribute("d",`M${x+m(.17,.36)} ${y+m(.78,.92)}Q${x+m(.25,.42)} ${y+m(.27,.42)} ${x+m(.74,1)} ${y+m(.17,.28)}`);vet.setAttribute("stroke-width",m(.085,.13));
    cham.setAttribute("cx",x+w-m(.42,.62));cham.setAttribute("cy",y+H-m(.36,.5));cham.setAttribute("rx",q*.09);cham.setAttribute("ry",q*.07);
    const hien=em(.72,.98,P.s);if(dich)datNut(dich,P.x,P.y,lerp(.7,1,kep(s,0,1.1)));nut.style.opacity=hien;nut.style.pointerEvents=toi&&P.s>.45&&tt==="chay"||nhan?"auto":"none";
    const L=(1-kep(muc,0,1))*108-4,g=muc>0&&muc<1?5:0;let pg="";for(let i=0;i<=12;i++)pg+=`${(i/.12).toFixed(1)}% ${(L+Math.sin(i*.9+T*13)*g).toFixed(1)}%,`;lop.style.clipPath=`polygon(${pg}100% 101%,0 101%)`; // mực nước trong nút đầu trang
    song=song.filter(e=>{e.t+=dt;const u=e.t/.6;if(u>=1){e.e.remove();return false}if(u>0){e.e.setAttribute("d",duong(w+90*u,H+90*u,0,0,2));e.e.style.opacity=(1-u)*.9}return true});
  }
  let coCu=null;
  function datNut(n,x,y,k){ // chữ và cỡ chỉ đặt lại khi đổi chỗ: thay chữ ở mỗi khung hình thì Safari có thể bỏ mất cú bấm
    if(coCu!==n){coCu=n;nut.textContent=n.i?"ĐẶT\nBÀN":"ĐẶT BÀN";nut.style.width=n.w+"px";nut.style.height=n.h+"px";nut.style.fontSize=n.fs+"px"}
    nut.style.transform=`translate(${x-n.w/2}px,${y-n.h/2}px) scale(${k})`}

  /* ---- vòng vẽ: chỉ chạy khi có gì chuyển động ---- */
  let khung=0,luc=0,daDat=false,hen=0,henQuet=0;
  const vong=t=>{const dt=kep((t-luc)/1000,.004,.034);luc=t;khung=buoc(dt)?requestAnimationFrame(vong):0};
  const day_=()=>{if(tt==="tat"||khung||document.hidden)return;if(nghi<0)nghi=0;luc=performance.now()-16;khung=requestAnimationFrame(vong)};
  const duoc=()=>/\bv-(lineup|photo)\b/.test(document.body.className)&&!daDat&&!an();
  function mo(){if(tt!=="tat"||!duoc())return;quet();syCu=scrollY;vsy=0;dau=top.getBoundingClientRect().bottom;const h=nha();P.x=h.x;P.y=h.y;
    if(tinh){tt="tinh";document.body.append(nut);nut.classList.add("nn-tinh");datTinh();return}
    Object.assign(P,{vx:0,vy:0,s:0,vs:0});M.forEach(m=>m.a=m.v=0);muc=1;dich=null;vet4=[];nghi=0;document.body.append(svg,nut);hb.classList.add("nn-voi");hb.append(lop);doi("ri");day_()}
  function dongLai(){if(tt==="tat")return;tt="tat";cancelAnimationFrame(khung);khung=0;song.forEach(e=>e.e.remove());song=[];svg.remove();nut.remove();lop.remove();hb.classList.remove("nn-voi")}
  /* máy bật giảm chuyển động: cuộn thì ẩn, dừng cuộn thì hiện ở chỗ trống */
  function datTinh(){const n=tim(scrollY),y=n&&n.y+scrollY;nut.style.opacity=n?1:0;nut.style.pointerEvents=n?"auto":"none";if(n){datNut(n,n.x,n.y,1);nut.classList.toggle("nn-muc",y>vang[0]&&y<vang[1])}}
  addEventListener("scroll",()=>{if(tt==="tinh"){nut.style.opacity=0;nut.style.pointerEvents="none";clearTimeout(hen);hen=setTimeout(()=>tt==="tinh"&&datTinh(),180)}else day_()},{passive:true});
  /* trang vẽ lại, ảnh về, dải thẻ vuốt ngang, xoay máy: quét lại chỗ trống */
  const quetLai=()=>{clearTimeout(henQuet);henQuet=setTimeout(()=>{if(app.querySelector(".done-sum"))daDat=true; // khách đã đặt xong: không mời nữa
    if(!duoc())return dongLai();if(tt==="tat")return mo();quet();if(tt==="tinh")datTinh();else day_()},160)};
  new MutationObserver(quetLai).observe(app,{childList:true,subtree:true});
  new MutationObserver(()=>{if(!duoc())dongLai();else quetLai()}).observe(document.body,{attributes:true,attributeFilter:["class"]});
  app.addEventListener("scroll",quetLai,{capture:true,passive:true});app.addEventListener("load",quetLai,true);app.addEventListener("click",quetLai);addEventListener("resize",quetLai); // click: "xem thêm" ở photo moment chỉ đổi class, không thêm thẻ mới
  document.addEventListener("visibilitychange",day_);
  setInterval(()=>{if(tt==="chay"&&!khung&&!document.hidden&&!document.querySelector("dialog[open]")){dong(.7);day_()}},7000); // lâu lâu gợn nhẹ một cái
  /* chạm xuống là gợn sóng, nhấc tay là mở form, điền sẵn đêm khách đang xem.
     nghe thẳng lúc nhấc tay chứ không đợi "click": nút đang động thì trình duyệt có thể nuốt mất click đầu */
  let that=false,lucMo=-1e9;
  const gon=()=>{if(tinh)return;dong(8);[0,.1].forEach(t=>song.push({t:-t,e:el("path",{class:"nn-song"},svg)}));day_()};
  const moForm=tre=>{const t=performance.now();if(t-lucMo<700)return;lucMo=t;const n=app.querySelector(".fly [data-ev]");if(n)nut.dataset.ev=n.dataset.ev;else delete nut.dataset.ev;
    setTimeout(()=>{that=true;nut.click();that=false},tinh?0:Math.max(0,tre))};
  nut.addEventListener("pointerdown",e=>{if(e.button)return;nhan={x:e.clientX,y:e.clientY,t:performance.now()};try{nut.setPointerCapture(e.pointerId)}catch(_){}gon()});
  nut.addEventListener("pointercancel",()=>{nhan=null});
  nut.addEventListener("pointerup",e=>{const a=nhan;nhan=null;if(a&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<14)moForm(110-(performance.now()-a.t))});
  nut.addEventListener("touchend",e=>{if(e.cancelable)e.preventDefault()},{passive:false}); // khỏi rơi thêm một cú bấm xuống form vừa mở
  nut.addEventListener("click",e=>{if(that)return;e.stopPropagation();e.preventDefault();if(performance.now()-lucMo>700){gon();moForm(110)}}); // trình đọc màn hình
  setTimeout(mo,cho);
}
