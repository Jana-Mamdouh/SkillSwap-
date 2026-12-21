// Run after an actual deployment. The URLs are discovered, never fabricated.
// FRONTEND_URL and GATEWAY_URL must be public HTTPS URLs. GITHUB_URL is the real repository.
import {writeFileSync} from 'node:fs';
const clean=name=>{const v=process.env[name];if(!v)throw Error('Set '+name);const u=new URL(v);if(u.protocol!=='https:'||u.hostname==='localhost'||u.hostname==='127.0.0.1')throw Error(name+' must be public HTTPS');return v.replace(/\/$/,'')};
const frontend=clean('FRONTEND_URL'),gateway=clean('GATEWAY_URL'),git=clean('GITHUB_URL');
const fetchReady=async(url)=>{try{const res=await fetch(url,{signal:AbortSignal.timeout(90000),cache:'no-store'});return res.ok}catch{return false}};
const health=await fetch(gateway+'/health',{signal:AbortSignal.timeout(90000)}).then(r=>r.json());
if(!Array.isArray(health.services)||health.services.length!==13)throw Error('Gateway must advertise all 13 backend services');
const rows=await Promise.all(health.services.map(async s=>{const u=new URL(s.target);if(u.protocol!=='https:')throw Error('Non-public service address for '+s.service);return [s.service,s.target,await fetchReady(s.target+'/health')]}));
rows.push(['API Gateway',gateway,await fetchReady(gateway+'/health')],['Next.js Frontend',frontend,await fetchReady(frontend+'/login')]);
const out=['# Verified deployment URLs','', 'Repository (provided by team): '+git,'','Checked: '+new Date().toISOString(),'','| Component | URL | HTTP readiness |','|---|---|---|',...rows.map(([n,u,ok])=>'| '+n+' | '+u+' | '+(ok?'PASS':'FAIL')+' |')].join('\n');
writeFileSync('DEPLOYMENT_LINKS.md',out+'\n');console.log(out);
if(rows.some(r=>!r[2]))process.exitCode=1;
