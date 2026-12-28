// วงจับโกหก: รัน `node server.js` แล้วเปิด http://localhost:3000 (ไม่ต้องลงแพ็กเกจ)
const http=require('http'),fs=require('fs'),path=require('path'),rooms=new Map();
const PLACES=['โรงพยาบาล','สนามบิน','ตลาดน้ำ','โรงเรียน','ชายหาด','วัด','โรงหนัง','สวนสัตว์'];
const fail=m=>{throw new Error(m)};
const shuffle=a=>a.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
const alive=r=>r.players.filter(p=>r.roles[p.id]&&!r.dead.includes(p.id));
const name=(r,i)=>r.players[i]?.name;
const clear=r=>r.players.forEach(p=>p.pick=null);
function start(r){
  const wolf=r.game==='wolf',n=r.players.length;
  if(n<(wolf?4:3))fail('คนยังไม่พอ');
  const list=wolf?['wolf','seer','doc','vil','jester','cop','watch']:['spy'];
  if(wolf&&n>7)list.splice(1,0,'wolf');
  r.roles={};shuffle(r.players.map(p=>p.id)).forEach((id,i)=>r.roles[id]=list[i]||(wolf?'vil':'civ'));
  Object.assign(r,{dead:[],shot:false,notes:{},msg:'',n:1,phase:wolf?'night':'day',place:PLACES[Math.random()*PLACES.length|0]});clear(r);
}
function top(list){
  const c={};list.forEach(p=>p.pick!=null&&(c[p.pick]=(c[p.pick]||0)+1));
  const s=Object.entries(c).sort((a,b)=>b[1]-a[1]);
  return s.length&&(s.length<2||s[0][1]>s[1][1])?+s[0][0]:null;
}
function resolve(r){
  const a=alive(r),night=r.phase==='night',by=x=>a.find(p=>r.roles[p.id]===x);
  let out=top(night?a.filter(p=>r.roles[p.id]==='wolf'):a);
  if(r.game==='spy'){
    const spy=+Object.keys(r.roles).find(i=>r.roles[i]==='spy');
    r.msg=(out===spy?'คนในชนะ! ':'สายลับชนะ! ')+'สายลับคือ '+name(r,spy);r.phase='end';return;
  }
  const saved=night?by('doc')?.pick:null;
  if(night&&out===saved)out=null;
  const killed=out!=null?[out]:[];
  if(night){
    const cop=by('cop'),w=by('watch');
    if(cop&&!r.shot&&cop.pick!=null){r.shot=true;if(cop.pick!==saved&&cop.pick!==out)killed.push(cop.pick)}
    if(w&&w.pick!=null)r.notes[w.id]='บ้าน '+name(r,w.pick)+' มีคนไปหา: '+(a.filter(p=>p!==w&&p.pick===w.pick).map(p=>p.name).join(', ')||'ไม่มี');
  }
  r.dead.push(...killed);
  r.msg=killed.length?killed.map(i=>name(r,i)).join(', ')+(night?' ตายเมื่อคืน':' ถูกโหวตออก'):'ไม่มีใครออก';
  if(!night&&out!=null&&r.roles[out]==='jester'){r.msg+=' · เป็นตัวตลก ชนะคนเดียว!';r.phase='end';return}
  const left=alive(r),w=left.filter(p=>r.roles[p.id]==='wolf').length;
  if(!w){r.msg+=' · ชาวบ้านชนะ!';r.phase='end'}
  else if(w>=left.length-w){r.msg+=' · หมาป่าชนะ!';r.phase='end'}
  else{if(!night)r.n++;r.phase=night?'day':'night'}
  clear(r);
}
function view(r,p){
  const role=r.roles[p.id],end=r.phase==='end';
  let info='';
  if(role==='wolf')info='ฝูง: '+r.players.filter(x=>r.roles[x.id]==='wolf').map(x=>x.name).join(', ');
  if(role==='civ')info='สถานที่: '+r.place;
  if(role==='watch')info=r.notes[p.id]||'';
  if(role==='seer'&&r.phase==='night'&&p.pick!=null)info=name(r,p.pick)+(r.roles[p.pick]==='wolf'?' เป็นหมาป่า!':' ไม่ใช่หมาป่า');
  return {code:r.code,phase:r.phase,game:r.game,n:r.n,msg:r.msg,me:p.id,host:r.host===p.id,role,info,pick:p.pick,shot:r.shot,
    players:r.players.map(x=>({id:x.id,name:x.name,dead:r.dead.includes(x.id),voted:r.phase==='day'&&x.pick!=null,role:end?r.roles[x.id]:undefined}))};
}
function api(q){
  for(const [c,r] of rooms)if(Date.now()-r.seen>36e5)rooms.delete(c);
  const token=String(q.token||'');if(token.length<8)fail('ข้อมูลไม่ครบ');
  let r;
  if(q.op==='create'){
    if(rooms.size>200)fail('ห้องเต็ม');
    let code;do code=String(1000+Math.random()*9000|0);while(rooms.has(code));
    rooms.set(code,r={code,host:0,game:'wolf',phase:'lobby',players:[],roles:{},dead:[],notes:{},msg:'',seen:0});
  }else r=rooms.get(String(q.code))||fail('ไม่พบห้อง');
  r.seen=Date.now();
  let p=r.players.find(x=>x.token===token);
  if(!p){
    if(!['create','join'].includes(q.op)||r.phase!=='lobby'||r.players.length>=12)fail('เข้าห้องนี้ไม่ได้');
    r.players.push(p={id:r.players.length,token,name:String(q.name||'').trim().slice(0,16)||'ผู้เล่น',pick:null});
  }
  const host=r.host===p.id;
  if(q.op==='game'&&host&&r.phase==='lobby')r.game=q.game==='spy'?'spy':'wolf';
  if(q.op==='start'&&host&&r.phase==='lobby')start(r);
  if(q.op==='next'&&host&&['night','day'].includes(r.phase))resolve(r);
  if(q.op==='lobby'&&host&&r.phase==='end'){r.phase='lobby';r.roles={};r.dead=[];r.msg='';clear(r)}
  if(q.op==='pick'&&alive(r).includes(p)&&['night','day'].includes(r.phase)){
    const t=q.target===null?null:alive(r).find(x=>x.id===q.target)?.id;
    if(!(r.phase==='night'&&r.roles[p.id]==='seer'&&p.pick!=null)&&t!==undefined)p.pick=t;
  }
  return view(r,p);
}
http.createServer((req,res)=>{
  if(req.method==='POST'&&req.url==='/api'){
    let b='';req.on('data',d=>{b+=d;if(b.length>2000)req.destroy()});
    req.on('end',()=>{let s=200,o;try{o=api(JSON.parse(b))}catch(e){s=400;o={error:e.message}}res.writeHead(s,{'content-type':'application/json'});res.end(JSON.stringify(o))});
    return;
  }
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(fs.readFileSync(path.join(__dirname,'index.html')));
}).listen(process.env.PORT||3000);
