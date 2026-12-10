{
/* ================= Daten & Konstanten ================= */
const V={kessenich:{n:'Kessenich',c:'#2ec4b6'},dottendorf:{n:'Dottendorf',c:'#5aa9e6'},friesdorf:{n:'Friesdorf',c:'#b8a1ff'}};
// Beispielorte: später durch die echten Möglichkeitsorte ersetzen (id-Format: Buchstabe + Zahl)
const PLACES=[
 {id:'k1',v:'kessenich',n:'Platz vor der Kirche',bg:'platz',x:196,y:66},
 {id:'k2',v:'kessenich',n:'Brache an der Bahnlinie',bg:'brache',x:240,y:104},
 {id:'k3',v:'kessenich',n:'Kreuzung am Kiosk',bg:'ecke',x:168,y:108},
 {id:'d1',v:'dottendorf',n:'Wiese hinterm Spielplatz',bg:'wiese',x:66,y:118},
 {id:'d2',v:'dottendorf',n:'Parkplatz am Laden',bg:'platz',x:112,y:160},
 {id:'d3',v:'dottendorf',n:'Straßenecke an der Schule',bg:'ecke',x:56,y:162},
 {id:'f1',v:'friesdorf',n:'Vorplatz am Freibad',bg:'platz',x:196,y:200},
 {id:'f2',v:'friesdorf',n:'Grünstreifen am Bach',bg:'wiese',x:244,y:236},
 {id:'f3',v:'friesdorf',n:'Leere Ecke am Markt',bg:'brache',x:180,y:252}];
const ST=[['baum','Baum'],['bank','Bank'],['schaukel','Schaukel'],['rutsche','Rutsche'],['brunnen','Trinkbrunnen'],['cafe','Café-Tisch'],['segel','Sonnensegel'],['beet','Hochbeet'],['rad','Fahrradbügel'],['lampe','Laterne'],['wasser','Wasserspiel'],['buehne','Bühne'],['leute','Nachbarn']];
const STN=Object.fromEntries(ST);
const NEEDS=['Schatten','Grün','Treffpunkt','Spielen','Sicherheit','Ruhe','Sitzplätze','Kultur'];
const WHO=['Kinder','Familien','Jugendliche','Ältere','Alle'];
const GOAL=25;
const STEPS=[['Veröffentlicht','Die Idee ist auf der Karte und für alle sichtbar.'],['Unterstützung sammeln',`Mit ${GOAL} Bewertungen wird sie zur beliebten Idee.`],['Beliebte Idee','Wir bündeln beliebte Ideen. Ziel ist, sie künftig gemeinsam mit der Stadt anzuschauen.']];
const stepOf=i=>Math.min(i.status||0,STEPS.length-1);
const NUDGES=['Was hat dich diese Woche im Viertel genervt?','Wo wartest du ungern auf den Bus?','Wo fehlt dir ein Platz zum Sitzen?','Wo stellst du dir einen neuen Spielplatz vor?','Welche Ecke ist dir zu grau?','Wo würdest du gern mal draußen feiern?'];
const STARTERS=['Der Bürgersteig nervt','Die Bushaltestelle ist öde','Hier fehlt ein Spielplatz','Zu wenig Grün','Ich hab einen Traum …'];
const REASONS=['Beleidigend','Persönliche Daten','Spam oder Werbung','Gehört nicht hierher'];

const CFG=window.BVI_CONFIG||{};
const LIVE=!!(CFG.supabaseUrl&&CFG.supabaseAnonKey);
const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const place=id=>PLACES.find(p=>p.id===id)||PLACES[0];
const uid=()=>(crypto.randomUUID?crypto.randomUUID():'x'+Date.now().toString(36)+Math.random().toString(36).slice(2));

/* Gerätespeicher: eigene Ideen, eigene Sterne, Gerätekennung, Demo-Daten */
const LS='bvi-app-v1';
let me={device:'',mine:[],rated:{},reported:[],photos:{},demo:null};
try{const r=localStorage.getItem(LS);if(r)me=Object.assign(me,JSON.parse(r))}catch(e){}
if(!me.device)me.device=uid();
const save=()=>{try{localStorage.setItem(LS,JSON.stringify(me))}catch(e){try{me.photos={};localStorage.setItem(LS,JSON.stringify(me))}catch(e2){}}};
save();

/* ================= Demo-Daten (nur ohne Supabase) ================= */
const s=(t,x,y,k=1,f=false)=>({t,x,y,k,f});
const day=864e5,now=Date.now();
const DEMO={ideas:[
 {id:'e1',place_id:'k1',title:'Schattiger Treffpunkt mit Trinkbrunnen',needs:['Schatten','Treffpunkt'],who:['Familien','Ältere'],body:'Im Sommer ist der Platz eine Hitzeinsel. Mit Bäumen und Wasser würden hier mehr Leute bleiben.',status:2,answer:null,stars:4.6,ratings:31,comments:2,created_at:now-24*day,items:[s('baum',48,176),s('segel',196,176),s('bank',150,226),s('brunnen',246,214),s('baum',318,182,1,true),s('leute',110,250)]},
 {id:'e2',place_id:'d3',title:'Fahrradbügel statt Falschparker',needs:['Sicherheit'],who:['Kinder','Jugendliche'],body:'',status:2,answer:null,stars:4.2,ratings:42,comments:1,created_at:now-61*day,items:[s('rad',90,224),s('rad',170,226),s('rad',250,228),s('baum',326,190)]},
 {id:'e3',place_id:'f1',title:'Kleine Bühne für Sommerabende',needs:['Kultur','Treffpunkt'],who:['Alle'],body:'',status:1,answer:null,stars:4.8,ratings:24,comments:0,created_at:now-9*day,items:[s('buehne',180,184),s('lampe',70,200),s('lampe',292,200,1,true),s('cafe',110,246),s('leute',240,252)]},
 {id:'e4',place_id:'d1',title:'Kletter- und Matschecke',needs:['Spielen','Grün'],who:['Kinder'],body:'',status:1,answer:null,stars:4.1,ratings:18,comments:0,created_at:now-5*day,items:[s('schaukel',90,190),s('rutsche',230,196),s('beet',300,240),s('leute',160,250)]},
 {id:'e5',place_id:'k2',title:'Gemeinschaftsgarten auf der Brache',needs:['Grün','Treffpunkt'],who:['Alle'],body:'',status:0,answer:null,stars:3.9,ratings:12,comments:0,created_at:now-2*day,items:[s('beet',90,214),s('beet',190,222),s('beet',282,210),s('bank',150,252),s('baum',40,180)]},
 {id:'e6',place_id:'f2',title:'Wasserspiel für heiße Tage',needs:['Spielen','Schatten'],who:['Kinder','Familien'],body:'',status:0,answer:null,stars:4.4,ratings:9,comments:0,created_at:now-1*day,items:[s('wasser',180,230),s('baum',70,186),s('bank',290,240,1,true),s('leute',110,256)]}],
 comments:{e1:[{id:'c1',name:'Nachbarin',body:'Ja bitte! Mittags ist es dort kaum auszuhalten.',created_at:now-20*day},{id:'c2',name:null,body:'Ein Trinkbrunnen wäre auch für die Kita-Gruppen super.',created_at:now-12*day}],e2:[{id:'c3',name:'Papa von zwei',body:'Endlich sieht man an der Ecke wieder die Kinder.',created_at:now-40*day}]}};
if(!me.demo)me.demo={ideas:[],comments:{}};

/* ================= API ================= */
const K=CFG.supabaseAnonKey,U=(CFG.supabaseUrl||'').replace(/\/$/,'');
// Neue Supabase-Schlüssel (sb_publishable_…) gehören nur in den apikey-Header, alte anon-Keys (eyJ…) zusätzlich als Bearer.
const H=()=>({apikey:K,...(String(K).startsWith('eyJ')?{Authorization:`Bearer ${K}`}:{}),'Content-Type':'application/json'});
async function rest(path,opt={}){
  const r=await fetch(`${U}/rest/v1/${path}`,{...opt,headers:{...H(),...(opt.headers||{})}});
  if(!r.ok)throw new Error(`Fehler ${r.status}`);
  const t=await r.text();return t?JSON.parse(t):null}
const api={
  async ideas(){
    if(LIVE)return (await rest('ideas_public?select=*&order=created_at.desc&limit=300')).map(i=>({...i,created_at:Date.parse(i.created_at),stars:+i.stars}));
    const own=me.demo.ideas;return [...own,...DEMO.ideas].map(i=>({...i,...demoStats(i)}))},
  async add(idea){
    if(LIVE)return rest('ideas',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id:idea.id,place_id:idea.place_id,title:idea.title,needs:idea.needs,who:idea.who,body:idea.body||null,items:idea.items,device:me.device})});
    me.demo.ideas.unshift({...idea,status:0,answer:null,stars:0,ratings:0,comments:0,created_at:Date.now()});save()},
  async comments(id){
    if(LIVE)return (await rest(`comments_public?idea_id=eq.${encodeURIComponent(id)}&order=created_at.asc`)).map(c=>({...c,created_at:Date.parse(c.created_at)}));
    return [...(DEMO.comments[id]||[]),...(me.demo.comments[id]||[])].filter(c=>!me.reported.includes('comment:'+c.id))},
  async comment(id,name,body){
    if(LIVE)return rest('comments',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({idea_id:id,name:name||null,body,device:me.device})});
    (me.demo.comments[id]=me.demo.comments[id]||[]).push({id:uid(),name:name||null,body,created_at:Date.now()});save()},
  async rate(id,stars){if(LIVE)return rest('rpc/rate_idea',{method:'POST',body:JSON.stringify({p_idea:id,p_device:me.device,p_stars:stars})})},
  async report(kind,id,reason){if(LIVE)return rest('rpc/report_item',{method:'POST',body:JSON.stringify({p_kind:kind,p_target:id,p_device:me.device,p_reason:reason})})},
  async chat(messages){
    if(!LIVE)return demoChat(messages);
    const r=await fetch(`${U}/functions/v1/begleiter`,{method:'POST',headers:H(),body:JSON.stringify({messages})});
    const j=await r.json().catch(()=>null);if(!j||!j.reply)throw new Error('Begleiter nicht erreichbar');return j}};
