// node ops/assets/make_frames.js  -> api/app/assets/builtin/frames/<key>.png (+ preview thumbnails)
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const KEYS=['neon','degradado','envivo','gamer','pelicula','fuego','dorado','comic','podcast','noticias','minimal','glitch','polaroid','azul','corazones','retrotv','historia','sigueme','suave','tiktok','cinta','brillos','marquesina','redes','parte'];
(async()=>{const out=path.resolve(__dirname,'../../api/app/assets/builtin/frames');fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
for(const k of KEYS){await p.goto('file://'+path.resolve(__dirname,'frames.html')+'#'+k);await p.reload();await p.evaluate(()=>document.fonts.ready);
 await p.waitForTimeout(150);await p.screenshot({path:`${out}/${k}.png`,omitBackground:true});console.log(k)}
const BARE=['envivo','gamer','comic','podcast','noticias','polaroid','historia','sigueme','redes','parte'];fs.mkdirSync(out+'/bare',{recursive:true});
for(const k of BARE){await p.goto('file://'+path.resolve(__dirname,'frames.html')+'#'+k+'-bare');await p.reload();await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);await p.screenshot({path:`${out}/bare/${k}.png`,omitBackground:true});console.log('bare',k)}
await b.close()})();
