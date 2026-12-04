import http from 'node:http';
const text=`TITRE: Bureau exécutif du patronat
SYNTHESE: Le bureau a arrêté sa position sur la loi de finances, lancé un pilote d'apprentissage et décalé le forum.
DECISION: Note de position au ministère || Demander l'étalement de l'acompte IMF sur quatre trimestres
DECISION: Forum de l'investissement décalé || Nouvelle date : 23 avril
ARBITRAGE: Apprentissage || Centre commun (120 M FCFA) ou prime directe de 50 000 FCFA || Centre commun, pilote de 40 apprentis à Owendo || Effet visible avant le forum
ACTION: Arsène Mba || Rédiger la note de position || 18 décembre 2026 || Haute
ACTION: Christelle Nzé || Fournir les chiffres bancaires || 18 décembre 2026 || Haute
ACTION: Paul Ekomi || Présenter un budget détaillé du pilote || Prochain bureau || Moyenne
SUSPENS: Cotisation 2027
PROCHAINE: Jeudi 14 janvier 2027, 9 h || Cotisation 2027 ; Budget du pilote apprentissage
`;
http.createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',async()=>{console.error('MOCK got',req.url,req.headers['x-api-key'],JSON.parse(b).model);
res.writeHead(200,{'content-type':'text/event-stream'});res.write('event: message_start\ndata: {"type":"message_start"}\n\n');
for(const ch of text.match(/[\s\S]{1,25}/g)){res.write('event: content_block_delta\ndata: '+JSON.stringify({type:'content_block_delta',index:0,delta:{type:'text_delta',text:ch}})+'\n\n');await new Promise(r=>setTimeout(r,15))}
res.write('event: message_stop\ndata: {"type":"message_stop"}\n\n');res.end()})}).listen(8799);