function demoStats(i){
  const base={ratings:i.ratings||0,stars:i.stars||0,comments:(DEMO.comments[i.id]||[]).length+(me.demo.comments[i.id]||[]).length};
  const mine=me.rated[i.id];if(mine){const tot=base.stars*base.ratings+mine;base.ratings+=1;base.stars=tot/base.ratings}
  return base}

/* Demo-Begleiter: einfache Gesprächsführung ohne KI, damit der Ablauf testbar ist */
function demoChat(msgs){
  const users=msgs.filter(m=>m.role==='user');const all=users.map(m=>m.content.toLowerCase()).join(' ');
  const n=users.length;const last=users[n-1].content.toLowerCase();
  const pick=(...o)=>o[n%o.length];
  if(/kaputt|schlagloch|defekt|müll|dreck/.test(last)&&n<3)return {reply:'Uff, das nervt. Kaputtes und Müll meldest du am schnellsten im Mängelmelder der Stadt (anliegen.bonn.de). Aber sag mal: Wenn die Ecke picobello wäre, was würdest du dort gern machen?',chips:['Einfach sitzen','Mit Kindern spielen','Leute treffen'],idea:null};
  if(n===1)return {reply:pick('Erzähl mal genauer: Wo ist das, und wann merkst du es am meisten?','Oh, das kenn ich. An welcher Ecke ist das, und was stört dich am meisten?'),chips:['Morgens auf dem Schulweg','Im Sommer','Am Wochenende'],idea:null};
  if(n===2)return {reply:'Stell dir vor, es ist Sommer 2030 und genau diese Ecke ist dein Lieblingsort. Was siehst, hörst oder riechst du dort?',chips:['Bäume und Schatten','Kinder lachen','Kaffeeduft','Wasser plätschert'],idea:null};
  const tags=[];const add=(re,...t)=>{if(re.test(all))tags.push(...t)};
  add(/baum|grün|schatten|pflanz/,'baum','baum');add(/sitz|bank|ausruh|warten|bus/,'bank');add(/kind|spiel|rutsch|schaukel/,'schaukel','rutsche');
  add(/wasser|brunnen|trink|plätscher/,'wasser','brunnen');add(/kaffee|café|cafe|treff/,'cafe','leute');add(/rad|fahrrad/,'rad');add(/licht|dunkel|lampe|abend/,'lampe');add(/garten|beet|gemüse|blume/,'beet');add(/musik|bühne|feier|fest/,'buehne');add(/sonne|hitze|heiß/,'segel');
  const stickers=[...new Set(tags)].slice(0,6);while(stickers.length<3)stickers.push(['baum','bank','leute'][stickers.length]);
  const needs=[];if(/schatten|hitze|sonne|heiß/.test(all))needs.push('Schatten');if(/grün|baum|pflanz|garten/.test(all))needs.push('Grün');if(/kind|spiel/.test(all))needs.push('Spielen');if(/sitz|bank|warten/.test(all))needs.push('Sitzplätze');if(!needs.length)needs.push('Treffpunkt');
  return {reply:'Ich sehe es schon vor mir! Ich habe dir einen ersten Entwurf gebaut. Such dir einen Ort aus und bau weiter.',chips:['Nochmal anders','Noch mehr Grün'],idea:{title:/bus|warten/.test(all)?'Haltestelle zum Wohlfühlen':/kind|spiel/.test(all)?'Spielecke mit Schatten':'Meine Lieblingsecke 2030',needs:needs.slice(0,3),stickers}}}

