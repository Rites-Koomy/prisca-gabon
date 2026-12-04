// Test de bout en bout (simulation) : node tests/ui-smoke.cjs  (serveur local lancé avec npm run dev + mock)
const {chromium}=require('playwright');
const BASE=process.env.BASE||'http://127.0.0.1:8787';
const OUT=process.env.OUT||require('os').tmpdir();
const CODE=process.env.CODE||'1234';
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:1920,height:1080}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
await p.route('**/api/send',r=>{const d=JSON.parse(r.request().postData());const at=d.attachments||(d.attachment?[d.attachment]:[]);console.log('email',d.to,'|',d.text.split('\n')[0],'|',at.map(x=>x.filename).join(', '));at.forEach(x=>{if(/docx$/.test(x.filename))require('fs').writeFileSync(OUT+'/cr.docx',Buffer.from(x.content,'base64'))});return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"id":"x"}'})});
await p.goto(BASE+'/');await p.waitForTimeout(800);
await p.fill('#fCode',CODE);await p.fill('#fTitle','Assemblée du patronat, commission fiscalité');await p.fill('#fPlace','Libreville');await p.fill('#fSec','secretariat@exemple.ga');
await p.fill('#fPeople','Paul Ekomi <paul@exemple.ga>');
await p.click('#bReg');await p.waitForTimeout(800);
const sid=await p.inputValue('#fSession');
for(const [pr,no,em,en] of [['Ana','Obame','ana@ex.ga','Comilog'],['Serge','Ndong','serge@ex.ga','Cabinet Ogooué'],['Aïcha','Moussavou','aicha@ex.ga','Groupe Estuaire']]){await p.evaluate(async d=>{await fetch('/api/guests',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)})},{session:sid,civ:pr==='Serge'?'M.':'Mme',prenom:pr,nom:no,email:em,entreprise:en})}
await p.click('#bSet');await p.click('#bCheck');await p.waitForTimeout(2500);await p.screenshot({path:OUT+'/u0.png'});
await p.click('#bClose');await p.waitForTimeout(4500);await p.screenshot({path:OUT+'/u1.png'});
// inscription page
const m=await b.newPage({viewport:{width:390,height:844}});await m.goto(BASE+'/inscription?s='+sid);await m.waitForTimeout(600);await m.check('input[name=civ][value="M."]');await m.fill('#prenom','Jean');await m.fill('#nom','Mba');await m.fill('#entreprise','BGFI');await m.fill('#email','jean@ex.ga');await m.screenshot({path:OUT+'/m0.png'});await m.click('#b');await m.waitForTimeout(600);await m.screenshot({path:OUT+'/m1.png'});
await p.click('#bSet');await p.click('#bSim');await p.waitForTimeout(14000);await p.screenshot({path:OUT+'/u2.png'});
await p.waitForFunction(()=>document.getElementById('stateT').textContent.includes('Prête à rédiger'),null,{timeout:60000});
await p.keyboard.press('Enter');await p.waitForTimeout(900);await p.screenshot({path:OUT+'/u3.png'});
await p.waitForSelector('#cd:not([hidden])',{timeout:30000});await p.screenshot({path:OUT+'/u4.png'});
await p.waitForSelector('#vSend:not([hidden])',{timeout:20000});await p.waitForTimeout(700);await p.screenshot({path:OUT+'/u5.png'});
await p.waitForSelector('#vDone:not([hidden])',{timeout:30000});await p.waitForTimeout(800);await p.screenshot({path:OUT+'/u6.png'});
console.log('errors',JSON.stringify(errs));await b.close()})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
