// Run after npm ci/build in all services and frontend. Requires a running MongoDB.
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync,createWriteStream} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));
const names=['skills','categories','matching','exchange-requests','learning-goals','progress-tracking','bookings','availability','reviews','reputation','conversations','messages','auth'];
const base=process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const env={...process.env,MONGODB_URI:base,JWT_SECRET:process.env.JWT_SECRET||randomBytes(32).toString('hex'),WEBHOOK_SECRET:process.env.WEBHOOK_SECRET||randomBytes(32).toString('hex'),INTERNAL_API_KEY:process.env.INTERNAL_API_KEY||randomBytes(32).toString('hex'),DEV_BYPASS_AUTH:'false',FRONTEND_ORIGIN:'http://localhost:3000,http://127.0.0.1:3000'};
const children=[];
const logDir=path.join(root,'.local-logs');mkdirSync(logDir,{recursive:true});
function start(name,port,args){
 const child=spawn(process.execPath,args,{cwd:path.join(root,name),env:{...env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
 const log=createWriteStream(path.join(logDir,name+'.log'));child.stdout.pipe(log);child.stderr.pipe(log);children.push(child);
 child.on('exit',code=>{if(code&&code!==0)console.error(name,'exited:',code,'see .local-logs')});
}
names.forEach((name,i)=>start(name+'-service',3001+i,['dist/main.js']));
start('api-gateway',8080,['dist/main.js']);
if(!process.env.NO_FRONTEND) start('frontend',3000,['node_modules/next/dist/bin/next','start','-p','3000']);
console.log('SkillSwap starting: authenticated mode. Frontend http://localhost:3000 | Gateway http://localhost:8080/health. Logs in .local-logs/');
const stop=()=>{for(const p of children)p.kill('SIGTERM');};
process.on('SIGINT',stop);process.on('SIGTERM',stop);