/* ================= Szenen zeichnen ================= */
const HZ=130;
const depth=y=>0.55+(y-HZ)/140*0.75;
function backdrop(bg,seed,photo){
  if(photo)return `<image href="${esc(photo)}" x="0" y="0" width="360" height="270" preserveAspectRatio="xMidYMid slice"/>`;
  let r=seed*7919%2147483647||7;const rnd=()=>(r=r*16807%2147483647)/2147483647;
  const pal=['#cfdcdb','#b7cbc9','#e3e8e6','#a9c0c3','#d8d2c6','#c2d4d6','#9db5b8','#e8ece9'];
  let o=`<rect width="360" height="${HZ}" fill="url(#sky)"/><circle cx="318" cy="32" r="16" fill="#f3ffb8"/>`;
  let x=-6;
  while(x<366){const w=38+rnd()*30,bh=48+rnd()*56,c=pal[Math.floor(rnd()*pal.length)];
    o+=`<rect x="${x}" y="${HZ-bh}" width="${w}" height="${bh}" fill="${c}"/><rect x="${x}" y="${HZ-bh}" width="${w}" height="6" fill="#000" opacity=".12"/>`;
    for(let yy=HZ-bh+14;yy<HZ-14;yy+=17)for(let xx=x+7;xx<x+w-9;xx+=13)o+=`<rect x="${xx}" y="${yy}" width="7" height="9" rx="1" fill="#fff" opacity=".75"/>`;
    x+=w+2}
  if(bg==='platz')o+=`<rect y="${HZ}" width="360" height="140" fill="url(#pf)"/>`;
  else if(bg==='wiese'){o+=`<rect y="${HZ}" width="360" height="140" fill="#a7cf94"/>`;for(let k=0;k<26;k++){const tx=rnd()*360,ty=HZ+8+rnd()*130;o+=`<path d="M${tx} ${ty}l2 -6l2 6l2 -5l1 5" stroke="#7fae6c" stroke-width="1.6" fill="none"/>`}}
  else if(bg==='brache'){o+=`<rect y="${HZ}" width="360" height="140" fill="#cfc0a6"/>`;for(let k=0;k<9;k++)o+=`<ellipse cx="${rnd()*360}" cy="${HZ+15+rnd()*120}" rx="${20+rnd()*30}" ry="${4+rnd()*6}" fill="#bfae92"/>`;for(let k=0;k<12;k++){const tx=rnd()*360,ty=HZ+10+rnd()*120;o+=`<path d="M${tx} ${ty}l3 -8l2 8l3 -6" stroke="#7aa34a" stroke-width="1.8" fill="none"/>`}o+=`<path d="M0 ${HZ+6}H360" stroke="#8d8d8d" stroke-width="1.5"/>`;for(let fx=4;fx<360;fx+=14)o+=`<path d="M${fx} ${HZ+12}V${HZ-6}" stroke="#8d8d8d" stroke-width="1.5"/>`}
  else{o+=`<rect y="${HZ}" width="360" height="74" fill="url(#pf)"/><rect y="${HZ+74}" width="360" height="5" fill="#b0a898"/><rect y="${HZ+79}" width="360" height="61" fill="#5c5f66"/>`;for(let dx=10;dx<360;dx+=44)o+=`<rect x="${dx}" y="${HZ+107}" width="24" height="4" fill="#fff" opacity=".85"/>`}
  return o}
const okItem=t=>t&&STN[t.t]&&isFinite(t.x)&&isFinite(t.y);
function sceneSVG(idea,o={}){
  const items=(idea.items||[]).filter(okItem);
  const it=items.map((t,i)=>({...t,i})).sort((a,b)=>a.y-b.y);
  const stk=it.map(t=>{const d=depth(t.y)*(+t.k||1);return `<g data-i="${t.i}" transform="translate(${(+t.x).toFixed(1)} ${(+t.y).toFixed(1)}) scale(${(t.f?-d:d).toFixed(3)} ${d.toFixed(3)})" style="cursor:grab">${o.sel===t.i?'<ellipse rx="40" ry="9" fill="none" stroke="#0b3c46" stroke-width="2.5" stroke-dasharray="5 4"/>':''}<use href="#s-${t.t}"/></g>`}).join('');
  const p=place(idea.place_id);
  let out=backdrop(idea.bg||p.bg,p.id.charCodeAt(1)*31+p.id.charCodeAt(0),o.photo);
  if(o.cmp!=null)out+=`<defs><clipPath id="cl-${o.key}"><rect width="${o.cmp}" height="270"/></clipPath></defs><g clip-path="url(#cl-${o.key})">${stk}</g><path d="M${o.cmp} 0V270" stroke="#fff" stroke-width="3"/><circle cx="${o.cmp}" cy="135" r="13" fill="#fff"/><path d="M${o.cmp-5} 130l-4 5 4 5M${o.cmp+5} 130l4 5-4 5" stroke="#0b3c46" stroke-width="2" fill="none"/>`;
  else out+=stk;
  return out}
