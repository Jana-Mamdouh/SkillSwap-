// End-to-end acceptance scenario. Use an isolated test deployment/database.
// No bypass auth or hand-signed test token: all identities are registered through /api/auth.
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const {io}=require('socket.io-client');
const base=(process.env.GATEWAY_URL||'http://localhost:8080').replace(/\/$/,'');
const password='Skills!'+randomBytes(10).toString('hex');
const run=Date.now().toString(36);
const results=[];let streamAbort;const sockets=[];
function check(name,condition){if(!condition){results.push({name,passed:false});throw Error(name)}results.push({name,passed:true});console.log('PASS',name)}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function api(method,p,token,body,status=200){
 const res=await fetch(base+'/api'+p,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(35000)});
 let json;try{json=await res.json()}catch{json={}}
 if(res.status!==status)throw Error(method+' '+p.split('?')[0]+' expected '+status+' got '+res.status+' '+JSON.stringify(json).slice(0,300));
 return json.data??json;
}
async function reg(name){const email=name.toLowerCase()+'.'+run+'@example.test';const session=await api('POST','/auth/register',null,{name,email,password},201);return {...session,email}}
const waitFor=async(fn,ms=5000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await sleep(100)}return false};
const at=(h)=>{const d=new Date(Date.now()+86400000*2);d.setUTCHours(h,0,0,0);return d.toISOString()};
try{
 const health=await fetch(base+'/health').then(r=>r.json());check('Gateway: all 13 backend services ready',health.services.length===13&&health.services.every(x=>x.up));
 const alice=await reg('Alice'),bob=await reg('Bob'),carol=await reg('Carol');
 check('Auth: registered accounts have distinct IDs',alice.user.id!==bob.user.id&&!!alice.token);
 const a=alice.token,b=bob.token,c=carol.token;
 const login=await api('POST','/auth/login',null,{email:alice.email,password});check('Auth: real login returns same account',login.user.id===alice.user.id&&!('passwordHash'in login.user));
 check('Auth: authenticated profile matches identity',(await api('GET','/auth/me',a)).id===alice.user.id);
 await api('POST','/auth/login',null,{email:alice.email,password:'wrong-password'},401);check('Auth: wrong password rejected',true);
 await api('POST','/auth/register',null,{name:'Alice',email:alice.email,password},409);check('Auth: duplicate email rejected',true);
 await api('GET','/skills/mine',null,undefined,401);check('Gateway: protected route rejects anonymous request',true);
 const category=await api('POST','/categories',a,{name:'Technology '+run,description:'Learning and design'},201);
 const addSkill=(token,title,type)=>api('POST','/skills',token,{title,description:'SkillSwap exchange demo',categoryId:category._id,level:'Intermediate',type},201);
 const since=new Date().toISOString();await sleep(20);
 const python=await addSkill(b,'Python '+run,'offered'),figma=await addSkill(a,'Figma '+run,'offered');
 await addSkill(a,python.title,'wanted');await addSkill(b,figma.title,'wanted');
 await sleep(5000);check('P1: short polling finds newly created skill',(await api('GET','/skills/recent?since='+encodeURIComponent(since))).some(s=>s._id===python._id));
 check('P1: search and category integration',(await api('GET','/categories/'+category._id+'/skills')).some(s=>s._id===python._id));
 const m=await api('GET','/matches/me',a);check('P2: matching returns reciprocal skill partner',m.matches.some(x=>x.partnerId===bob.user.id&&x.isMutual));
 const req=await api('POST','/requests',a,{requestedSkillId:python._id,offeredSkillId:figma._id,message:'Swap Figma for Python?'},201);
 const upd=api('GET','/requests/updates?since='+encodeURIComponent(new Date().toISOString())+'&timeout=20000',a);
 await sleep(600);await api('PATCH','/requests/'+req._id+'/accept',b);const changes=await upd;
 check('P2: long polling receives accepted status',changes.changed&&changes.requests.some(x=>x._id===req._id&&x.status==='accepted'));
 const conv=await api('POST','/conversations',a,{exchangeRequestId:req._id},201);
 check('P4: accepted exchange creates conversation',conv.participants.includes(bob.user.id));
 const open=async token=>{const s=io(base+'/chat',{transports:['websocket'],auth:{token},reconnection:false});sockets.push(s);await new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('socket timeout')),8000);s.on('connect',()=>{clearTimeout(t);ok()});s.on('connect_error',no)});return s};
 const sa=await open(a),sb=await open(b);
 const ack=(s,e,p)=>new Promise((ok,no)=>s.timeout(8000).emit(e,p,(err,r)=>err||!r?.ok?no(Error(err?.message||JSON.stringify(r))):ok(r)));
 await ack(sa,'conversation:join',{conversationId:conv._id});await ack(sb,'conversation:join',{conversationId:conv._id});
 const received=new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('message event timeout')),8000);sb.once('message:new',x=>{clearTimeout(t);ok(x)})});
 await ack(sa,'message:send',{conversationId:conv._id,content:'Ready for our Python session!'});const message=await received;
 check('P4: WebSocket delivers message immediately to partner',message.content==='Ready for our Python session!');
 const goal=await api('POST','/goals',a,{title:'Learn '+python.title,skillTitle:python.title,skillId:python._id,milestones:[{title:'Basics'},{title:'Project'}]},201);
 const slot=await api('POST','/slots',b,{startAt:at(9),endAt:at(10),skillTitle:python.title,note:'Python practice'},201);
 const booking=await api('POST','/bookings',a,{slotId:slot._id,exchangeRequestId:req._id,skillTitle:python.title},201);
 check('P3: booking webhook reserves provider slot',(await api('GET','/slots/'+slot._id+'/availability',b)).status==='reserved');
 await api('PATCH','/bookings/'+booking._id+'/cancel',a);
 check('P3: cancellation webhook releases slot',(await api('GET','/slots/'+slot._id+'/availability',b)).status==='available');
 const nextBooking=await api('POST','/bookings',a,{slotId:slot._id,exchangeRequestId:req._id,skillTitle:python.title},201);
 await api('POST','/reviews',a,{bookingId:nextBooking._id,rating:5,comment:'Too early'},400);check('P6: cannot review an unfinished session',true);
 await api('PATCH','/bookings/'+nextBooking._id+'/complete',a);
 streamAbort=new AbortController();const events=[];
 const response=await fetch(base+'/api/progress/stream?access_token='+encodeURIComponent(a),{signal:streamAbort.signal});
 check('P5: SSE opened through authenticated gateway',response.ok&&response.headers.get('content-type').includes('text/event-stream'));
 (async()=>{try{const reader=response.body.getReader(),dec=new TextDecoder();let buf='';for(;;){const {done,value}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;while((i=buf.indexOf('\n\n'))>=0){events.push(buf.slice(0,i));buf=buf.slice(i+2)}}}catch{}})();
 check('P5: SSE initial snapshot',await waitFor(()=>events.some(x=>x.includes('event: snapshot'))));
 await api('PATCH','/progress/goals/'+goal._id+'/percentage',a,{percentage:50});
 check('P5: progress change pushed without refresh',await waitFor(()=>events.some(x=>x.includes('event: progress')&&x.includes('"percentage":50'))));
 const sync=await api('POST','/progress/sessions/sync',a,{},201);
 check('P5: completed booking counted',(sync.recorded??0)>=1);
 const progress=await api('GET','/progress/goals/'+goal._id,a);check('P5: persisted completed session',progress.completedSessions===1);
 const review=await api('POST','/reviews',a,{bookingId:nextBooking._id,rating:5,comment:'Excellent Python session!'},201);
 check('P6: review attached to the other participant',review.userId===bob.user.id&&review.rating===5);
 await api('POST','/reviews',a,{bookingId:nextBooking._id,rating:5,comment:'Duplicate'},409);check('P6: duplicate review rejected',true);
 const reputation=await api('POST','/reputation/sync',b,{},201);check('P6: earned 10 session + 5 review points',reputation.points===15);
 const repeated=await api('POST','/reputation/sync',b,{},201);check('P6: repeated sync cannot double-award points',repeated.points===15);
 check('P1/P6: direct Skills → Reviews integration',(await api('GET','/skills/'+python._id+'/owner-rating')).averageRating===5);
 check('P6: leaderboard reflects points',(await api('GET','/reputation/leaderboard')).some(x=>x.userId===bob.user.id&&x.points===15));
 await api('GET','/bookings/'+nextBooking._id,c,undefined,403);check('Authorization: stranger cannot read private booking',true);
 if(process.env.DEMO_STATE_FILE)writeFileSync(process.env.DEMO_STATE_FILE,JSON.stringify({alice:{email:alice.email,password},bob:{email:bob.email,password,id:bob.user.id},skillId:python._id,skillTitle:python.title,goalId:goal._id,conversationId:conv._id,bookingId:nextBooking._id,categoryId:category._id},null,2),{mode:0o600});
 console.log('ALL ACCEPTANCE CHECKS PASSED',results.length);
}catch(e){console.error('FAIL',e.message);process.exitCode=1}
finally{streamAbort?.abort();sockets.forEach(s=>s.disconnect());if(process.env.TEST_RESULTS_FILE)writeFileSync(process.env.TEST_RESULTS_FILE,JSON.stringify({checks:results,passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,complete:!process.exitCode},null,2))}
