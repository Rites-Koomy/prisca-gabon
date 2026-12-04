// Test de la mise en forme du PDF (en-tête organisateur, pied de page Timmy) : node tests/brand-smoke.cjs <logo.png>
const {chromium}=require('playwright');
const BASE=process.env.BASE||'http://127.0.0.1:8787';
const OUT=process.env.OUT||require('os').tmpdir();
const CODE=process.env.CODE||'1234';
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE+'/');await p.waitForTimeout(600);if(await p.isHidden('#drawer'))await p.click('#bSet');
await p.fill('#fCode',CODE);await p.fill('#fDate','2026-12-04');await p.fill('#fPlace','Libreville');
await p.fill('#fPeople','Mme Nadège Ondo <nadege@exemple.ga>\nM. Arsène Mba <arsene@exemple.ga>');
await p.setInputFiles('#fLogo',process.argv[2]);await p.waitForTimeout(400);
await p.fill('#fOrgName','Organisation patronale (exemple)');await p.fill('#fOrgAddr','Immeuble exemple, BP 0000\nLibreville, Gabon');
await p.fill('#fOrgContact','Tél. +241 00 00 00 00 · contact@exemple.ga');await p.fill('#fTimMail','contact@exemple.com');await p.fill('#fTimTel','+241 00 00 00 01');
await p.waitForTimeout(1500);console.log('status:',await p.textContent('#brandSt'));
await p.locator('#bBrandPdf').scrollIntoViewIfNeeded();await p.screenshot({path:OUT+'/b-settings.png'});
const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#bBrandPdf')]);await dl.saveAs(OUT+'/b.pdf');
const srv=await p.evaluate(async c=>{const r=await fetch('/api/brand',{headers:{'x-demo-code':c}});const j=await r.json();return {name:j.brand&&j.brand.orgName,logo:j.brand&&j.brand.orgLogo.length}},CODE);
console.log('server brand',JSON.stringify(srv));
// second computer : fresh context must load brand from the server
const c2=await b.newContext();const p2=await c2.newPage();await p2.goto(BASE+'/');await p2.waitForTimeout(500);if(await p2.isHidden('#drawer'))await p2.click('#bSet');await p2.fill('#fCode',CODE);await p2.waitForTimeout(2500);
console.log('2nd computer org:',await p2.inputValue('#fOrgName'),'logo shown:',await p2.locator('#orgLogoPv img').count());
console.log('errors',JSON.stringify(errs));await b.close()})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