const mini=(idea,key,photo)=>`<svg viewBox="0 0 360 270" role="img" aria-label="${esc(idea.title||'Idee')}">${sceneSVG(idea,{key,photo})}</svg>`;
const spread=list=>list.map((t,i,a)=>s(t,a.length<2?180:40+i*(280/(a.length-1)),i%2?236:192,1,i%3===2));
const starRow=i=>`<span class="stars"><svg viewBox="0 0 24 24"><use href="#star"/></svg>${i.ratings?i.stars.toFixed(1).replace('.',','):'neu'}<span style="font-weight:600;color:var(--mute)">${i.ratings?` (${i.ratings})`:''}</span></span>`;
const ago=t=>{const d=Math.floor((Date.now()-t)/day);return d<=0?'heute':d===1?'gestern':`vor ${d} Tagen`};

/* ================= Navigation ================= */
const TT={karte:'Bau dir dein Viertel',bau:'Gestalten',why:'Deine Idee',ok:'Geschafft',ideen:'Ideen aus dem Viertel',idee:'Idee',begleiter:'Viertel-Begleiter',meine:'Meine Ideen'};
const SUB=['bau','why','idee'];
let cur='',prev='karte',vf='alle',sortBy='beliebt',draft=null,sel=-1,undo=[],cmp=null,sheetPlace=null,pending=null,IDEAS=[],openId=null;
function show(n,opt={}){
  if(cur&&cur!==n&&!SUB.includes(cur))prev=cur;
  cur=n;document.querySelectorAll('.scr').forEach(e=>e.classList.toggle('on',e.id==='s-'+n));
  $('ttl').textContent=TT[n];const sub=SUB.includes(n);$('back').hidden=!sub;$('logo').style.display=sub?'none':'';
  document.querySelectorAll('#tabs [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===n));
  closeSheets();if(!opt.keepScroll)$('main').scrollTop=0;
  if(n==='karte')drawMap();if(n==='ideen')drawFeed();if(n==='meine')drawMine();if(n==='bau')drawStage();if(n==='begleiter')startChat();
  const h=n==='idee'?'idee-'+openId:n;
  if(['karte','ideen','begleiter','meine','idee'].includes(n)&&location.hash!=='#'+h)history.replaceState(null,'','#'+h)}
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;
  if(g==='neu'){pending=null;show('karte');toast('Wähle einen Ort für deine Idee')}else show(g)});
$('back').addEventListener('click',()=>show(cur==='why'?'bau':cur==='bau'?'karte':prev));
function closeSheets(){['sheet','info','rep'].forEach(i=>$(i).classList.remove('on'))}
$('sh-x').addEventListener('click',closeSheets);$('in-x').addEventListener('click',closeSheets);$('rep-x').addEventListener('click',closeSheets);
$('infobtn').addEventListener('click',()=>{closeSheets();$('info').classList.add('on')});
let tt;function toast(m){$('toast').textContent=m;$('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),2200)}
$('pill').textContent=LIVE?'Beta':'Demo';$('pill').hidden=false;
/* Netlify blendet im kostenlosen Tarif unten rechts ein Logo ein: Platz darunter freihalten, damit die Navigation bedienbar bleibt */
if(document.querySelector('script[data-nf-variant="public"]'))document.body.classList.add('nfbadge');

async function loadIdeas(){try{IDEAS=await api.ideas()}catch(e){toast('Ideen konnten nicht geladen werden');IDEAS=IDEAS||[]}return IDEAS}

/* ================= Karte ================= */
const AREAS={kessenich:'M150 38Q220 18 268 58Q284 108 244 136Q184 152 150 116Q128 76 150 38Z',dottendorf:'M24 96Q88 70 140 108Q160 160 122 192Q60 204 32 168Q10 128 24 96Z',friesdorf:'M140 178Q204 152 274 172Q298 226 258 272Q190 292 150 258Q118 216 140 178Z'};
const LBL={kessenich:[206,96],dottendorf:[82,146],friesdorf:[214,226]};
let nudgeI=0;
function drawMap(){
  $('nudge-q').textContent=NUDGES[nudgeI%NUDGES.length];
  $('map-note').textContent=pending?'Wähle den Ort für deinen Entwurf vom Begleiter.':'Karte schematisch, Orte sind Beispiele. Tippe auf einen Ort.';
  $('vfilter').innerHTML=[['alle','Alle Viertel'],...Object.entries(V).map(([k,v])=>[k,v.n])].map(([k,n])=>`<button class="chip${vf===k?' on':''}" data-v="${k}">${k!=='alle'?`<i style="background:${V[k].c}"></i>`:''}${n}</button>`).join('');
  const cnt=id=>IDEAS.filter(i=>i.place_id===id).length;
  let o=`<rect width="360" height="300" fill="#eaf1f0"/><path d="M0 60Q120 52 300 20M0 210Q160 190 300 150M100 0Q120 150 90 300M180 0Q170 150 220 300" stroke="#ffffff" stroke-width="7" fill="none"/>`;
  o+=`<path d="M300 0C276 80 330 168 296 300H360V0Z" fill="#3a8fb7"/><path d="M312 40C300 90 334 160 312 250" stroke="#9fd1e6" stroke-width="2" fill="none" stroke-dasharray="6 8"/><text x="334" y="150" fill="#fff" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="600" transform="rotate(80 334 150)" text-anchor="middle">Rhein</text>`;
  o+=`<path d="M150 18V6M146 10l4-4 4 4" stroke="#6b8187" stroke-width="2" fill="none"/><text x="160" y="15" font-size="11" fill="#6b8187" font-family="system-ui, -apple-system, sans-serif" font-weight="700">Innenstadt</text>`;
  for(const k in V){const dim=vf!=='alle'&&vf!==k;o+=`<path d="${AREAS[k]}" fill="${V[k].c}" opacity="${dim?.25:.85}" stroke="#fff" stroke-width="3"/><text x="${LBL[k][0]}" y="${LBL[k][1]}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="16" fill="#1d1f24" opacity="${dim?.4:1}" style="paint-order:stroke;stroke:#fff;stroke-width:4px">${V[k].n}</text>`}
  [[110,40],[40,230],[280,280],[20,40],[128,284]].forEach(([x,y])=>o+=`<circle cx="${x}" cy="${y}" r="9" fill="#a7cf94"/><circle cx="${x+7}" cy="${y+3}" r="6" fill="#7fae6c"/>`);
  PLACES.forEach(p=>{if(vf!=='alle'&&vf!==p.v)return;const n=cnt(p.id);
    o+=`<g data-p="${p.id}" transform="translate(${p.x} ${p.y})" style="cursor:pointer" tabindex="0" role="button" aria-label="${esc(p.n)}, ${n} Ideen"><circle r="22" fill="transparent"/><ellipse cy="2" rx="7" ry="2.5" fill="#000" opacity=".2"/><path d="M0 0C-4 -8 -13 -13 -13 -22A13 13 0 1 1 13 -22C13 -13 4 -8 0 0Z" fill="${pending?'#c6f432':'#0b3c46'}" stroke="#fff" stroke-width="2"/><text y="-17" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="13" fill="${pending?'#0b3c46':'#c6f432'}">${n||'+'}</text></g>`});
  $('map').innerHTML=o}
$('vfilter').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b){vf=b.dataset.v;drawMap()}});
$('nudge').addEventListener('click',()=>{chatSeed=NUDGES[nudgeI%NUDGES.length];show('begleiter')});
function openPlace(id){const p=place(id);sheetPlace=id;const n=IDEAS.filter(i=>i.place_id===id).length;
  $('sh-t').textContent=p.n;$('sh-d').textContent=`${V[p.v].n} · ${n?n+(n===1?' Idee':' Ideen')+' von Nachbarn':'Noch keine Idee, sei die erste!'}`;
  $('sh-go').textContent=pending?'Entwurf hier bauen':'Hier gestalten';closeSheets();$('sheet').classList.add('on')}
