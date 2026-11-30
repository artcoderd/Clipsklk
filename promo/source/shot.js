const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:393,height:852},deviceScaleFactor:3});
await p.goto('http://localhost:3000/bienvenida',{waitUntil:'networkidle'});await p.waitForTimeout(4500);
await p.screenshot({path:process.argv[2]+'/shot.png',fullPage:true});await b.close();})();
