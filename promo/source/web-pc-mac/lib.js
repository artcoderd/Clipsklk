function scene(t,cut){ // creator "video": landscape or vertical, with dancing subs
  return `<div class="a" style="inset:0;background:radial-gradient(circle at 30% 30%,#fb923c,#db2777 50%,#4c1d95 100%)"></div>
   ${[0,1,2,3,4,5].map(k=>`<div class="a" style="left:${(rnd(k)*700+t*20*(k%2?1:-1))%700}px;top:${rnd(k+9)*900}px;width:${80+rnd(k+3)*120}px;height:${80+rnd(k+3)*120}px;border-radius:50%;background:rgba(255,255,255,${.08+rnd(k+5)*.1});filter:blur(8px)"></div>`).join('')}
   <div class="a c" style="top:${cut?330:300}px;font-size:${cut?470:300}px;transform:translateY(${Math.sin(t*5)*8}px) rotate(${Math.sin(t*3)*3}deg)">🧑‍🎤</div>
   <div class="a" style="left:${cut?110:240}px;top:${cut?760:560}px;font-size:${cut?200:130}px;transform:rotate(-15deg)">🎙️</div>`;
}
function icon(kind,size){
  if(kind==='tt')return `<div style="width:${size}px;height:${size}px;border-radius:${size*.24}px;background:#000;display:flex;align-items:center;justify-content:center;font-size:${size*.6}px;color:#fff;text-shadow:-5px -3px 0 #25f4ee,5px 3px 0 #fe2c55">♪</div>`;
  if(kind==='ig')return `<div style="width:${size}px;height:${size}px;border-radius:${size*.24}px;background:radial-gradient(circle at 30% 107%,#fdf497 0%,#fd5949 45%,#d6249f 60%,#285AEB 90%);display:flex;align-items:center;justify-content:center"><div style="width:${size*.56}px;height:${size*.56}px;border:${size*.07}px solid #fff;border-radius:${size*.17}px;display:flex;align-items:center;justify-content:center"><div style="width:${size*.22}px;height:${size*.22}px;border:${size*.06}px solid #fff;border-radius:50%"></div></div></div>`;
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#1877f2;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;font-family:Arial Black,MB;font-weight:900;font-size:${size*.8}px;color:#fff;line-height:.9">f</div>`;
}