$('map').addEventListener('click',e=>{const g=e.target.closest('[data-p]');if(g)openPlace(g.dataset.p)});
$('map').addEventListener('keydown',e=>{const g=e.target.closest('[data-p]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openPlace(g.dataset.p)}});
$('sh-go').addEventListener('click',()=>{
  draft={place_id:sheetPlace,items:pending?spread(pending.stickers):[],photo:null};
  need.clear();who.clear();$('w-title').value='';$('w-text').value='';
  if(pending){$('w-title').value=pending.title.slice(0,60);pending.needs.forEach(n=>need.add(n))}
  $('bau-hint').hidden=!pending;$('bau-hint').textContent=pending?'Dein Entwurf vom Begleiter. Verschieb die Sticker, nimm welche weg oder füg neue hinzu.':'';
  pending=null;sel=-1;undo=[];cmp=null;$('cmp').classList.remove('on');$('t-cmp').classList.remove('on');$('t-draw').hidden=true;
  show('bau');if(!draft.items.length)toast('Tippe unten auf einen Sticker')});

/* ================= Baukasten ================= */
$('tray').innerHTML=ST.map(([k,n])=>`<button data-t="${k}"><svg viewBox="-40 -76 80 84" aria-hidden="true"><use href="#s-${k}"/></svg>${n}</button>`).join('');
const stage=$('stage');
function drawStage(){if(!draft)return;stage.innerHTML=sceneSVG(draft,{sel,cmp,key:'ed',photo:draft.photo});
  $('seltools').classList.toggle('on',sel>=0);if(sel>=0)$('selname').textContent=STN[draft.items[sel].t];$('t-undo').disabled=!undo.length}
const snap=()=>{undo.push(JSON.stringify(draft.items));if(undo.length>40)undo.shift()};
$('tray').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b||draft.items.length>=30)return;snap();
  draft.items.push(s(b.dataset.t,60+Math.random()*240,170+Math.random()*80,1,Math.random()<.3));sel=draft.items.length-1;drawStage()});
$('t-undo').addEventListener('click',()=>{if(!undo.length)return;draft.items=JSON.parse(undo.pop());sel=-1;drawStage()});
$('t-dice').addEventListener('click',()=>{snap();const pool=ST.map(x=>x[0]).filter(k=>k!=='buehne');const n=4+Math.floor(Math.random()*3);
  draft.items=Array.from({length:n},(_,i)=>s(pool[Math.floor(Math.random()*pool.length)],30+i*(300/(n-1))+(Math.random()*20-10),160+Math.random()*100,1,Math.random()<.4));sel=-1;drawStage();toast('Wie wär’s damit?')});
$('t-cmp').addEventListener('click',()=>{cmp=cmp==null?180:null;$('cmpr').value=180;$('cmp').classList.toggle('on',cmp!=null);$('t-cmp').classList.toggle('on',cmp!=null);sel=-1;drawStage()});
$('cmpr').addEventListener('input',e=>{cmp=+e.target.value;drawStage()});
$('photo').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const url=URL.createObjectURL(f);const im=new Image();
  im.onload=()=>{const c=document.createElement('canvas');const sc=Math.min(1,720/im.width);c.width=Math.round(im.width*sc);c.height=Math.round(im.height*sc);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    try{draft.photo=c.toDataURL('image/jpeg',.72)}catch(err){draft.photo=url}$('t-draw').hidden=false;drawStage();toast('Dein Foto ist die Bühne')};
  im.onerror=()=>toast('Das Foto ließ sich nicht laden');im.src=url;e.target.value=''});
$('t-draw').addEventListener('click',()=>{draft.photo=null;$('t-draw').hidden=true;drawStage()});
let drag=null;
const pt=e=>{const p=stage.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(stage.getScreenCTM().inverse())};
stage.addEventListener('pointerdown',e=>{if(cmp!=null||!draft)return;const g=e.target.closest('[data-i]');const p=pt(e);
  if(!g){sel=-1;drawStage();return}
  const i=+g.dataset.i;sel=i;snap();drag={i,dx:draft.items[i].x-p.x,dy:draft.items[i].y-p.y,moved:false};
  try{stage.setPointerCapture(e.pointerId)}catch(err){}drawStage();e.preventDefault()});
