const {chromium}=require('playwright');
const N=+process.env.N||900;const dir=process.argv[2], times=process.argv[3]?process.argv[3].split(',').map(Number):null;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
await p.goto('file://'+dir+'/promo.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
if(times){for(const t of times){await p.evaluate(t=>render(t),t);await p.screenshot({path:`${dir}/check_${t}.jpg`,quality:80});}}
else{require('fs').mkdirSync(dir+'/frames',{recursive:true});for(let i=0;i<N;i++){await p.evaluate(t=>render(t),i/30);await p.screenshot({path:`${dir}/frames/f${String(i).padStart(4,'0')}.jpg`,quality:92});}}
await b.close();})();
