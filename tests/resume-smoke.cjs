// Test de reprise après rechargement pendant une séance : node tests/resume-smoke.cjs
const {chromium}=require('playwright');const BASE=process.env.BASE||'http://127.0.0.1:8787';const CODE=process.env.CODE||'1234';
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE+'/');await p.evaluate(c=>{localStorage.setItem('pr_fCode',c);localStorage.setItem('pr_fTitle','Séance test');localStorage.setItem('pr_live','1');
  localStorage.setItem('pr_tx',JSON.stringify([{k:'0-0',t:'Nous ouvrons la séance.'},{k:'0-1',t:'Le budget est validé à l’unanimité.'}]))},CODE);
await p.reload();await p.waitForTimeout(1500);
const vis=await p.isVisible('#bResume')||(await p.click('#bSet'),await p.isVisible('#bResume'));
await p.click('#bResume');await p.waitForTimeout(600);const tx=await p.textContent('#tx');
const ok=vis&&tx.includes('budget est validé')&&await p.isVisible('#vListen');console.log(ok?'RESUME OK':'RESUME FAIL',tx);console.log('errors',JSON.stringify(errs));await b.close();process.exit(ok?0:1)})();
