// หน้าจอศึกชิงแคร์รอต
(()=>{
const css=document.createElement('style');
css.textContent=`#coup{position:fixed;inset:0;z-index:9;overflow-y:auto;padding:56px 12px 90px;background:radial-gradient(#5a3a22,#24140b);color:#fbeecb;text-align:center}
#coup>div{max-width:640px;margin:auto}#coup h2{color:#ffd978;margin:.3em}
#coup .pl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
#coup .p,#coup .box{background:linear-gradient(#70462a,#4a2814);border:2px solid #b98a45;border-radius:12px;padding:8px;margin:8px 0;overflow-wrap:anywhere}
#coup .p.turn{border-color:#ffe29a;box-shadow:0 0 12px #ffd35c}
#coup button{width:auto;margin:4px;padding:10px 14px;border-radius:10px;border:2px solid #d99a3d;background:#8a2b25;color:#fff3d0;font:inherit}
.coupgo{position:fixed;z-index:12;left:8px;top:58px;width:auto!important;padding:8px 12px;border-radius:10px;border:2px solid #ffd47a;background:#8a2b25;color:#fff3d0}`;
document.head.append(css);
let st,box;
const add=(tag,text,parent,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;parent.append(e);return e};
const btn=(t,f,p)=>{add('button',t,p).onclick=f};
const clear=()=>{document.getElementById('coup')?.remove();document.querySelector('.coupgo')?.remove()};
function show(s){
  const y=document.getElementById('coup')?.scrollTop;clear();st=s;document.querySelectorAll('.sumbtn,.skillbar').forEach(e=>e.remove());
  const root=add('div','',document.body);root.id='coup';box=add('div','',root);
  add('h2','🥕 ศึกชิงแคร์รอต',box);
  const name=i=>s.players.find(p=>p.id===i)?.name;
  if(s.phase!=='coup'){
    add('div','รหัสห้อง '+s.code+' · '+s.players.length+' คน',box,'box');
    const l=add('div','',box,'pl');s.players.forEach(p=>add('div','🐰 '+p.name+(p.id===s.me?' (คุณ)':''),l,'p'));
    add('p','บทที่ใช้: '+(s.mode==='inspector'?'ผู้ตรวจการ':'ราชทูต'),box);
    if(s.host){
      btn('สลับ ราชทูต/ผู้ตรวจการ',()=>call('mode',{mode:s.mode==='inspector'?'ambassador':'inspector'}),box);
      if(s.players.length>=2&&s.players.length<=10)btn('▶ เริ่มเกม',()=>call('start'),box);
      else add('p','ต้องมีผู้เล่น 2–10 คน',box);
      btn('กลับไปเกมอื่น',()=>call('game',{game:'wolf'}),box);
    }else add('p','รอเจ้าของห้องเริ่มเกม',box);
  }else{
    const l=add('div','',box,'pl');
    s.players.forEach(p=>{
      const d=add('div','',l,'p'+(p.id===s.turn?' turn':''));
      add('b',p.name+(p.id===s.me?' (คุณ)':''),d);add('div','🥕 '+p.coin,d);
      add('div',p.cards.map(c=>c.up?'✖ '+c.r:c.r?'🎴 '+c.r:'🂠').join('  '),d);
    });
    const log=add('div','',box,'box');s.log.forEach(t=>add('div',t,log));
    const a=add('div','',box,'box');
    if(s.stage!=='end'){add('div','',a).id='ctime';add('b',s.opts.length?'ตาคุณตัดสินใจ':'รอ '+s.who.map(name).join(', '),a)}
    if(s.peek)add('p','การ์ดที่ตรวจเจอ: '+s.peek,a);
    const o=add('div','',a);s.opts.forEach(x=>btn(x.label,()=>call('act',{id:x.id,seq:s.seq}),o));
    if(s.stage==='end'&&s.host)btn('เล่นอีกรอบ',()=>call('lobby'),a);
  }
  if(y)root.scrollTop=y;
}
const baseDraw=draw,baseReset=reset;
draw=s=>{
  if(s.game==='coup')return show(s);
  clear();baseDraw(s);
  if(s.phase==='lobby'&&s.host){const b=add('button','🥕 ศึกชิงแคร์รอต',document.body,'coupgo');b.onclick=()=>call('game',{game:'coup'})}
};
reset=()=>{clear();baseReset()};
if(last)last='{}'; // บังคับวาดใหม่ เผื่อหน้าจอวาดไปก่อนไฟล์นี้โหลดเสร็จ
// นับถอยหลัง และกระตุ้นให้เซิร์ฟเวอร์เดินเกมเมื่อหมดเวลา
let offset=0,seen;
setInterval(()=>{
  const e=document.getElementById('ctime');if(!e||!st)return;
  if(seen!==st){seen=st;offset=st.now-Date.now()}
  e.textContent='⏱ '+Math.max(0,Math.ceil((st.end-Date.now()-offset)/1000))+' วินาที';
},300);
})();
