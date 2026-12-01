const {chromium}=require('playwright');const G=process.argv[2];
const TITLES=JSON.parse(process.argv[3]);
const css=`@font-face{font-family:MB;src:url(fonts/Montserrat-Black.ttf)}@font-face{font-family:MBold;src:url(fonts/Montserrat-Bold.ttf)}*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;font-family:MB;color:#fff}.a{position:absolute}`;
const X=180,Y=262,W=720,H=1558,R=64;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
const page=async(html,file,transparent)=>{require('fs').writeFileSync(G+'/_p.html',`<html><head><meta charset="utf-8"><style>${css}</style></head><body style="background:${transparent?'transparent':'#0b0716'}">${html}</body></html>`);await p.goto('file://'+G+'/_p.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);await p.screenshot({path:G+'/'+file,omitBackground:!!transparent});};
await page(`<div class="a" style="inset:0;background:radial-gradient(circle at 50% 30%,#4c1d95,#0b0716 70%)"></div>
 <div class="a" style="left:-300px;top:1200px;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,rgba(236,72,153,.35),transparent 65%)"></div>
 <div class="a" style="right:-300px;top:-200px;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,rgba(56,189,248,.25),transparent 65%)"></div>
 <div class="a" style="left:${X-16}px;top:${Y-16}px;width:${W+32}px;height:${H+32}px;border-radius:${R+16}px;background:#16122a;box-shadow:0 0 0 4px #3a3256,0 40px 120px rgba(0,0,0,.7),0 0 120px rgba(168,85,247,.35)"></div>
 <div class="a" style="left:0;right:0;bottom:34px;text-align:center;font-family:MBold;font-size:34px;color:rgba(255,255,255,.6)">clipeo.us</div>`,'bg.png');
// mask: opaque bezel color outside rounded screen
await page(`<div class="a" style="left:${X}px;top:${Y}px;width:${W}px;height:${H}px;border-radius:${R}px;box-shadow:0 0 0 40px #16122a"></div>`,'mask.png',true);
for(const [k,t,sub] of TITLES){await page(`<div class="a" style="left:60px;right:60px;top:52px;text-align:center">
 <div style="display:inline-block;font-family:MBold;font-size:26px;letter-spacing:3px;color:#f0abfc;background:rgba(240,171,252,.12);border:2px solid rgba(240,171,252,.35);border-radius:999px;padding:8px 22px">● GRABACIÓN REAL DE LA APP</div>
 <div style="margin-top:22px;font-size:66px;line-height:1.05;text-shadow:0 6px 24px rgba(0,0,0,.6)">${t}</div></div>
 ${sub?`<div class="a" style="right:40px;top:${Y+40}px;transform:rotate(4deg);background:linear-gradient(90deg,#f59e0b,#ef4444);border-radius:24px;padding:14px 24px;font-size:36px;box-shadow:0 14px 40px rgba(0,0,0,.5)">${sub}</div>`:''}`,`t_${k}.png`,true);}
await page(`<div class="a" style="inset:0;background:radial-gradient(circle at 50% 40%,#6d28d9,#0b0716 70%)"></div>
 <div class="a" style="left:0;right:0;top:520px;text-align:center"><img src="logo.svg" style="width:300px;height:300px;border-radius:70px;box-shadow:0 30px 90px rgba(217,70,239,.6)"></div>
 <div class="a" style="left:0;right:0;top:880px;text-align:center;font-size:150px;background:linear-gradient(90deg,#f0abfc,#fff,#fdba74);-webkit-background-clip:text;color:transparent">Clipeo</div>
 <div class="a" style="left:0;right:0;top:1090px;text-align:center;font-size:84px">clipeo.us</div>
 <div class="a" style="left:0;right:0;top:1250px;text-align:center"><span style="display:inline-block;border-radius:999px;padding:18px 46px;background:linear-gradient(90deg,#d946ef,#f97316);font-size:60px">Empieza hoy ✨</span></div>`,'end.png');
await b.close();})();
