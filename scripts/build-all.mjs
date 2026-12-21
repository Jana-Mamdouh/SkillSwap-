// Node 20+; pass --skip-install to reuse installed packages.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));const npm=process.platform==='win32'?'npm.cmd':'npm';
const names=['skills','categories','matching','exchange-requests','learning-goals','progress-tracking','bookings','availability','reviews','reputation','conversations','messages','auth'].map(n=>n+'-service').concat('api-gateway','frontend');
for(const dir of names){
 const commands=[...(process.argv.includes('--skip-install')?[]:[['ci','--include=dev']]),['run','build'],...(dir==='frontend'?[]:[['test','--','--runInBand']])];
 for(const args of commands){console.log('==',dir,'npm',...args);const r=spawnSync(npm,args,{cwd:path.join(root,dir),stdio:'inherit',shell:process.platform==='win32',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'}});if(r.status!==0)process.exit(r.status??1);}
}