stage.addEventListener('pointermove',e=>{if(!drag)return;const p=pt(e);const t=draft.items[drag.i];
  t.x=Math.max(10,Math.min(350,p.x+drag.dx));t.y=Math.max(HZ+8,Math.min(266,p.y+drag.dy));drag.moved=true;drawStage()});
const endDrag=()=>{if(drag&&!drag.moved)undo.pop();drag=null;$('t-undo').disabled=!undo.length};
stage.addEventListener('pointerup',endDrag);stage.addEventListener('pointercancel',endDrag);
const edit=fn=>{if(sel<0)return;snap();fn(draft.items[sel]);drawStage()};
$('k-plus').addEventListener('click',()=>edit(t=>t.k=Math.min(2.2,t.k*1.2)));
$('k-minus').addEventListener('click',()=>edit(t=>t.k=Math.max(.45,t.k/1.2)));
$('k-flip').addEventListener('click',()=>edit(t=>t.f=!t.f));
$('k-del').addEventListener('click',()=>{if(sel<0)return;snap();draft.items.splice(sel,1);sel=-1;drawStage()});
document.addEventListener('keydown',e=>{if(cur!=='bau'||sel<0||/INPUT|TEXTAREA/.test(document.activeElement.tagName))return;const t=draft.items[sel];
  const m={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[e.key];
  if(m){e.preventDefault();t.x=Math.max(10,Math.min(350,t.x+m[0]));t.y=Math.max(HZ+8,Math.min(266,t.y+m[1]));drawStage()}
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('k-del').click()}});
$('to-why').addEventListener('click',()=>{if(!draft.items.length){toast('Setz mindestens einen Sticker');return}
  cmp=null;$('cmp').classList.remove('on');$('t-cmp').classList.remove('on');sel=-1;
  $('whyprev').innerHTML=mini(draft,'wp',draft.photo);$('why-photo').hidden=!draft.photo;drawChips();$('w-err').textContent='';show('why')});

/* ================= Idee beschreiben & veröffentlichen ================= */
const need=new Set(),who=new Set();
function drawChips(){$('w-need').innerHTML=NEEDS.map(n=>`<button class="chip${need.has(n)?' on':''}" data-n="${n}" aria-pressed="${need.has(n)}">${n}</button>`).join('');
  $('w-who').innerHTML=WHO.map(n=>`<button class="chip${who.has(n)?' on':''}" data-n="${n}" aria-pressed="${who.has(n)}">${n}</button>`).join('')}
const tog=set=>e=>{const b=e.target.closest('[data-n]');if(!b)return;const n=b.dataset.n;set.has(n)?set.delete(n):set.add(n);drawChips()};
$('w-need').addEventListener('click',tog(need));$('w-who').addEventListener('click',tog(who));
let sending=false;
$('w-send').addEventListener('click',async()=>{if(sending)return;const title=$('w-title').value.trim();
  if(title.length<3){$('w-err').textContent='Gib deiner Idee noch einen Namen (mindestens 3 Zeichen).';$('w-title').focus();return}
  if(!need.size){$('w-err').textContent='Wähl mindestens eine Sache, die dir fehlt.';return}
  const idea={id:uid(),place_id:draft.place_id,title,needs:[...need],who:[...who],body:$('w-text').value.trim(),items:draft.items.map(t=>({t:t.t,x:Math.round(t.x),y:Math.round(t.y),k:+(+t.k).toFixed(2),f:!!t.f}))};
  sending=true;$('w-send').textContent='Wird veröffentlicht …';$('w-err').textContent='';
  try{await api.add(idea);me.mine.unshift(idea.id);if(draft.photo)me.photos[idea.id]=draft.photo;save();
    openId=idea.id;$('okprev').innerHTML=mini(idea,'ok',draft.photo);await loadIdeas();show('ok');confetti()}
  catch(err){$('w-err').textContent='Das hat nicht geklappt. Prüf deine Verbindung und versuch es nochmal.'}
  finally{sending=false;$('w-send').textContent='Idee veröffentlichen'}});
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const c=$('conf');const cols=['#c6f432','#0e6470','#2ec4b6','#ffffff','#5aa9e6'];
  c.innerHTML=Array.from({length:60},(_,i)=>`<i style="left:${Math.random()*100}%;background:${cols[i%5]};animation-delay:${Math.random()*.5}s;animation-duration:${1.2+Math.random()}s"></i>`).join('');setTimeout(()=>c.innerHTML='',2600)}
$('ok-share').addEventListener('click',()=>share(IDEAS.find(i=>i.id===openId)));
$('ok-open').addEventListener('click',()=>openIdea(openId));

