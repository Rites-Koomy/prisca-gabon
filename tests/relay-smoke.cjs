// Test des micros relais (Deepgram simulé) : node tests/relay-smoke.cjs   (serveur local lancé avec npm run dev)
// Un téléphone simulé scanne le QR, lance l'enregistrement ; on vérifie que sa phrase unique est ajoutée et que ses doublons sont écartés.
const {chromium}=require('playwright');
const BASE=process.env.BASE||'http://127.0.0.1:8787';
const OUT=process.env.OUT||require('os').tmpdir();
const CODE=process.env.CODE||'1234';
const res=(t,spk,c)=>JSON.stringify({type:'Results',is_final:true,channel_index:[0,1],channel:{alternatives:[{transcript:t,confidence:c,words:t.split(' ').map(w=>({word:w.toLowerCase(),punctuated_word:w,speaker:spk,confidence:c}))}]}});
function fakeDeepgram(page,script){return page.routeWebSocket(/api\.deepgram\.com/,ws=>{let started=false;
  ws.onMessage(m=>{if(started||typeof m==='string')return;started=true;for(const [ms,t,spk,c] of script)setTimeout(()=>{try{ws.send(res(t,spk,c))}catch(e){}},ms)})})}
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
const errs=[];const watch=p=>{p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))errs.push('console: '+m.text())})};
const host=await b.newPage({viewport:{width:1920,height:1080}});watch(host);
await host.route('**/api/stt-token',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"token":"x"}'}));
await fakeDeepgram(host,[[1500,'Bonjour à tous, nous ouvrons la séance sur la loi de finances.',0,.95],[5000,"Le projet relève l'acompte sur l'impôt minimum forfaitaire.",1,.9]]);
await host.goto(BASE+'/');await host.waitForTimeout(800);
if(await host.isHidden('#drawer'))await host.click('#bSet');
await host.fill('#fCode',CODE);await host.fill('#fTitle','Réunion test');await host.uncheck('#fVoice');
await host.click('#bRelay');await host.waitForSelector('#relq:not([hidden])');
const url=await host.textContent('#relUrl');console.log('relay url',url);
const phone=await b.newPage({viewport:{width:390,height:844}});watch(phone);
await phone.route('**/api/relay/token',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"token":"x"}'}));
await fakeDeepgram(phone,[[1700,'Bonjour à tous nous ouvrons la séance sur la loi des finances',0,.8],[6000,"Au fond de la salle, la Chambre de commerce soutient l'étalement sur quatre trimestres.",0,.88],[8200,"le projet relève l'acompte sur l'impôt minimum",1,.7]]);
await phone.goto(url);await phone.waitForFunction(()=>document.getElementById('num').textContent!=='…',null,{timeout:8000});
await phone.screenshot({path:OUT+'/r-phone0.png'});
await phone.click('#go');await phone.waitForTimeout(1500);await phone.screenshot({path:OUT+'/r-phone1.png'});
await host.waitForTimeout(1500);await host.locator('#rlist').scrollIntoViewIfNeeded();await host.screenshot({path:OUT+'/r-host-settings.png'});
console.log('row before:',await host.textContent('#rlist'));
await host.click('#bClose');await host.click('#bEnter');await host.waitForTimeout(3000);await host.click('#bListen');
await host.waitForTimeout(13000);
await host.screenshot({path:OUT+'/r-host-listen.png'});await phone.screenshot({path:OUT+'/r-phone2.png'});
const tx=await host.textContent('#tx');console.log('TX:',tx);
await host.click('#bSet');await host.waitForTimeout(500);await host.screenshot({path:OUT+'/r-host-settings2.png'});
const row=await host.textContent('#rlist');console.log('row after:',row);
const ok=tx.includes('Chambre de commerce')&&(tx.match(/ouvrons la séance/g)||[]).length===1&&(tx.match(/acompte/g)||[]).length===1&&/2 doublons écartés/.test(row);
console.log(ok?'RELAY OK':'RELAY FAIL');console.log('errors',JSON.stringify(errs));await b.close();process.exit(ok?0:1)})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
