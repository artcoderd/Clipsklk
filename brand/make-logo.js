const {chromium}=require('playwright');const fs=require('fs');const S=process.argv[2],OUT=process.argv[3];
const mark=(size,tilt)=>{const layers=7,depth=size/36;let l='';for(let i=0;i<layers;i++)l+=`<span class="layer" style="transform:translateZ(${-(i+1)*depth}px);filter:brightness(${0.85-i*0.07})"></span>`;
 return `<span class="logo3d" style="--s:${size}px"><span class="inner" style="transform:${tilt?'rotateY(-18deg) rotateX(8deg)':'none'}">${tilt?l:''}<span class="face"><svg viewBox="0 0 40 40" width="62%" height="62%">
 <path d="M11 7h-2a5 5 0 0 0-5 5v16a5 5 0 0 0 5 5h2" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>
 <path d="M29 7h2a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5h-2" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>
 <path d="M16 12.5v15a1.6 1.6 0 0 0 2.4 1.4l11.5-7.5a1.6 1.6 0 0 0 0-2.8L18.4 11.1A1.6 1.6 0 0 0 16 12.5z" fill="#fff"/></svg></span></span></span>`;};
const css=`@font-face{font-family:MB;src:url(Montserrat-Black.ttf)}*{margin:0;padding:0;box-sizing:border-box}html,body{background:transparent}
.logo3d{display:inline-block;width:var(--s);height:var(--s);perspective:calc(var(--s)*6);flex-shrink:0}
.inner{position:relative;display:block;width:100%;height:100%;transform-style:preserve-3d}
.layer,.face{position:absolute;inset:0;border-radius:28%}
.layer{background:linear-gradient(135deg,#6b21a8,#9d174d 55%,#9a3412)}
.face{display:grid;place-items:center;background:linear-gradient(135deg,#c084fc,#ec4899 50%,#fb923c);box-shadow:inset 0 calc(var(--s)*.06) calc(var(--s)*.1) rgb(255 255 255/.45),inset 0 calc(var(--s)*-.08) calc(var(--s)*.12) rgb(0 0 0/.25)}
.face::after{content:"";position:absolute;inset:6% 10% 52% 10%;border-radius:40% 40% 50% 50%;background:linear-gradient(to bottom,rgb(255 255 255/.55),rgb(255 255 255/0))}
.word{font-family:MB;letter-spacing:-.02em;background:linear-gradient(90deg,#e879f9,#f472b6 50%,#fdba74);-webkit-background-clip:text;color:transparent;line-height:1}`;
(async()=>{const b=await chromium.launch();const p=await b.newPage();
const shot=async(w,h,body,file,bg)=>{fs.writeFileSync(S+'/p.html',`<html><head><meta charset="utf-8"><style>${css}</style></head><body style="width:${w}px;height:${h}px;${bg?'background:'+bg:''};display:flex;align-items:center;justify-content:center">${body}</body></html>`);
 await p.setViewportSize({width:w,height:h});await p.goto('file://'+S+'/p.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);await p.screenshot({path:OUT+'/'+file,omitBackground:!bg});};
await shot(1024,1024,mark(1024,false),'clipeo-icono.png');
await shot(1024,1024,`<div style="padding:60px">${mark(880,true)}</div>`,'clipeo-icono-3d.png');
const horiz=(s)=>`<div style="display:flex;align-items:center;gap:${s*.28}px">${mark(s,false)}<span class="word" style="font-size:${s*.78}px">Clipeo</span></div>`;
await shot(2400,800,horiz(560),'clipeo-logo-horizontal.png');
await shot(1600,1600,`<div style="display:flex;flex-direction:column;align-items:center;gap:80px">${mark(760,false)}<span class="word" style="font-size:300px">Clipeo</span></div>`,'clipeo-logo-vertical.png');
await shot(1080,1080,`<div style="display:flex;flex-direction:column;align-items:center;gap:50px">${mark(520,false)}<span class="word" style="font-size:180px">Clipeo</span></div>`,'clipeo-perfil-fondo-oscuro.png','radial-gradient(circle at 50% 40%,#2e1065,#07060d 75%)');
await b.close();})();