/* Teilen: am Handy öffnet sich das Teilen-Menü (WhatsApp, Signal, …), sonst wird der Link kopiert */
async function share(i){if(!i)return;const url=`${location.origin}${location.pathname}#idee-${i.id}`;const text=`Schau mal, meine Idee für ${V[place(i.place_id).v].n}: „${i.title}“. Gibst du ihr ein paar Sterne?`;
  if(navigator.share){try{await navigator.share({title:i.title,text,url});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(`${text} ${url}`);toast('Link kopiert, ab in den Chat!')}catch(e){toast(url)}}

/* ================= Board ================= */
function card(i){const p=place(i.place_id),v=V[p.v];
  return `<article class="idea"><button data-open="${esc(i.id)}" style="display:block;width:100%;text-align:left"><div class="mini">${mini(i,'c'+i.id,me.photos[i.id])}</div><h3>${esc(i.title)}</h3>
  <div class="meta"><span class="vt" style="background:${v.c}">${v.n}</span><span>${esc(p.n)}</span><span>· ${ago(i.created_at)}</span></div></button>
  <div class="act">${starRow(i)}<span class="stars" style="margin-left:12px"><svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2.2"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4a2 2 0 0 1-2-2z"/></svg>${i.comments||0}</span>
  <span class="tags" style="margin:0 0 0 auto"><span>${esc(STEPS[stepOf(i)][0])}</span></span></div></article>`}
async function drawFeed(){
  await loadIdeas();const all=IDEAS;
  const score={};for(const k in V)score[k]=0;all.forEach(i=>score[place(i.place_id).v]+=i.ratings||0);const mx=Math.max(...Object.values(score),1);
  $('duel').innerHTML=Object.entries(V).sort((a,b)=>score[b[0]]-score[a[0]]).map(([k,v])=>`<div class="bar"><span>${v.n}</span><span class="tr"><b style="width:${score[k]/mx*100}%;background:${v.c}"></b></span><em>${score[k]}</em></div>`).join('')+'<p class="note" style="margin-top:4px">Bewertungen pro Viertel</p>';
  $('sort').innerHTML=[['beliebt','Beliebt'],['neu','Neu'],['fast','Fast beliebt']].map(([k,n])=>`<button class="chip${sortBy===k?' on':''}" data-o="${k}">${n}</button>`).join('');
  let l=all.slice();
  if(sortBy==='beliebt')l.sort((a,b)=>(b.stars*Math.min(b.ratings,10))-(a.stars*Math.min(a.ratings,10))||b.ratings-a.ratings);
  else if(sortBy==='neu')l.sort((a,b)=>b.created_at-a.created_at);
  else l=l.filter(i=>(i.status||0)<2).sort((a,b)=>b.ratings-a.ratings);
  $('feed').innerHTML=(l.map(card).join('')||'<div class="empty"><h3>Noch keine Ideen</h3><p>Sei die erste Person mit einer Idee fürs Viertel!</p></div>')+(LIVE?'':'<p class="note">Demo-Modus: Beispielideen, deine Beiträge bleiben auf diesem Gerät.</p>')}
$('sort').addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(b){sortBy=b.dataset.o;drawFeed()}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)openIdea(b.dataset.open)});

/* ================= Detailansicht ================= */
async function openIdea(id){openId=id;if(!IDEAS.some(i=>i.id===id))await loadIdeas();
  const i=IDEAS.find(x=>x.id===id);
  if(!i){toast('Diese Idee gibt es nicht mehr');show('ideen');return}
  show('idee');renderDetail(i);loadComments(id)}
function renderDetail(i){const p=place(i.place_id),v=V[p.v],mine=me.rated[i.id]||0,own=me.mine.includes(i.id),st=i.status||0;
  const tl=STEPS.map((x,k)=>`<li class="${k<=stepOf(i)?'done':''}">${x[0]}<small>${x[1]}</small></li>`).join('')+(i.answer?`<li class="done">Rückmeldung<small>${esc(i.answer)}</small></li>`:'');
  $('detail').innerHTML=`<div class="dt"><div class="big">${mini(i,'d'+i.id,me.photos[i.id])}</div>
  <h2>${esc(i.title)}</h2><div class="meta" style="margin:0 0 8px"><span class="vt" style="background:${v.c}">${v.n}</span><span>${esc(p.n)}</span><span>· ${ago(i.created_at)}</span></div>
  ${i.body?`<p style="margin:0 0 10px">${esc(i.body)}</p>`:''}
  <div class="tags" style="margin:0 0 6px">${(i.needs||[]).map(n=>`<span>${esc(n)}</span>`).join('')}${(i.who||[]).map(n=>`<span>für ${esc(n)}</span>`).join('')}</div>
  <div class="box"><h3>${own?'So kommt deine Idee an':'Wie findest du die Idee?'}</h3>
   ${own?'':`<div class="rate" id="rate">${[1,2,3,4,5].map(n=>`<button data-r="${n}" class="${n<=mine?'on':''}" aria-label="${n} ${n===1?'Stern':'Sterne'}"><svg viewBox="0 0 24 24"><use href="#star"/></svg></button>`).join('')}</div>`}
   <div>${starRow(i)} <span class="note">· ${Math.min(i.ratings,GOAL)} von ${GOAL} Bewertungen bis zur beliebten Idee</span></div>
   <div class="goal" style="margin:8px 0 0;padding:0;background:none"><div class="tr"><b style="width:${Math.max(4,Math.min(100,i.ratings/GOAL*100))}%"></b></div></div></div>
  <div class="links"><button class="btn main" id="d-share" style="flex:1">Nachbarn einladen</button></div>
  <div class="box"><h3>Was passiert damit?</h3><ol class="tl on">${tl}</ol></div>
  <div class="box"><h3>Kommentare</h3><div id="cms"><p class="note">Lade …</p></div>
   <form class="cform" id="cform"><label class="vh" for="c-name">Dein Vorname (freiwillig)</label><input class="t" id="c-name" maxlength="30" placeholder="Vorname oder Spitzname (freiwillig)">
   <label class="vh" for="c-body">Kommentar</label><textarea id="c-body" maxlength="300" placeholder="Was denkst du? Wen sollte man noch fragen?"></textarea>
   <button class="btn main" id="c-go">Kommentieren</button></form></div>
  ${own?'':`<button class="flag" data-flag="idea:${esc(i.id)}">Diese Idee melden</button>`}</div>`;
  $('d-share').addEventListener('click',()=>share(i));
  const r=$('rate');if(r)r.addEventListener('click',async e=>{const b=e.target.closest('[data-r]');if(!b)return;const n=+b.dataset.r;const old=me.rated[i.id];
    me.rated[i.id]=n;save();try{await api.rate(i.id,n);toast(old?'Bewertung geändert':'Danke für deine Sterne!')}catch(err){toast('Bewertung hat nicht geklappt');if(old)me.rated[i.id]=old;else delete me.rated[i.id];save()}
    await loadIdeas();const fresh=IDEAS.find(x=>x.id===i.id);if(fresh&&cur==='idee'){const y=$('main').scrollTop;renderDetail(fresh);loadComments(i.id);$('main').scrollTop=y}});
  $('cform').addEventListener('submit',async e=>{e.preventDefault();const body=$('c-body').value.trim();if(!body){toast('Schreib erst etwas');return}
    $('c-go').disabled=true;try{await api.comment(i.id,$('c-name').value.trim(),body);$('c-body').value='';toast('Kommentar ist online');loadComments(i.id)}catch(err){toast('Kommentar hat nicht geklappt')}finally{$('c-go').disabled=false}})}
