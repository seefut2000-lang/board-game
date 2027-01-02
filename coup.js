// ศึกชิงแคร์รอต (เกมบลัฟแบบ Coup) — เซิร์ฟเวอร์ตัดสินทั้งหมด
const R={duke:'เจ้าพระยา',assassin:'มือสังหาร',captain:'ขุนโจร',ambassador:'ราชทูต',contessa:'รัชทายาท',inspector:'ผู้ตรวจการ'};
const A={income:['รับรายได้ +1'],aid:['เงินช่วยเหลือ +2'],coup:['โค่นอำนาจ (7)',null,7],tax:['เก็บอากร +3','duke'],kill:['ลอบสังหาร (3)','assassin',3],steal:['ปล้น 2','captain'],swap:['สับเปลี่ยนการ์ด','X'],spy:['ตรวจการ์ด','inspector']};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const up=(g,i)=>g.h[i].filter(c=>!c.up);
const living=g=>g.ids.filter(i=>up(g,i).length);
const nm=(r,i)=>r.players.find(p=>p.id===i)?.name||'?';
const say=(g,t)=>{g.log.push(t);if(g.log.length>8)g.log.shift()};
const count=(g,i,k)=>{const s=g.stats[i]||(g.stats[i]={bluff:0,catch:0,coup:0});s[k]++};
const event=(g,e)=>g.ev={n:++g.evn,...e};
// บลัฟผ่าน = อ้างบทที่ไม่มี แล้วไม่มีใครจับ
const slipped=(g,i,role)=>{if(!up(g,i).some(c=>c.r===role))count(g,i,'bluff')};
function wait(g,stage,who,sec){g.stage=stage;g.who=who;g.seq++;g.end=Date.now()+sec*1000}
function start(r){
  const n=r.players.length;if(n<2||n>10)throw Error('เกมนี้เล่นได้ 2–10 คน');
  const X=r.coupX==='inspector'?'inspector':'ambassador',copies=n<=6?3:n<=8?4:5;
  const g=r.c={ids:r.players.map(p=>p.id),X,h:{},coin:{},log:[],seq:0,turn:0,stats:{},evn:0,deck:shuffle(['duke','assassin','captain',X,'contessa'].flatMap(x=>Array(copies).fill(x)))};
  g.ids.forEach(i=>{g.h[i]=[{r:g.deck.pop()},{r:g.deck.pop()}];g.coin[i]=2});
  r.phase='coup';wait(g,'turn',[g.ids[0]],60);
}
function next(r){
  const g=r.c,l=living(g);
  if(l.length<2){say(g,'🏆 '+nm(r,l[0])+' ชนะ!');return wait(g,'end',[],0)}
  do g.turn=(g.turn+1)%g.ids.length;while(!up(g,g.ids[g.turn]).length);
  wait(g,'turn',[g.ids[g.turn]],60);
}
// ให้ผู้เล่นเสียการ์ด 1 ใบ แล้วทำต่อ
function lose(r,i,then){
  const g=r.c,c=up(g,i);
  g.then=then;
  if(c.length>1){g.loser=i;return wait(g,'lose',[i],20)}
  if(c.length){c[0].up=true;say(g,nm(r,i)+' เสีย '+R[c[0].r]+' และตกรอบ')}
  if(living(g).length<2)return next(r);
  then();
}
const others=(g,i)=>living(g).filter(x=>x!==i);
function declare(r,a,to){
  const g=r.c,by=g.ids[g.turn],[label,role,cost]=A[a];
  if(a==='coup'){count(g,by,'coup');event(g,{type:'coup',by,to})}
  g.act={a,by,to,role:role==='X'?g.X:role};g.coin[by]-=cost||0;
  say(g,nm(r,by)+': '+label+(to!=null?' → '+nm(r,to):''));
  if(g.act.role)return wait(g,'challenge',others(g,by),15);
  blocking(r);
}
const blockers=g=>g.act.a==='aid'?['duke']:g.act.a==='kill'?['contessa']:g.act.a==='steal'?['captain',g.X]:[];
function blocking(r){
  const g=r.c,{a,by,to}=g.act;
  const who=a==='aid'?others(g,by):blockers(g).length&&up(g,to).length?[to]:[];
  if(who.length)return wait(g,'block',who,15);
  resolve(r);
}
function challenge(r,x){
  const g=r.c,isBlock=g.stage==='blockCh',who=isBlock?g.block.by:g.act.by,role=isBlock?g.block.role:g.act.role;
  const card=up(g,who).find(c=>c.r===role);
  say(g,nm(r,x)+' ขอพิสูจน์ '+nm(r,who)+(card?' — มีจริง!':' — จับโกหกได้!'));
  if(card){
    g.deck.push(card.r);shuffle(g.deck);card.r=g.deck.pop();
    return lose(r,x,()=>isBlock?next(r):blocking(r));
  }
  if(!card){count(g,x,'catch');event(g,{type:'challenge',by:x,to:who,role:R[role]})}
  if(!isBlock)g.coin[who]+=A[g.act.a][2]||0;
  lose(r,who,()=>isBlock?resolve(r):next(r));
}
function resolve(r){
  const g=r.c,{a,by,to}=g.act;
  if(!up(g,by).length)return next(r);
  if(a==='income')g.coin[by]++;
  if(a==='aid')g.coin[by]+=2;
  if(a==='tax')g.coin[by]+=3;
  if(a==='steal'){const n=Math.min(2,g.coin[to]);g.coin[to]-=n;g.coin[by]+=n}
  if(a==='coup'||a==='kill'){if(up(g,to).length)return lose(r,to,()=>next(r))}
  if(a==='swap'){g.drawn=[g.deck.pop()];if(g.X==='ambassador')g.drawn.push(g.deck.pop());return wait(g,'pick',[by],30)}
  if(a==='spy'&&up(g,to).length)return wait(g,'show',[to],20);
  next(r);
}
function options(r,i){
  const g=r.c,o=[];if(!g.who.includes(i))return o;
  const add=(id,label)=>o.push({id,label});
  if(g.stage==='turn'){
    const coin=g.coin[i];
    for(const a in A){
      const [label,role,cost]=A[a];
      if(coin>=10&&a!=='coup'||coin<(cost||0)||a==='spy'&&g.X!=='inspector')continue;
      const text=label+(role&&role!=='X'?' · '+R[role]:a==='swap'?' · '+R[g.X]:'');
      if(['coup','kill','steal','spy'].includes(a))others(g,i).forEach(t=>add(a+':'+t,text+' → '+nm(r,t)));
      else add(a,text);
    }
  }
  if(g.stage==='challenge'||g.stage==='blockCh'){add('challenge','🔍 ขอพิสูจน์');if(g.stage==='challenge'&&i===g.act.to)blockers(g).forEach(x=>add('block:'+x,'🛡️ ขวางด้วย'+R[x]));add('pass','ปล่อยผ่าน')}
  if(g.stage==='block'){blockers(g).forEach(x=>add('block:'+x,'🛡️ ขวางด้วย'+R[x]));add('pass','ไม่ขวาง')}
  if(g.stage==='lose')up(g,i).forEach((c,k)=>add('card:'+k,'ทิ้ง '+R[c.r]));
  if(g.stage==='show')up(g,i).forEach((c,k)=>add('card:'+k,'ให้ตรวจ '+R[c.r]));
  if(g.stage==='inspect'){add('keep','ให้เก็บ '+R[g.seen.r]+' ไว้');add('change','บังคับเปลี่ยนใบนี้')}
  if(g.stage==='pick'){
    const all=[...up(g,i).map(c=>c.r),...g.drawn],n=up(g,i).length;
    all.forEach((x,k)=>{
      if(n===1)add('keep:'+k,'เก็บ '+R[x]);
      else all.forEach((y,m)=>{if(m>k)add('keep:'+k+','+m,'เก็บ '+R[x]+' + '+R[y])});
    });
  }
  return o;
}
function apply(r,i,id){
  const g=r.c,[k,v]=id.split(':');
  if(g.stage==='turn')return declare(r,k,v==null?null:+v);
  if(k==='challenge')return challenge(r,i);
  if(k==='pass'){
    g.who=g.who.filter(x=>x!==i);if(g.who.length)return;
    if(g.stage==='challenge')slipped(g,g.act.by,g.act.role);
    if(g.stage==='blockCh')slipped(g,g.block.by,g.block.role);
    return g.stage==='challenge'?blocking(r):g.stage==='block'?resolve(r):next(r);
  }
  if(k==='block'){g.block={by:i,role:v};say(g,nm(r,i)+' ขวางด้วย'+R[v]);return wait(g,'blockCh',others(g,i),15)}
  if(g.stage==='lose'){const c=up(g,i)[+v];c.up=true;say(g,nm(r,i)+' ทิ้ง '+R[c.r]);return living(g).length<2?next(r):g.then()}
  if(g.stage==='show'){g.seen=up(g,i)[+v];return wait(g,'inspect',[g.act.by],20)}
  if(g.stage==='inspect'){
    if(k==='change'){g.deck.push(g.seen.r);shuffle(g.deck);g.seen.r=g.deck.pop()}
    return next(r);
  }
  const mine=up(g,i),all=[...mine.map(c=>c.r),...g.drawn],keep=v.split(',').map(Number);
  mine.forEach((c,n)=>c.r=all[keep[n]]);
  g.deck.push(...all.filter((x,n)=>!keep.includes(n)));shuffle(g.deck);g.drawn=[];next(r);
}
// หมดเวลา: เลือกทางที่ปลอดภัยให้อัตโนมัติ
function tick(r){
  const g=r.c;if(r.phase!=='coup'||g.stage==='end'||Date.now()<g.end)return;
  if(['challenge','block','blockCh'].includes(g.stage)){g.who=[g.who[0]];return apply(r,g.who[0],'pass')}
  const o=options(r,g.who[0]);
  apply(r,g.who[0],(o.find(x=>x.id==='income'||x.id==='keep')||o[0]).id);
}
function view(r,p){
  const base={game:'coup',code:r.code,phase:r.phase,me:p.id,host:r.host===p.id,now:Date.now(),mode:r.coupX||'ambassador',players:r.players.map(x=>({id:x.id,key:x.key,name:x.name,face:x.face,av:x.av})),opt:{},log:[]};
  const g=r.c;if(r.phase!=='coup')return base;
  base.players.forEach(x=>{x.coin=g.coin[x.id];x.cards=g.h[x.id].map(c=>c.up?{r:R[c.r],up:true}:x.id===p.id?{r:R[c.r]}:{})});
  return {...base,stage:g.stage,who:g.who,turn:g.ids[g.turn],seq:g.seq,end:g.end,log:g.log,opts:options(r,p.id),ev:g.ev,stats:g.stage==='end'?g.stats:undefined,
    act:['turn','end'].includes(g.stage)||!g.act?undefined:{by:g.act.by,to:g.act.to,role:g.stage==='blockCh'?g.block.role:g.act.role,blockBy:g.stage==='blockCh'?g.block.by:undefined},
    peek:g.stage==='inspect'&&g.act.by===p.id?R[g.seen.r]:undefined};
}
function handle(r,p,q){
  if(q.op==='mode'&&r.host===p.id&&r.phase==='lobby')r.coupX=q.mode==='inspector'?'inspector':'ambassador';
  if(q.op==='start'&&r.host===p.id&&r.phase==='lobby'){start(r);r.players.forEach(x=>x.result=null)}
  // ใครกดก่อนก็กลับห้องรอได้ คนอื่นยังดูหน้าผลของตัวเองต่อจนกว่าจะกด (server.js ใช้ p.result)
  if(q.op==='lobby'&&r.phase==='coup'&&r.c.stage==='end'){r.players.forEach(x=>x.result=view(r,x));r.phase='lobby';p.result=null}
  tick(r);
  if(q.op==='act'&&r.phase==='coup'&&q.seq===r.c.seq&&options(r,p.id).some(o=>o.id===q.id))apply(r,p.id,q.id);
  return view(r,p);
}
module.exports={handle};
