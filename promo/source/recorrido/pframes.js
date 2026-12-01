const {chromium}=require('playwright');const dir=process.argv[2],N=+process.argv[3];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:720}});
await p.goto('file://'+dir+'/podcast.html');await p.waitForFunction(()=>window.ready);await p.evaluate(()=>document.fonts.ready);
require('fs').mkdirSync(dir+'/pf',{recursive:true});
for(let i=0;i<N;i++){await p.evaluate(t=>render(t),i/15);await p.screenshot({path:`${dir}/pf/f${String(i).padStart(4,'0')}.jpg`,quality:88});}
await b.close();})();