async function loadComments(id){let l=[];try{l=await api.comments(id)}catch(e){$('cms').innerHTML='<p class="note">Kommentare konnten nicht geladen werden.</p>';return}
  if(!$('cms'))return;
  $('cms').innerHTML=l.length?l.map(c=>`<div class="cm"><b>${esc(c.name||'Nachbar*in')}</b><small>${ago(c.created_at)}</small><p>${esc(c.body)}</p><button class="flag" data-flag="comment:${esc(c.id)}">Melden</button></div>`).join(''):'<p class="note">Noch keine Kommentare. Schreib den ersten!</p>'}

/* Melden */
let repTarget=null,repReason=null;
document.addEventListener('click',e=>{const b=e.target.closest('[data-flag]');if(!b)return;const [kind,id]=b.dataset.flag.split(':');
  if(me.reported.includes(kind+':'+id)){toast('Hast du schon gemeldet, danke!');return}
  repTarget={kind,id};repReason=null;drawReasons();closeSheets();$('rep').classList.add('on')});
function drawReasons(){$('rep-r').innerHTML=REASONS.map(r=>`<button class="chip${repReason===r?' on':''}" data-rr="${r}">${r}</button>`).join('')}
$('rep-r').addEventListener('click',e=>{const b=e.target.closest('[data-rr]');if(b){repReason=b.dataset.rr;drawReasons()}});
$('rep-go').addEventListener('click',async()=>{if(!repTarget)return;if(!repReason){toast('Wähl einen Grund');return}
  try{await api.report(repTarget.kind,repTarget.id,repReason);me.reported.push(repTarget.kind+':'+repTarget.id);save();closeSheets();toast('Danke! Wir schauen uns das an.');
    if(repTarget.kind==='comment')loadComments(openId)}catch(err){toast('Melden hat nicht geklappt')}});

/* ================= KI-Begleiter ================= */
let chat=[],chatSeed=null,busy=false,chips=[],started=false;
function startChat(){
  if(!started){started=true;chat=[{role:'assistant',content:'Hi! Ich bin dein Viertel-Begleiter. Erzähl mir, was dich in Kessenich, Dottendorf oder Friesdorf nervt oder was du dir wünschst. Wir machen zusammen eine Idee draus.'}];chips=STARTERS}
  drawChat();
  if(chatSeed){const q=chatSeed;chatSeed=null;chat.push({role:'assistant',content:q});chips=['Der Bürgersteig','Zu wenig Schatten','Zu viel Verkehr','Nichts für Kinder'];drawChat()}
  setTimeout(()=>$('say-in').focus({preventScroll:true}),50)}
function drawChat(){
  $('log').innerHTML=chat.map((m,k)=>{
    if(m.idea){const pr={title:m.idea.title,place_id:'k1',bg:'platz',items:spread(m.idea.stickers)};
      return `<div class="msg bot">${esc(m.content)}</div><div class="prop"><div class="mini">${mini(pr,'p'+k)}</div><h3>${esc(m.idea.title)}</h3><div class="tags">${m.idea.needs.map(n=>`<span>${esc(n)}</span>`).join('')}</div><button class="btn main" data-take="${k}" style="width:100%">Ort wählen und weiterbauen</button></div>`}
    return `<div class="msg ${m.role==='user'?'me':'bot'}">${esc(m.content)}</div>`}).join('')+(busy?'<div class="msg bot typing">Ich überlege …</div>':'');
  $('cchips').innerHTML=busy?'':chips.map(c=>`<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  requestAnimationFrame(()=>{$('main').scrollTop=$('main').scrollHeight})}
async function say(text){text=text.trim();if(!text||busy)return;chat.push({role:'user',content:text.slice(0,500)});busy=true;chips=[];drawChat();
  try{const r=await api.chat(chat.map(m=>({role:m.role,content:m.content})));
    chat.push({role:'assistant',content:r.reply,idea:r.idea&&r.idea.stickers&&r.idea.stickers.length?{title:r.idea.title||'Meine Idee',needs:(r.idea.needs||[]).filter(n=>NEEDS.includes(n)),stickers:r.idea.stickers.filter(t=>STN[t]).slice(0,8)}:null});
    chips=(r.chips||[]).slice(0,4)}
  catch(e){chat.push({role:'assistant',content:'Ich bin gerade nicht erreichbar. Du kannst aber direkt auf der Karte einen Ort wählen und loslegen.'});chips=[]}
  finally{busy=false;drawChat()}}
$('say').addEventListener('submit',e=>{e.preventDefault();const v=$('say-in').value;$('say-in').value='';say(v)});
$('cchips').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b)say(b.dataset.c)});
$('log').addEventListener('click',e=>{const b=e.target.closest('[data-take]');if(!b)return;pending=chat[+b.dataset.take].idea;show('karte');toast('Wo soll deine Idee hin?')});

/* ================= Meine ================= */
async function drawMine(){await loadIdeas();const l=IDEAS.filter(i=>me.mine.includes(i.id));
  $('mine').innerHTML=l.length?l.map(card).join('')+'<p class="note">Welche Ideen deine sind, merkt sich nur dieses Gerät.</p>':
  '<div class="empty"><h3>Noch keine eigene Idee</h3><p>Such dir auf der Karte einen Ort aus oder frag den Begleiter.</p><button class="btn main" id="gomap" style="margin-top:8px">Zur Karte</button></div>';
  const g=$('gomap');if(g)g.addEventListener('click',()=>show('karte'))}

/* ================= Start ================= */
setInterval(()=>{nudgeI++;if(cur==='karte')$('nudge-q').textContent=NUDGES[nudgeI%NUDGES.length]},6000);
function route(){const h=location.hash.slice(1);
  if(h.startsWith('idee-'))return openIdea(h.slice(5));
  if(['ideen','begleiter','meine','karte'].includes(h)){if(h!==cur)show(h);return}
  if(!cur)show('karte')}
window.addEventListener('hashchange',route);
loadIdeas().then(()=>{route();if(cur==='karte')drawMap()});
show('karte');
}
