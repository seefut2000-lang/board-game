// วงจับโกหก: รัน `node server.js` แล้วเปิด http://localhost:3000 (ไม่ต้องลงแพ็กเกจ)
const http=require('http'),fs=require('fs'),path=require('path'),rooms=new Map();
const fail=m=>{throw new Error(m)};
const shuffle=a=>a.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
const alive=r=>r.players.filter(p=>r.roles[p.id]&&!r.dead.includes(p.id));
// ชื่อยาวได้ไม่จำกัด แต่ในข้อความประกาศจะย่อ ไม่ให้ดันเนื้อหาอื่นหาย
const short=n=>{const c=Array.from(n||'');return c.length>24?c.slice(0,24).join('')+'…':n};
const name=(r,i)=>short(r.players[i]?.name);
const clean=v=>String(v||'').trim();
// ชื่อในห้องเดียวกันห้ามซ้ำ (ไม่สนตัวพิมพ์เล็กใหญ่และจำนวนเว้นวรรค)
const nameKey=v=>clean(v).replace(/\s+/g,' ').normalize('NFC').toLowerCase();
const taken=(r,v,me)=>r.players.some(x=>x!==me&&nameKey(x.name)===nameKey(v));
const freeName=(r,v)=>{let n=v,i=2;while(taken(r,n))n=v+' '+i++;return n};
const KICKED='คุณถูกเตะออกจากห้อง';
const clear=r=>r.players.forEach(p=>p.pick=null);
function start(r){
  const wolf=r.game==='wolf',n=r.players.length;
  if(n<(wolf?4:3))fail('คนยังไม่พอ');
  if(!wolf)return startCheese(r);
  const list=['wolf','seer','doc','vil','jester','cop','watch'];
  // บทที่เจ้าของห้องปิดไว้จะถูกแทนด้วยชาวบ้าน
  for(const k in r.opt)if(!r.opt[k]&&list.includes(k))list.splice(list.indexOf(k),1);
  if(n>7)list.splice(1,0,'wolf');
  if(n>=12)list.splice(1,0,'wolf');
  r.roles={};shuffle(r.players.map(p=>p.id)).forEach((id,i)=>r.roles[id]=list[i]||'vil');
  Object.assign(r,{dead:[],shot:false,notes:{},check:{},msg:'',n:1,log:[],fx:{id:r.fx?.id||0,list:[]},accused:null});go(r,'night');
}
// ===== หนูชีส =====
// กลางคืนนับ ตี 1-6 ชั่วโมงละเท่ากัน (แม้ไม่มีใครตื่น จะได้จับทางไม่ได้) แล้วขั้นที่ 7 โจรสะกิดลูกสมุน
const die=()=>1+Math.random()*6|0;
const HOUR=+process.env.HOUR_MS||12000,RECRUIT=45000,ROLL=+process.env.ROLL_MS||30000;
const thiefOf=r=>r.players.find(p=>r.roles[p.id]==='thief').id;
function startCheese(r){
  const n=r.players.length;
  if(n>14)fail('หนูชีสเล่นได้ 3–14 คน');
  const t=Math.random()*n|0;
  r.roles={};r.dice={};r.used={};r.watch={};
  r.players.forEach(p=>{r.roles[p.id]=p.id===t?'thief':'mouse';r.dice[p.id]=[die()]});
  Object.assign(r,{dead:[],notes:{},msg:'',n:1,log:[],fx:{id:r.fx?.id||0,list:[]},accused:null,step:1,stolen:false});
  go(r,'roll');r.end=Date.now()+ROLL;r.players.forEach(p=>r.notes[p.id]='');
  // บทพิเศษสุ่มจากคนที่ไม่ใช่โจร: หนูบ้า (4 คนขึ้นไป) และหนูคู่หู 2 คน (5 คนขึ้นไป)
  const rest=shuffle(r.players.map(p=>p.id).filter(i=>r.roles[i]!=='thief'));
  if(r.opt.madmouse&&n>=4)r.roles[rest.pop()]='madmouse';
  if(r.opt.twin&&n>=5){
    const [a,b]=[rest.pop(),rest.pop()];
    for(const [me,o] of [[a,b],[b,a]]){r.roles[me]='twin';add(r,me,'🤝 คู่หูของคุณ: '+name(r,o))}
  }
  if(r.opt.detective&&n>=6&&rest.length)r.roles[rest.pop()]='detective';
  if(r.opt.guard&&n>=7&&rest.length)r.roles[rest.pop()]='guard';
}
const awake=r=>r.players.filter(p=>r.dice[p.id][0]===r.step);
const add=(r,id,t)=>r.notes[id]+=(r.notes[id]?' · ':'')+t;
function wake(r){
  clear(r);
  const up=awake(r),t=thiefOf(r);
  up.forEach(p=>{
    if(p.id!==t)add(r,p.id,r.stolen?'🧀 ชีสหายไปแล้ว':'🧀 ชีสยังอยู่');
    const others=up.filter(x=>x!==p).map(x=>short(x.name));
    add(r,p.id,'ตื่นตี '+r.step+' · '+(others.length?'ตื่นพร้อม: '+others.join(', '):'ตื่นคนเดียว'));
  });
}
const canSteal=(r,p)=>r.phase==='night'&&!r.stolen&&r.roles[p.id]==='thief'&&r.dice[p.id][0]===r.step;
// คนที่ตื่นอยู่รู้แค่ว่าชีสหาย ไม่รู้ว่าใครหยิบ
function steal(r){
  const t=thiefOf(r);r.stolen=true;
  awake(r).forEach(p=>{if(p.id!==t)r.notes[p.id]=r.notes[p.id].replace('🧀 ชีสยังอยู่','🧀 ชีสหายไปแล้ว')});
  add(r,t,'🧀 คุณขโมยชีสแล้ว');
}
function recruit(r,id){
  const t=thiefOf(r);
  r.roles[id]='henchman';
  add(r,id,'🤝 '+name(r,t)+' สะกิดคุณเป็นลูกสมุน (โจรตื่นตี '+r.dice[t][0]+')');
  add(r,t,'🤝 ลูกสมุน: '+name(r,id)+' (ตื่นตี '+r.dice[id][0]+')');
  go(r,'day');r.msg='ชีสหายไปแล้ว! ใครคือโจร';
}
// พลังพิเศษ: นักสืบตรวจได้ 1 ครั้ง ตั้งแต่ตอนสุ่มบท กลางคืน หรือกลางวัน ยามเลือกเฝ้า 1 ชั่วโมงที่ไม่ใช่เวลาตื่นของตัวเอง
function skill(r,p){
  const role=r.roles[p.id];
  if(role==='detective'&&['roll','night','day'].includes(r.phase)&&!r.used[p.id])return {type:'check',list:r.players.filter(x=>x!==p).map(x=>[x.id,x.name])};
  if(role==='guard'&&r.watch[p.id]==null&&(r.phase==='roll'||r.phase==='night'&&r.step<6)){
    const from=r.phase==='roll'?0:r.step;
    return {type:'watch',list:[1,2,3,4,5,6].filter(h=>h>from&&h!==r.dice[p.id][0]).map(h=>[h,'ตี '+h])};
  }
}
function useSkill(r,p,t){
  const s=skill(r,p);if(!s||!s.list.some(x=>x[0]===t))return;
  if(s.type==='watch'){r.watch[p.id]=t;add(r,p.id,'🔭 จะเฝ้าตอนตี '+t)}
  else{r.used[p.id]=true;add(r,p.id,'🕵️ '+name(r,t)+(r.roles[t]==='thief'?' เป็นโจร':' ไม่ใช่โจร'))}
}
// รายงานยามส่งตอนจบชั่วโมง จะได้เห็นว่าชีสยังอยู่ไหม
function report(r){
  r.players.forEach(p=>{
    if(r.roles[p.id]!=='guard'||r.watch[p.id]!==r.step)return;
    add(r,p.id,'🔭 ตี '+r.step+' ตื่น: '+(awake(r).map(x=>short(x.name)).join(', ')||'ไม่มีใคร')+' | '+(r.stolen?'ชีสหายไปแล้ว':'ชีสยังอยู่'));
  });
}
function targets(r,p){
  const others=r.players.filter(x=>x!==p).map(x=>x.id);
  if(r.step===7)return r.roles[p.id]==='thief'?others:[];
  const up=awake(r);
  return up.length===1&&up[0]===p&&p.pick==null?others:[];
}
function pickCheese(r,p,t){
  if(r.phase==='roll'){if(t===1)p.pick=t;return}
  if(r.phase==='day'){if(t===1||t===null)p.pick=t;return}
  if(r.phase==='vote'){if(t===null||t===-1||r.players.some(x=>x.id===t))p.pick=t;return}
  if(r.phase!=='night'||!targets(r,p).includes(t))return;
  if(r.step===7)return recruit(r,t);
  p.pick=t;add(r,p.id,'👀 เต๋าของ '+name(r,t)+' คือ '+r.dice[t][0]);
}
function tickCheese(r){
  const late=r.end&&Date.now()>=r.end,all=r.players.every(p=>p.pick!=null);
  if(r.phase==='roll'){if(late||all){go(r,'night');wake(r);r.end=Date.now()+HOUR}}
  else if(r.phase==='night'){
    while(r.phase==='night'&&Date.now()>=r.end){
      // โจรไม่ได้กดจนหมดชั่วโมง ระบบหยิบให้ เกมจะได้ไม่ค้าง
      if(canSteal(r,r.players.find(p=>p.id===thiefOf(r))))steal(r);
      if(r.step<=6)report(r);
      if(r.step<6){r.step++;wake(r);r.end+=HOUR}
      else if(r.step===6){r.step=7;clear(r);r.end=Date.now()+RECRUIT}
      else{const t=thiefOf(r);recruit(r,shuffle(r.players.filter(p=>p.id!==t))[0].id)}
    }
  }else if(r.phase==='day'){if(late||r.players.filter(p=>p.pick===1).length*2>r.players.length)go(r,'vote')}
  else if(r.phase==='vote'&&(late||all)){
    const c={};r.players.forEach(p=>p.pick>=0&&p.pick!=null&&(c[p.pick]=(c[p.pick]||0)+1));
    const max=Math.max(0,...Object.values(c)),t=thiefOf(r),caught=max>0&&c[t]===max;
    r.voted=Object.keys(c).filter(i=>c[i]===max).map(Number);
    const out=r.voted.map(i=>name(r,i)).join(', ')||'ไม่มีใคร';
    // หนูบ้าโดนโหวตสูงสุด (รวมเสมอ) ชนะคนเดียว
    const mad=max>0&&r.voted.some(i=>r.roles[i]==='madmouse');
    const v=(mad?'หนูบ้าชนะคนเดียว!':caught?'หนูชาวบ้านชนะ!':'โจรชนะ!')+' โจรคือ '+name(r,t);
    r.msg='โหวตสูงสุด: '+out+' · '+v;
    note(r,'🗳️ โหวตสูงสุด: '+out);note(r,'🏆 '+v);
    show(r,[['vote',v]],r.n);go(r,'end');
  }
}
function top(list){
  const c={};list.forEach(p=>p.pick!=null&&(c[p.pick]=(c[p.pick]||0)+1));
  const s=Object.entries(c).sort((a,b)=>b[1]-a[1]);
  return s.length&&(s.length<2||s[0][1]>s[1][1])?+s[0][0]:null;
}
const SEC={vote:60,defense:30,confirm:30,night:120};
function go(r,phase){r.phase=phase;const sec=phase==='day'?r.minutes*60:SEC[phase];r.end=sec?Date.now()+sec*1000:0;clear(r)}
const note=(r,t)=>{let d=r.log.find(x=>x.n===r.n);if(!d)r.log.push(d={n:r.n,lines:[]});d.lines.push(t)};
const show=(r,list,sum)=>r.fx={id:r.fx.id+1,list,sum:sum||null};
const acts=(r,p)=>['wolf','seer','doc','watch'].includes(r.roles[p.id])||(r.roles[p.id]==='cop'&&!r.shot);
function win(r){
  const left=alive(r),w=left.filter(p=>r.roles[p.id]==='wolf').length;
  return !w?'ชาวบ้านชนะ!':w>=left.length-w?'หมาป่าชนะ!':'';
}
function night(r){
  const a=alive(r),by=x=>a.find(p=>r.roles[p.id]===x),fx=[];
  let out=top(a.filter(p=>r.roles[p.id]==='wolf'));
  const saved=by('doc')?.pick,cop=by('cop'),w=by('watch'),killed=[];
  if(out!=null&&out===saved){fx.push(['save','บอดี้การ์ดป้องกันการโจมตีไว้ได้']);note(r,'🛡️ มีคนถูกโจมตีแต่รอด');out=null}
  if(out!=null){killed.push(out);fx.push(['kill',name(r,out)+' ถูกหมาป่าฆ่า']);note(r,'🐺 '+name(r,out)+' ถูกหมาป่าฆ่า')}
  if(cop&&!r.shot&&cop.pick>=0&&cop.pick!=null){
    r.shot=true;
    if(cop.pick!==saved&&cop.pick!==out){killed.push(cop.pick);fx.push(['shot',name(r,cop.pick)+' ถูกยิง']);note(r,'🔫 '+name(r,cop.pick)+' ถูกยิง')}
  }
  if(w&&w.pick!=null)r.notes[w.id]='บ้าน '+name(r,w.pick)+' มีคนไปหา: '+(a.filter(p=>p!==w&&p.pick===w.pick).map(p=>short(p.name)).join(', ')||'ไม่มี');
  r.dead.push(...killed);
  r.msg=killed.length?killed.map(i=>name(r,i)).join(', ')+' ตายเมื่อคืน':'เมื่อคืนไม่มีใครตาย';
  if(!killed.length){if(!fx.length)fx.push(['calm','คืนนี้สงบ ไม่มีใครตาย']);note(r,'🌙 ไม่มีใครตายตอนกลางคืน')}
  const v=win(r);
  if(v){r.msg+=' · '+v;note(r,'🏆 '+v);show(r,fx,r.n);go(r,'end')}else{show(r,fx);go(r,'day')}
}
function finish(r,out){
  const fx=[],n=r.n;
  if(out!=null){fx.push(['vote',name(r,out)+' ถูกโหวตออก']);note(r,'🗳️ '+name(r,out)+' ถูกโหวตออก')}
  else{fx.push(['spare','ไม่มีใครถูกโหวตออก']);note(r,'🕊️ ไม่มีใครถูกโหวตออก')}
  r.accused=null;
  let v='';
  if(out!=null){
    r.dead.push(out);
    if(r.roles[out]==='jester'){v=name(r,out)+' เป็นคนบ้า ชนะคนเดียว!';fx.push(['jester',v])}
    else v=win(r);
  }
  r.msg=fx[0][1]+(v?' · '+v:'');
  if(v)note(r,'🏆 '+v);
  show(r,fx,n);
  if(v)return go(r,'end');
  r.n++;go(r,r.game==='wolf'?'night':'day');
}
function tick(r){
  if(r.game==='cheese')return tickCheese(r);
  const late=r.end&&Date.now()>=r.end,a=alive(r);
  if(r.phase==='night'){if(late||a.filter(p=>acts(r,p)).every(p=>p.pick!=null))night(r)}
  else if(r.phase==='day'){if(late||a.filter(p=>p.pick===1).length*2>a.length)go(r,'vote')}
  else if(r.phase==='vote'){
    if(!late&&!a.every(p=>p.pick!=null))return;
    const t=top(a);
    if(t==null||t<0)return finish(r,null);
    go(r,'defense');r.accused=t;r.msg=name(r,t)+' ถูกเสนอชื่อ มีเวลาแก้ตัว';
  }else if(r.phase==='defense'){if(late){go(r,'confirm');r.msg='ยืนยันจะโหวต '+name(r,r.accused)+' ออกไหม'}}
  else if(r.phase==='confirm'){
    const v=a.filter(p=>p.id!==r.accused);
    if(late||v.every(p=>p.pick!=null))finish(r,v.filter(p=>p.pick===1).length>v.filter(p=>p.pick===0).length?r.accused:null);
  }
}
function view(r,p){
  const role=r.roles[p.id],end=r.phase==='end';
  let info='';
  if(role==='wolf')info='ฝูง: '+r.players.filter(x=>r.roles[x.id]==='wolf').map(x=>short(x.name)).join(', ');
  const check=r.check?.[p.id]||null;
  if(role==='watch'||role==='seer'||r.game==='cheese')info=r.notes[p.id]||'';
  const cheese=r.game==='cheese'&&r.phase!=='lobby';
  return {skill:cheese&&r.roles[p.id]?skill(r,p):undefined,dur:cheese&&r.phase==='night'?(r.step===7?RECRUIT:HOUR):undefined,canSteal:cheese&&canSteal(r,p),gone:cheese&&r.phase==='night'&&awake(r).includes(p)?r.stolen:undefined,dice:cheese?r.dice[p.id]:undefined,step:cheese?r.step:undefined,awake:cheese&&r.phase==='night'&&awake(r).includes(p),targets:cheese&&r.phase==='night'?targets(r,p):undefined,check,now:Date.now(),code:r.code,phase:r.phase,game:r.game,minutes:r.minutes,opt:r.opt,n:r.n,msg:r.msg,me:p.id,host:r.host===p.id,role,info,pick:p.pick,shot:r.shot,end:r.end,accused:r.accused,log:r.log||[],fx:r.fx||{id:0,list:[]},
    players:r.players.map(x=>({id:x.id,key:x.key,name:x.name,face:x.face,av:x.av,viewing:!!x.result,dead:r.dead.includes(x.id),voted:['day','vote','confirm'].includes(r.phase)&&x.pick!=null,role:end?r.roles[x.id]:undefined,top:end&&r.game==='cheese'?r.voted.includes(x.id):undefined,
      // เป้าของหมาป่า ส่งให้เฉพาะหมาป่าด้วยกันตอนกลางคืน
      bite:r.phase==='night'&&role==='wolf'&&r.roles[x.id]==='wolf'&&!r.dead.includes(x.id)&&!r.dead.includes(p.id)?x.pick:undefined}))};
}
// เปิดห้องรอ: คนที่ยังไม่กดออกจากหน้าผล จะเก็บหน้าผลของตัวเองไว้ดูต่อ
function toLobby(r){
  r.players.forEach(p=>p.result=view(r,p));
  r.phase='lobby';r.roles={};r.dead=[];r.msg='';r.log=[];r.end=0;clear(r);
}
// แชทและสัญญาณเสียง: พูด/พิมพ์ได้ตอนรอ กลางวัน โหวต และจบเกม (คนตายฟังได้อย่างเดียว)
function talk(r,p,q){
  const open=['lobby','end'].includes(r.phase),can=open||r.phase==='coup'||['day','vote','defense','confirm'].includes(r.phase)&&!r.dead.includes(p.id);
  r.chat=r.chat||[];r.cid=r.cid||0;const now=Date.now(),text=String(q.text||'').trim().slice(0,200);
  if(text&&can&&now-(p.said||0)>500){p.said=now;r.chat.push({id:++r.cid,key:p.key,name:p.name,text});if(r.chat.length>60)r.chat.shift()}
  if(q.vid){p.vid=String(q.vid).slice(0,20);p.voiceAt=now}else p.vid=null;
  for(const m of Array.isArray(q.signals)?q.signals.slice(0,30):[]){
    const to=r.players.find(x=>x.key===m.to);
    if(to&&to.vid){to.sig=to.sig||[];if(to.sig.length<40)to.sig.push({from:p.key,vid:p.vid,type:m.type,sdp:String(m.sdp)})}
  }
  const signals=p.sig||[];p.sig=[];
  return {me:p.key,can,msgs:r.chat.filter(m=>m.id>(+q.after||0)),signals,peers:r.players.filter(x=>x!==p&&x.vid&&now-x.voiceAt<8000).map(x=>({key:x.key,vid:x.vid,name:x.name}))};
}
const coup=require('./coup');
function api(q){
  for(const [c,r] of rooms)if(Date.now()-r.seen>36e5)rooms.delete(c);
  const token=String(q.token||'');if(token.length<8)fail('ข้อมูลไม่ครบ');
  let r;
  if(q.op==='create'){
    if(rooms.size>200)fail('ห้องเต็ม');
    let code;do code=String(1000+Math.random()*9000|0);while(rooms.has(code));
    rooms.set(code,r={code,host:0,game:['cheese','coup'].includes(q.game)?q.game:'wolf',minutes:5,phase:'lobby',players:[],roles:{},dead:[],notes:{},msg:'',seen:0,seq:0,kicked:new Set(),opt:{jester:true,cop:true,watch:true,madmouse:true,twin:true,detective:true,guard:true}});
  }else r=rooms.get(String(q.code))||fail('ไม่พบห้อง');
  r.seen=Date.now();
  let p=r.players.find(x=>x.token===token);
  if(!p){
    if(q.op!=='join'&&r.kicked.has(token))fail(KICKED);
    if(!['create','join'].includes(q.op)||r.phase!=='lobby'||r.players.length>=14)fail('เข้าห้องนี้ไม่ได้');
    r.kicked.delete(token);
    // แจกหนูตัวแรกที่ยังว่าง (มี 8 ตัว ห้องที่คนเกินจะซ้ำได้)
    const face=[0,1,2,3,4,5,6,7].find(f=>!r.players.some(x=>x.face===f))??r.players.length%8;
    r.players.push(p={id:r.players.length,key:++r.seq,token,av:[...Array(14).keys()].find(a=>!r.players.some(x=>x.av===a))??0,name:freeName(r,clean(q.name)||'ผู้เล่น'),face,pick:null});
  }
  if(q.op==='talk')return talk(r,p,q);
  if(r.game==='coup'&&q.op==='leave'&&r.phase==='lobby'){r.players.splice(p.id,1);r.players.forEach((x,i)=>x.id=i);if(!r.players.length)rooms.delete(r.code);return {}}
  if(r.game==='cheese'||p.result){
    if((q.op==='lobby'||q.op==='leave')&&r.phase==='end')toLobby(r);
    if(q.op==='leave'&&r.phase==='lobby'){
      // คนถัดไปในรายชื่อขึ้นเป็นเจ้าของห้องแทนถ้าเจ้าของออก
      r.players.splice(p.id,1);r.players.forEach((x,i)=>x.id=i);
      if(!r.players.length)rooms.delete(r.code);
      return {};
    }
    if(q.op==='lobby')p.result=null;
    if(p.result)return {...p.result,now:Date.now()};
  }
  const host=r.host===p.id;
  if(q.op==='game'&&host&&r.phase==='lobby')r.game=['cheese','coup'].includes(q.game)?q.game:'wolf';
  if(r.game==='coup')return coup.handle(r,p,q);
  if(q.op==='time'&&host&&r.phase==='lobby'&&[1,2,3,4,5].includes(q.minutes))r.minutes=q.minutes;
  if(q.op==='rename'&&['lobby','end'].includes(r.phase)){
    const n=clean(q.name);
    if(n&&taken(r,n,p))fail('ชื่อนี้มีคนใช้แล้ว ลองชื่ออื่น');
    p.name=n||p.name;
  }
  // รูปโปรไฟล์แวร์วูฟ 14 แบบ เลือกซ้ำกับคนอื่นไม่ได้ และไม่เกี่ยวกับบท
  if(q.op==='av'&&['lobby','end'].includes(r.phase)&&Number.isInteger(q.av)&&q.av>=0&&q.av<14&&!r.players.some(x=>x!==p&&x.av===q.av))p.av=q.av;
  if(q.op==='face'&&r.phase==='lobby'&&[0,1,2,3,4,5,6,7].includes(q.face)&&!r.players.some(x=>x!==p&&x.face===q.face))p.face=q.face;
  if(q.op==='kick'&&host&&r.phase==='lobby'){
    const i=r.players.findIndex(x=>x.key===q.key&&x!==p);
    // เรียง id ใหม่ เพราะเกมใช้ id เป็นลำดับในรายชื่อ
    if(i>=0){r.kicked.add(r.players[i].token);r.players.splice(i,1);r.players.forEach((x,n)=>x.id=n)}
  }
  if(r.game==='coup'&&q.op!=='game')return coup.handle(r,p,q);
  if(q.op==='role'&&host&&r.phase==='lobby'&&Object.hasOwn(r.opt,q.role))r.opt[q.role]=!!q.on;
  if(q.op==='start'&&host&&r.phase==='lobby'){start(r);r.players.forEach(x=>x.result=null)}
  if(q.op==='lobby'&&host&&r.phase==='end'){r.phase='lobby';r.roles={};r.dead=[];r.msg='';r.log=[];r.end=0;clear(r)}
  tick(r);
  if(q.op==='steal'&&r.game==='cheese'&&r.roles[p.id]&&canSteal(r,p))steal(r);
  if(q.op==='skill'&&r.game==='cheese'&&r.roles[p.id]&&q.phase===r.phase)useSkill(r,p,q.target);
  if(q.op==='pick'&&r.game==='cheese'&&r.roles[p.id]&&q.phase===r.phase){pickCheese(r,p,q.target);tick(r)}
  else if(q.op==='pick'&&alive(r).includes(p)&&q.phase===r.phase){
    const ph=r.phase,t=q.target;
    const ok=t===null||(ph==='day'?t===1:ph==='confirm'?p.id!==r.accused&&(t===0||t===1):(ph==='vote'||ph==='night'&&acts(r,p))&&(alive(r).some(x=>x.id===t)||t===-1&&(ph==='vote'||r.roles[p.id]==='cop')));
    if(ok&&!(ph==='night'&&r.roles[p.id]==='seer'&&(p.pick!=null||t===p.id))){
      p.pick=t;
      if(ph==='night'&&r.roles[p.id]==='seer'&&t!=null)r.check[p.id]={k:Date.now(),name:name(r,t),good:!['wolf','jester'].includes(r.roles[t])};
      if(ph==='night'&&r.roles[p.id]==='seer'&&t!=null)r.notes[p.id]=name(r,t)+(['wolf','jester'].includes(r.roles[t])?' บทไม่ดี':' บทดี');
      tick(r);
    }
  }
  return view(r,p);
}
http.createServer((req,res)=>{
  if(req.method==='POST'&&req.url==='/api'){
    let b='';req.setEncoding('utf8');req.on('data',d=>{b+=d;if(b.length>1e5)req.destroy()});
    req.on('end',()=>{let s=200,o;try{o=api(JSON.parse(b))}catch(e){s=400;o={error:e.message}}res.writeHead(s,{'content-type':'application/json'});res.end(JSON.stringify(o))});
    return;
  }
  // ไอคอนแอปและข้อมูลสำหรับ "เพิ่มลงหน้าจอโฮม"
  if(['/favicon.png','/apple-touch-icon.png','/icon-512.png'].includes(req.url)){
    let file;try{file=fs.readFileSync(path.join(__dirname,req.url.slice(1)))}catch(e){res.writeHead(404);return res.end()}
    res.writeHead(200,{'content-type':'image/png','cache-control':'max-age=86400'});return res.end(file);
  }
  if(req.url==='/manifest.json'){
    res.writeHead(200,{'content-type':'application/manifest+json'});
    return res.end(JSON.stringify({name:'วงจับโกหก',short_name:'วงจับโกหก',start_url:'/',display:'standalone',background_color:'#111b30',theme_color:'#111b30',icons:[{src:'/icon-512.png',sizes:'512x512',type:'image/png'}]}));
  }
  if(['/day.mp4','/night.mp4','/wolfwin.mp4','/villwin.mp4','/jesterwin.mp4'].includes(req.url)){
    let file;try{file=fs.readFileSync(path.join(__dirname,req.url.slice(1)))}catch(e){res.writeHead(404);return res.end()}
    const m=/bytes=(\d+)-(\d*)/.exec(req.headers.range||''),from=m?+m[1]:0,to=m&&m[2]?Math.min(+m[2],file.length-1):file.length-1;
    if(from>to){res.writeHead(416);return res.end()}
    res.writeHead(m?206:200,{'content-type':'video/mp4','accept-ranges':'bytes','content-length':to-from+1,...(m&&{'content-range':`bytes ${from}-${to}/${file.length}`})});
    return res.end(file.subarray(from,to+1));
  }
  const art=/^\/coup-art\/([a-z-]+)\.webp$/.exec(req.url);
  if(art){let file;try{file=fs.readFileSync(path.join(__dirname,'coup-art',art[1]+'.webp'))}catch(e){res.writeHead(404);return res.end()}
    res.writeHead(200,{'content-type':'image/webp','cache-control':'max-age=86400'});return res.end(file)}
  if(req.url==='/coup-ui.js'){res.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});return res.end(fs.readFileSync(path.join(__dirname,'coup-ui.js')))}
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(fs.readFileSync(path.join(__dirname,'index.html')));
}).listen(process.env.PORT||3000);
