{
/* ================= Daten & Konstanten ================= */
// Stadtbezirke (Farben) und alte Beispielorte aus der ersten Version (nur für ältere Einträge)
const BZ={'Bonn':'#2ec4b6','Beuel':'#5aa9e6','Bad Godesberg':'#b8a1ff','Hardtberg':'#7bd389'};
const BZN={'Bonn':'Stadtbezirk Bonn','Beuel':'Beuel','Bad Godesberg':'Bad Godesberg','Hardtberg':'Hardtberg'};
const OLD={k1:['Kessenich',50.7192,7.1062,'platz'],k2:['Kessenich',50.7168,7.1011,'brache'],k3:['Kessenich',50.7201,7.1095,'ecke'],d1:['Dottendorf',50.7046,7.1101,'wiese'],d2:['Dottendorf',50.7071,7.1150,'platz'],d3:['Dottendorf',50.7020,7.1172,'ecke'],f1:['Friesdorf',50.6993,7.1340,'platz'],f2:['Friesdorf',50.6962,7.1302,'wiese'],f3:['Friesdorf',50.7010,7.1381,'brache']};
const BGS=[['platz','Platz'],['wiese','Grünfläche'],['brache','Brache'],['ecke','Straße']];
const CAT={'Grün & Klima':[['Grün','Schatten'],['baum','beet','segel','wasser','brunnen']],'Spielen & Bewegung':[['Spielen'],['schaukel','rutsche']],'Treffpunkt & Kultur':[['Treffpunkt','Kultur'],['cafe','buehne','leute']],'Mobilität & Sicherheit':[['Sicherheit'],['rad','lampe']],'Ruhe & Sitzen':[['Ruhe','Sitzplätze'],['bank']]};
const catOf=(needs,items)=>{let best='Grün & Klima',m=-1;for(const k in CAT){const v=CAT[k];const sc=3*needs.filter(n=>v[0].includes(n)).length+items.filter(t=>v[1].includes(t.t)).length;if(sc>m){m=sc;best=k}}return best};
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
// Ort einer Idee: neue Ideen haben Koordinaten, ältere nur einen Beispielort
const loc=i=>{if(i.lat!=null)return {lat:+i.lat,lng:+i.lng,o:i.ortsteil||'Bonn',b:i.bezirk||'Bonn',n:i.place_name||'',bg:i.bg||'platz'};
  const p=OLD[i.place_id]||OLD.k1;return {lat:p[1],lng:p[2],o:p[0],b:p[0]==='Friesdorf'?'Bad Godesberg':'Bonn',n:'',bg:p[3]}};
const seedOf=l=>Math.abs(Math.round(l.lat*1e4)*7+Math.round(l.lng*1e4))%100000+7;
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
const day=864e5;
let EXAMPLES=[];// im Demo-Modus aus data/beispiele.json, live aus der Datenbank
const DEMO={comments:{}};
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
    if(!EXAMPLES.length){try{EXAMPLES=(await (await fetch('data/beispiele.json')).json()).map((e,k)=>({...e,example:true,status:0,answer:null,created_at:Date.now()-(k+3)*day}))}catch(e){}}
    return [...me.demo.ideas,...EXAMPLES].map(i=>({...i,...demoStats(i)}))},
  async add(idea){
    if(LIVE)return rest('ideas',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id:idea.id,title:idea.title,needs:idea.needs,who:idea.who,body:idea.body||null,items:idea.items,lat:idea.lat,lng:idea.lng,ortsteil:idea.ortsteil,bezirk:idea.bezirk,place_name:idea.place_name||null,bg:idea.bg,category:idea.category,photo_url:idea.photo_url,vision_url:idea.vision_url,device:me.device})});
    me.demo.ideas.unshift({...idea,example:false,status:0,answer:null,stars:0,ratings:0,comments:0,created_at:Date.now()});save()},
  async comments(id){
    if(LIVE)return (await rest(`comments_public?idea_id=eq.${encodeURIComponent(id)}&order=created_at.asc`)).map(c=>({...c,created_at:Date.parse(c.created_at)}));
    return [...(DEMO.comments[id]||[]),...(me.demo.comments[id]||[])].filter(c=>!me.reported.includes('comment:'+c.id))},
  async comment(id,name,body){
    if(LIVE)return rest('comments',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({idea_id:id,name:name||null,body,device:me.device})});
    (me.demo.comments[id]=me.demo.comments[id]||[]).push({id:uid(),name:name||null,body,created_at:Date.now()});save()},
  async rate(id,stars){if(LIVE)return rest('rpc/rate_idea',{method:'POST',body:JSON.stringify({p_idea:id,p_device:me.device,p_stars:stars})})},
  async report(kind,id,reason){if(LIVE)return rest('rpc/report_item',{method:'POST',body:JSON.stringify({p_kind:kind,p_target:id,p_device:me.device,p_reason:reason})})},
  async vision(p){
    const r=await fetch(`${U}/functions/v1/foto-ki`,{method:'POST',headers:H(),body:JSON.stringify({...p,device:me.device})});
    const j=await r.json().catch(()=>null);if(!r.ok||!j||!j.after)throw new Error(j&&j.error||'Die Foto-KI ist gerade nicht erreichbar');return j},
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
const imgT=h=>`<image href="${esc(h)}" x="0" y="0" width="360" height="270" preserveAspectRatio="xMidYMid slice"/>`;
const handle=(x,k)=>`<path d="M${x} 0V270" stroke="#fff" stroke-width="3"/><circle cx="${x}" cy="135" r="13" fill="#fff"/><path d="M${x-5} 130l-4 5 4 5M${x+5} 130l4 5-4 5" stroke="#0b3c46" stroke-width="2" fill="none"/>`;
function sceneSVG(idea,o={}){
  const vis=idea.vision||idea.vision_url;
  if(vis){const bef=idea.before||idea.photo_url||o.photo;
    if(o.cmp!=null&&bef)return imgT(bef)+`<defs><clipPath id="cl-${o.key}"><rect width="${o.cmp}" height="270"/></clipPath></defs><g clip-path="url(#cl-${o.key})">${imgT(vis)}</g>`+handle(o.cmp);
    return imgT(vis)}
  const items=(idea.items||[]).filter(okItem);
  const it=items.map((t,i)=>({...t,i})).sort((a,b)=>a.y-b.y);
  const stk=it.map(t=>{const d=depth(t.y)*(+t.k||1);return `<g data-i="${t.i}" transform="translate(${(+t.x).toFixed(1)} ${(+t.y).toFixed(1)}) scale(${(t.f?-d:d).toFixed(3)} ${d.toFixed(3)})" style="cursor:grab">${o.sel===t.i?'<ellipse rx="40" ry="9" fill="none" stroke="#0b3c46" stroke-width="2.5" stroke-dasharray="5 4"/>':''}<use href="#s-${t.t}"/></g>`}).join('');
  const l=idea.lat!=null||idea.place_id?loc(idea):{lat:50.73,lng:7.1,bg:idea.bg||'platz'};
  let out=backdrop(idea.bg||l.bg,seedOf(l),o.photo);
  if(o.cmp!=null)out+=`<defs><clipPath id="cl-${o.key}"><rect width="${o.cmp}" height="270"/></clipPath></defs><g clip-path="url(#cl-${o.key})">${stk}</g>`+handle(o.cmp);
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
  if(g==='neu'){pending=null;openSheet('start')}else show(g)});
$('back').addEventListener('click',()=>show(cur==='why'?'bau':cur==='bau'?'karte':prev));
const SHEETS=['start','info','rep','aisheet'];
function closeSheets(){SHEETS.forEach(i=>{const s=$(i);s.classList.remove('on');s.style.transform=''});$('scrim').classList.remove('on')}
function openSheet(id){closeSheets();$(id).classList.add('on');$('scrim').classList.add('on')}
$('scrim').addEventListener('click',closeSheets);
// Nach unten wischen schließt ein Fenster, wie in einer App
SHEETS.forEach(id=>{const s=$(id);const z=document.createElement('div');z.className='grabzone';s.prepend(z);let y0=null,dy=0;
  z.addEventListener('pointerdown',e=>{y0=e.clientY;dy=0;s.style.transition='none';try{z.setPointerCapture(e.pointerId)}catch(err){}});
  z.addEventListener('pointermove',e=>{if(y0==null)return;dy=Math.max(0,e.clientY-y0);s.style.transform=`translateY(${dy}px)`});
  const end=()=>{if(y0==null)return;s.style.transition='';y0=null;if(dy>70)closeSheets();else s.style.transform='';dy=0};
  z.addEventListener('pointerup',end);z.addEventListener('pointercancel',end)});
$('in-x').addEventListener('click',closeSheets);$('rep-x').addEventListener('click',closeSheets);
$('infobtn').addEventListener('click',()=>openSheet('info'));
let tt;function toast(m){$('toast').textContent=m;$('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),2200)}
$('pill').textContent=LIVE?'Beta':'Demo';$('pill').hidden=false;
/* Netlify blendet im kostenlosen Tarif unten rechts ein Logo ein: Platz darunter freihalten, damit die Navigation bedienbar bleibt */
if(document.querySelector('script[data-nf-variant="public"]'))document.body.classList.add('nfbadge');

async function loadIdeas(){try{IDEAS=await api.ideas()}catch(e){toast('Ideen konnten nicht geladen werden');IDEAS=IDEAS||[]}return IDEAS}

/* ================= Karte (MapLibre, Kartendaten OpenStreetMap über OpenFreeMap) ================= */
let MAP=null,GEO=null,MAPOK=false,pins=[],tapMarker=null,nudgeI=0,newSpot=null,newBg='platz';
const dark=matchMedia('(prefers-color-scheme: dark)').matches;
function inRing([x,y],r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi||1e-12)+xi)c=!c}return c}
function whereIs(lat,lng){if(!GEO)return null;for(const f of GEO.features)for(const poly of f.geometry.coordinates)if(inRing([lng,lat],poly[0]))return {o:f.properties.n,b:f.properties.b};return null}
const bzColor=['match',['get','b'],...Object.entries(BZ).flat(),'#2ec4b6'];
function bboxOf(fs){let w=180,s=90,e=-180,n=-90;fs.forEach(f=>f.geometry.coordinates.forEach(p=>p[0].forEach(([x,y])=>{w=Math.min(w,x);e=Math.max(e,x);s=Math.min(s,y);n=Math.max(n,y)})));return [[w,s],[e,n]]}
async function initMap(){
  if(MAP||!window.maplibregl)return;
  MAP=new maplibregl.Map({container:'map',style:`https://tiles.openfreemap.org/styles/${dark?'dark':'liberty'}`,center:[7.11,50.715],zoom:11.2,minZoom:10,maxZoom:19,
    maxBounds:[[6.9,50.56],[7.34,50.86]],attributionControl:{compact:true},cooperativeGestures:false,dragRotate:true,pitchWithRotate:true});
  MAP.addControl(new maplibregl.NavigationControl({showCompass:true,visualizePitch:true}),'bottom-right');
  const geo=new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},fitBoundsOptions:{maxZoom:16},trackUserLocation:false});
  MAP.addControl(geo,'bottom-right');
  geo.on('error',()=>toast('Standort nicht verfügbar. Tipp einfach auf die Karte.'));
  MAP.on('click',e=>{$('results').hidden=true;
    // Antippen eines Pins: Auf dem Handy schluckt die Karte das Tippen auf Marker, deshalb hier über das Karten-Ereignis erkennen
    const t=e.originalEvent&&e.originalEvent.target,pe=t&&t.closest&&t.closest('.pin[data-id]');
    if(pe){const i=IDEAS.find(x=>x.id===pe.dataset.id);if(i){pinCard(i,pe);return}}
    hidePcard();
    if(MAP.getZoom()<14.5){MAP.flyTo({center:e.lngLat,zoom:16,duration:700});toast('Näher ran. Tipp jetzt genau auf die Stelle.');return}
    setSpot(e.lngLat.lat,e.lngLat.lng,'',false)});
  const geoP=fetch('data/bonn.json').then(r=>r.json()).catch(()=>null);
  MAP.on('load',async()=>{GEO=await geoP;
    // Wasser und Parks dezent an die App-Farben anpassen
    try{MAP.setPaintProperty('water','fill-color',dark?'#0e3440':'#a9d6e0');MAP.setPaintProperty('park','fill-color',dark?'#123a2c':'#cfe8c9')}catch(e){}
    if(GEO){MAP.addSource('ot',{type:'geojson',data:GEO});
      MAP.addLayer({id:'ot-fill',type:'fill',source:'ot',paint:{'fill-color':bzColor,'fill-opacity':.1}},firstLabel());
      MAP.addLayer({id:'ot-line',type:'line',source:'ot',paint:{'line-color':bzColor,'line-width':1.3,'line-opacity':.8}},firstLabel())}
    MAPOK=true;drawAreas();drawPins()})}
function firstLabel(){const l=MAP.getStyle().layers.find(x=>x.type==='symbol');return l&&l.id}
function drawAreas(){if(!MAPOK||!MAP.getLayer('ot-fill'))return;
  const on=vf==='alle'?true:['==',['get','b'],vf];
  MAP.setPaintProperty('ot-fill','fill-opacity',vf==='alle'?.1:['case',on,.16,.02]);
  MAP.setPaintProperty('ot-line','line-opacity',vf==='alle'?.8:['case',on,.95,.25])}
function pinEl(i){const d=document.createElement('button');d.type='button';d.className='pin'+(i.example?' ex':'')+(i.vision_url?' ph':'');d.dataset.id=i.id;d.setAttribute('aria-label',i.title);
  d.innerHTML=i.vision_url?`<img src="${esc(i.vision_url)}" alt="" loading="lazy">`:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg>';return d}
let pcOpen=null;
function hidePcard(){$('pcard').hidden=true;document.querySelectorAll('.pin.on').forEach(x=>x.classList.remove('on'));pcOpen=null}
function pinCard(i,el){hidePcard();clearSpot();pcOpen=i.id;el.classList.add('on');const l=loc(i);
  $('pc-img').hidden=!i.vision_url;if(i.vision_url)$('pc-img').src=i.vision_url;
  $('pc-t').textContent=i.title;$('pc-d').textContent=`${l.o}${i.example?' · Beispiel':''}${i.ratings?` · ${(+i.stars).toFixed(1)} ★`:''}`;$('pcard').hidden=false}
$('pc-go').addEventListener('click',()=>{const id=pcOpen;hidePcard();if(id)openIdea(id)});
$('pc-x').addEventListener('click',hidePcard);
function drawPins(){if(!MAPOK)return;pins.forEach(m=>m.remove());pins=[];
  IDEAS.forEach(i=>{const l=loc(i);if(vf!=='alle'&&vf!==l.b)return;const el=pinEl(i);
    el.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();pinCard(i,el)}});
    pins.push(new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([l.lng,l.lat]).addTo(MAP))})}
function drawMap(){
  $('nudge-q').textContent=NUDGES[nudgeI%NUDGES.length];
  $('map-note').textContent=pending?'Wo soll dein Entwurf hin? Such den Ort oder tipp auf die Karte.':pendingPhoto?'Wo hast du das Foto gemacht? Such den Ort oder tipp auf die Karte.':'Such einen Ort, mach ein Foto oder tipp auf die Karte. Die Pins sind Ideen aus Bonn.';
  $('vfilter').innerHTML=[['alle','Ganz Bonn'],...Object.keys(BZ).map(k=>[k,BZN[k]])].map(([k,n])=>`<button class="chip${vf===k?' on':''}" data-v="${esc(k)}">${k!=='alle'?`<i style="background:${BZ[k]}"></i>`:''}${n}</button>`).join('');
  if(!MAP)initMap();else{setTimeout(()=>MAP.resize(),60);drawAreas();drawPins()}}
$('vfilter').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;vf=b.dataset.v;drawMap();
  if(MAPOK&&GEO){const fs=GEO.features.filter(f=>vf==='alle'||f.properties.b===vf);MAP.fitBounds(bboxOf(fs),{padding:16,duration:700})}});
$('nudge').addEventListener('click',e=>{chatSeed=NUDGES[nudgeI%NUDGES.length];const m=!!e.target.closest('#nudge-mic');show('begleiter');
  if(m&&SR)setTimeout(()=>$('say-mic').click(),350)});
$('nudge-next').addEventListener('click',()=>{nudgeI++;$('nudge-q').textContent=NUDGES[nudgeI%NUDGES.length]});
// Ort festlegen: durch Suche, Foto mit Standort oder Tippen auf die Karte. Zeigt eine kleine Karte unten statt eines großen Fensters.
function setSpot(lat,lng,name,fly){const w=whereIs(lat,lng);
  if(!w){toast('Dieser Ort liegt außerhalb von Bonn');return false}
  newSpot={lat:+lat.toFixed(5),lng:+lng.toFixed(5),...w,name:name||''};
  if(MAPOK){if(tapMarker)tapMarker.remove();const te=document.createElement('div');te.className='pin new';te.innerHTML='<span>+</span>';tapMarker=new maplibregl.Marker({element:te,anchor:'bottom'}).setLngLat([lng,lat]).addTo(MAP);
    if(fly)MAP.flyTo({center:[lng,lat],zoom:Math.max(MAP.getZoom(),16.5),duration:800})}
  $('spot-t').textContent=name||`Ort in ${w.o}`;$('spot-d').textContent=`${w.o} · ${BZN[w.b]}`;
  hidePcard();$('spot-photo').hidden=!!(pending||pendingPhoto);
  $('spot-q').textContent=pending?'Soll dein Entwurf hierhin?':pendingPhoto?'Hast du das Foto hier gemacht?':'Was soll hier entstehen? Am besten mit Foto, dann zeigt dir die KI, wie es aussehen könnte.';
  $('spot-go').textContent=pending?'Entwurf hier ablegen':pendingPhoto?'Ja, hier':'Ohne Foto gestalten';$('spot-go').className='btn '+(pending||pendingPhoto?'main':'sec');$('spot').hidden=false;
  if(!name)reverse(lat,lng).then(n=>{if(n&&newSpot&&newSpot.lat===+lat.toFixed(5)){newSpot.name=n;$('spot-t').textContent=n}});
  return true}
function clearSpot(){$('spot').hidden=true;if(tapMarker){tapMarker.remove();tapMarker=null}}
$('spot-x').addEventListener('click',()=>{clearSpot();newSpot=null});
function startDraft(photo){if(!newSpot)return;
  draft={...newSpot,ortsteil:newSpot.o,bezirk:newSpot.b,place_name:(newSpot.name||'').slice(0,60),bg:'platz',items:pending?spread(pending.stickers):[],photo:photo||null,vision:null,before:null};
  need.clear();who.clear();$('w-title').value='';$('w-text').value='';
  if(pending){$('w-title').value=pending.title.slice(0,60);pending.needs.forEach(n=>need.add(n))}
  $('bau-hint').hidden=!pending;$('bau-hint').textContent=pending?'Dein Entwurf vom Begleiter. Verschieb die Sticker, nimm welche weg oder füg neue hinzu.':'';
  pending=null;sel=-1;undo=[];cmp=null;$('cmp').classList.remove('on');$('t-cmp').classList.remove('on');$('t-draw').hidden=!photo;
  clearSpot();show('bau');aiUI();drawBg();
  if(photo){toast('Foto ist drin. Jetzt die KI-Vision ausprobieren!');if(LIVE)setTimeout(()=>$('t-ai').click(),500)}
  else toast('Mach ein Foto vom Ort oder setz Sticker')}
$('spot-go').addEventListener('click',()=>{const p=pendingPhoto;pendingPhoto=null;startDraft(p||null)});
$('photo-spot').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f||!newSpot)return;
  try{const ph=await loadPhoto(f);startDraft(ph)}catch(err){toast('Das Foto konnte nicht geladen werden')}});
/* Ortssuche über Photon (OpenStreetMap-Daten), beschränkt auf Bonn */
const BBOX='7.02,50.63,7.22,50.78';
let qT=null,qN=0;
const label=p=>{const st=[p.street,p.housenumber].filter(Boolean).join(' ');return {t:p.name||st||p.district||'Ort',d:[p.name?st:'',p.district||p.locality||p.city].filter(Boolean).join(' · ')}};
$('q').addEventListener('input',()=>{clearTimeout(qT);const q=$('q').value.trim();if(q.length<3){$('results').hidden=true;return}qT=setTimeout(()=>search(q),300)});
$('search').addEventListener('submit',e=>{e.preventDefault();const q=$('q').value.trim();if(q.length>=2)search(q)});
async function search(q){const n=++qN;
  try{const r=await (await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&bbox=${BBOX}&limit=6&lang=de`)).json();if(n!==qN)return;
    const fs=(r.features||[]).filter(f=>whereIs(f.geometry.coordinates[1],f.geometry.coordinates[0]));
    $('results').innerHTML=fs.length?fs.map((f,k)=>{const l=label(f.properties);return `<button data-k="${k}"><b>${esc(l.t)}</b><small>${esc(l.d)}</small></button>`}).join(''):'<p class="note" style="padding:10px 14px;margin:0">Nichts in Bonn gefunden. Versuch es mit Straße und Hausnummer.</p>';
    $('results').hidden=false;$('results').onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;const f=fs[+b.dataset.k];const l=label(f.properties);
      $('results').hidden=true;$('q').value=l.t;$('q').blur();setSpot(f.geometry.coordinates[1],f.geometry.coordinates[0],l.t,true)}}
  catch(e){toast('Suche gerade nicht erreichbar')}}
async function reverse(lat,lng){try{const r=await (await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=de`)).json();const p=(r.features||[])[0];if(!p)return '';const l=label(p.properties);return l.t}catch(e){return ''}}
/* Start über Plus: Foto, Suche oder Karte */
$('st-search').addEventListener('click',()=>{closeSheets();show('karte');setTimeout(()=>$('q').focus(),250)});
$('st-map').addEventListener('click',()=>{closeSheets();show('karte');toast('Tipp auf die Stelle, um die es geht')});
let pendingPhoto=null;
$('photo-start').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;closeSheets();
  let photo;try{photo=await loadPhoto(f)}catch(err){toast('Das Foto ließ sich nicht laden');return}
  toast('Ich suche, wo du gerade bist …');
  const pos=await new Promise(res=>{if(!navigator.geolocation)return res(null);navigator.geolocation.getCurrentPosition(p=>res(p.coords),()=>res(null),{enableHighAccuracy:true,timeout:9000,maximumAge:60000})});
  if(pos&&whereIs(pos.latitude,pos.longitude)){show('karte');setSpot(pos.latitude,pos.longitude,'',true);pendingPhoto=null;startDraft(photo)}
  else{pendingPhoto=photo;show('karte');toast('Wo ist das? Such den Ort oder tipp auf die Karte');setTimeout(()=>$('q').focus(),300)}});
/* Umgebung für die gezeichnete Szene (nur ohne Foto) */
function drawBg(){$('bgchips').innerHTML=draft&&!draft.photo?'<span class="note" style="margin:0 4px 0 0">Umgebung:</span>'+BGS.map(([k,n])=>`<button class="chip${draft.bg===k?' on':''}" data-bg="${k}">${n}</button>`).join(''):''}
$('bgchips').addEventListener('click',e=>{const b=e.target.closest('[data-bg]');if(b){draft.bg=b.dataset.bg;drawBg();drawStage()}});
function loadPhoto(f){return new Promise((res,rej)=>{const url=URL.createObjectURL(f);const im=new Image();
  im.onload=()=>{// mittig auf 4:3 zuschneiden, damit Foto, Bühne und KI-Bild zusammenpassen
    const c=document.createElement('canvas');c.width=1024;c.height=768;const r=4/3;let sw=im.width,sh=im.height;if(sw/sh>r)sw=sh*r;else sh=sw/r;
    c.getContext('2d').drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,0,0,1024,768);URL.revokeObjectURL(url);
    try{res(c.toDataURL('image/jpeg',.8))}catch(err){rej(err)}};
  im.onerror=rej;im.src=url})}
$('photo').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  try{draft.photo=await loadPhoto(f)}catch(err){toast('Das Foto ließ sich nicht laden');return}
  draft.vision=null;draft.before=null;$('t-draw').hidden=false;aiUI();drawBg();drawStage();toast(LIVE?'Dein Foto ist die Bühne. Probier mal die KI-Vision!':'Dein Foto ist die Bühne')});
$('t-draw').addEventListener('click',()=>{draft.photo=null;draft.vision=null;draft.before=null;$('t-draw').hidden=true;aiUI();drawBg();drawStage()});
/* KI-Vision: Foto + Wunsch → realistisches Bild (Funktion foto-ki bei Supabase) */
function aiUI(){const has=!!(draft&&draft.photo);$('t-ai').hidden=!(LIVE&&has);$('t-ai-t').textContent=draft&&draft.vision?'Nochmal anders':'KI-Vision: So könnte es aussehen';
  $('t-unvis').hidden=!(draft&&draft.vision);$('tray').style.display=draft&&draft.vision?'none':'';$('seltools').classList.remove('on')}
$('t-ai').addEventListener('click',()=>{if(!$('ai-wish').value.trim()&&draft.items.length)$('ai-wish').value=[...new Set(draft.items.map(t=>STN[t.t]))].join(', ');openSheet('aisheet')});
$('ai-x').addEventListener('click',closeSheets);
$('t-unvis').addEventListener('click',()=>{draft.vision=null;cmp=null;$('cmp').classList.remove('on');$('t-cmp').classList.remove('on');aiUI();drawStage()});
const WAITS=['Die KI malt …','Bäume werden gepflanzt …','Bänke werden aufgestellt …','Noch ein bisschen Grün …','Gleich fertig …'];
let aiBusy=false;
$('ai-go').addEventListener('click',async()=>{const wish=$('ai-wish').value.trim();if(wish.length<3){toast('Beschreib kurz, was du dir wünschst');return}if(aiBusy)return;
  closeSheets();aiBusy=true;$('aiwait').hidden=false;let k=0;$('aiwait-t').textContent=WAITS[0];const tick=setInterval(()=>$('aiwait-t').textContent=WAITS[++k%WAITS.length],3500);
  try{const r=await api.vision({image:draft.before?null:draft.photo,before:draft.before,wish,w:1024,h:768});
    draft.before=r.before;draft.vision=r.after;draft.wish=wish;sel=-1;cmp=120;$('cmpr').value=120;$('cmp').classList.add('on');$('t-cmp').classList.add('on');
    aiUI();drawStage();toast('Zieh den Regler: vorher und nachher');if(navigator.vibrate)navigator.vibrate([20,40,20])}
  catch(e){toast(e.message||'Das hat nicht geklappt')}
  finally{clearInterval(tick);aiBusy=false;$('aiwait').hidden=true}});
let drag=null;
const pt=e=>{const p=stage.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(stage.getScreenCTM().inverse())};
stage.addEventListener('pointerdown',e=>{if(cmp!=null||!draft||draft.vision)return;const g=e.target.closest('[data-i]');const p=pt(e);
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
$('to-why').addEventListener('click',()=>{if(!draft.items.length&&!draft.vision){toast('Setz mindestens einen Sticker oder lass die KI ein Bild machen');return}
  cmp=null;$('cmp').classList.remove('on');$('t-cmp').classList.remove('on');sel=-1;
  $('whyprev').innerHTML=mini(draft,'wp',draft.photo);$('why-photo').hidden=!draft.photo;$('why-photo').textContent=draft.vision?'Dein Foto und das KI-Bild werden mit der Idee veröffentlicht.':'Dein Foto bleibt auf deinem Handy. Geteilt wird die gezeichnete Version.';if(draft.vision&&!$('w-text').value)$('w-text').value=(draft.wish||'').slice(0,400);drawChips();$('w-err').textContent='';show('why')});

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
  const items=draft.items.map(t=>({t:t.t,x:Math.round(t.x),y:Math.round(t.y),k:+(+t.k).toFixed(2),f:!!t.f}));
  const idea={id:uid(),photo_url:draft.vision?draft.before:null,vision_url:draft.vision||null,lat:draft.lat,lng:draft.lng,ortsteil:draft.ortsteil,bezirk:draft.bezirk,place_name:draft.place_name,bg:draft.bg,category:catOf([...need],items),title,needs:[...need],who:[...who],body:$('w-text').value.trim(),items};
  sending=true;$('w-send').textContent='Wird veröffentlicht …';$('w-err').textContent='';
  try{await api.add(idea);me.mine.unshift(idea.id);if(draft.photo&&!draft.vision)me.photos[idea.id]=draft.photo;save();
    openId=idea.id;$('okprev').innerHTML=mini(idea,'ok',draft.photo);await loadIdeas();show('ok');confetti()}
  catch(err){$('w-err').textContent='Das hat nicht geklappt. Prüf deine Verbindung und versuch es nochmal.'}
  finally{sending=false;$('w-send').textContent='Idee veröffentlichen'}});
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const c=$('conf');const cols=['#c6f432','#0e6470','#2ec4b6','#ffffff','#5aa9e6'];
  c.innerHTML=Array.from({length:60},(_,i)=>`<i style="left:${Math.random()*100}%;background:${cols[i%5]};animation-delay:${Math.random()*.5}s;animation-duration:${1.2+Math.random()}s"></i>`).join('');setTimeout(()=>c.innerHTML='',2600)}
$('ok-share').addEventListener('click',()=>share(IDEAS.find(i=>i.id===openId)));
$('ok-open').addEventListener('click',()=>openIdea(openId));

/* Teilen: am Handy öffnet sich das Teilen-Menü (WhatsApp, Signal, …), sonst wird der Link kopiert */
async function share(i){if(!i)return;const url=`${location.origin}${location.pathname}#idee-${i.id}`;const text=`Schau mal, eine Idee für ${loc(i).o}: „${i.title}“. Gibst du ihr ein paar Sterne?`;
  if(navigator.share){try{await navigator.share({title:i.title,text,url});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(`${text} ${url}`);toast('Link kopiert, ab in den Chat!')}catch(e){toast(url)}}

/* ================= Board ================= */
function card(i){const l=loc(i);
  return `<article class="idea"><button data-open="${esc(i.id)}" style="display:block;width:100%;text-align:left"><div class="mini">${mini(i,'c'+i.id,me.photos[i.id])}${i.vision_url?'<span class="kib">KI-Vision</span>':''}</div><h3>${esc(i.title)}</h3>
  <div class="meta"><span class="vt" style="background:${BZ[l.b]}">${esc(l.o)}</span>${i.example?'<span class="ex">Beispiel</span>':''}${l.n?`<span>${esc(l.n)}</span>`:''}<span>· ${ago(i.created_at)}</span></div></button>
  <div class="act">${starRow(i)}<span class="stars" style="margin-left:12px"><svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2.2"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4a2 2 0 0 1-2-2z"/></svg>${i.comments||0}</span>
  <span class="tags" style="margin:0 0 0 auto"><span>${esc(i.category||catOf(i.needs||[],i.items||[]))}</span></span></div></article>`}
let cf='alle',lg='o';
// Ortsteil-Liga: Punkte für Beteiligung. Idee 10, Kommentar 3, Bewertung 1. Beispielideen zählen nur über Bewertungen und Kommentare.
function league(){const sc={};IDEAS.forEach(i=>{const l=loc(i);const k=lg==='o'?l.o:l.b;sc[k]=(sc[k]||0)+(i.example?0:10)+(i.comments||0)*3+(i.ratings||0)});
  const top=Object.entries(sc).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,lg==='o'?6:4);const mx=Math.max(1,...top.map(x=>x[1]));
  const col=k=>lg==='o'?BZ[(GEO&&GEO.features.find(f=>f.properties.n===k)||{properties:{b:'Bonn'}}).properties.b]||BZ.Bonn:BZ[k];
  $('duel').innerHTML=`<div class="chips" id="lgt">${[['o','Ortsteile'],['b','Stadtbezirke']].map(([k,n])=>`<button class="chip${lg===k?' on':''}" data-lg="${k}">${n}</button>`).join('')}</div>`+
   (top.length?top.map(([k,v],n)=>`<div class="bar"><span>${n+1}. ${esc(lg==='o'?k:BZN[k])}</span><span class="tr"><b style="width:${v/mx*100}%;background:${col(k)}"></b></span><em>${v}</em></div>`).join(''):'<p class="note">Noch ist alles offen. Mit deiner Idee holst du Punkte für deinen Ortsteil!</p>')+
   '<p class="note" style="margin-top:4px">Punkte: Idee 10 · Kommentar 3 · Bewertung 1</p>'}
async function drawFeed(){
  await loadIdeas();league();
  $('sort').innerHTML=[['beliebt','Beliebt'],['neu','Neu']].map(([k,n])=>`<button class="chip${sortBy===k?' on':''}" data-o="${k}">${n}</button>`).join('')+
    ['alle',...Object.keys(CAT)].map(k=>`<button class="chip${cf===k?' on':''}" data-cf="${esc(k)}">${k==='alle'?'Alle Themen':esc(k)}</button>`).join('');
  let l=IDEAS.filter(i=>cf==='alle'||(i.category||catOf(i.needs||[],i.items||[]))===cf);
  if(sortBy==='beliebt')l.sort((a,b)=>(b.stars*Math.min(b.ratings,10))-(a.stars*Math.min(a.ratings,10))||b.ratings-a.ratings);
  else l.sort((a,b)=>b.created_at-a.created_at);
  const real=l.filter(i=>!i.example),ex=l.filter(i=>i.example);
  $('feed').innerHTML=(real.map(card).join('')||'<div class="empty"><h3>Noch keine Ideen von Nachbarn</h3><p>Sei die erste Person mit einer Idee für deinen Ortsteil!</p></div>')+
    (ex.length?`<h3 class="exh">Beispielideen zum Inspirieren</h3><p class="note">Vom Projektteam angelegt, damit du siehst, was möglich ist. Bewerten und kommentieren geht trotzdem.</p>${ex.map(card).join('')}`:'')+
    (LIVE?'':'<p class="note">Demo-Modus: deine Beiträge bleiben auf diesem Gerät.</p>')}
$('duel').addEventListener('click',e=>{const b=e.target.closest('[data-lg]');if(b){lg=b.dataset.lg;league()}});
$('sort').addEventListener('click',e=>{const b=e.target.closest('[data-o]'),c=e.target.closest('[data-cf]');if(b)sortBy=b.dataset.o;if(c)cf=c.dataset.cf;if(b||c)drawFeed()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)openIdea(b.dataset.open)});

/* ================= Detailansicht ================= */
async function openIdea(id){openId=id;if(!IDEAS.some(i=>i.id===id))await loadIdeas();
  const i=IDEAS.find(x=>x.id===id);
  if(!i){toast('Diese Idee gibt es nicht mehr');show('ideen');return}
  show('idee');renderDetail(i);loadComments(id)}
function renderDetail(i){const l=loc(i),mine=me.rated[i.id]||0,own=me.mine.includes(i.id),st=i.status||0;
  const tl=STEPS.map((x,k)=>`<li class="${k<=stepOf(i)?'done':''}">${x[0]}<small>${x[1]}</small></li>`).join('')+(i.answer?`<li class="done">Rückmeldung<small>${esc(i.answer)}</small></li>`:'');
  $('detail').innerHTML=`<div class="dt"><div class="big" id="dbig">${i.vision_url&&i.photo_url?`<svg viewBox="0 0 360 270" role="img" aria-label="Vorher und nachher">${sceneSVG(i,{cmp:180,key:'dv'})}</svg>`:mini(i,'d'+i.id,me.photos[i.id])}</div>
  ${i.vision_url&&i.photo_url?'<div class="vcmp"><input type="range" id="dv" min="0" max="360" value="180" aria-label="Vorher und nachher vergleichen"><div><span>KI-Vision</span><span>Heute</span></div></div>':''}
  ${i.vision_url?`<p class="credit">Rechts das echte Foto, links eine KI-Vision: so könnte es aussehen, nichts davon ist geplant.${i.photo_credit?` Foto: ${i.photo_credit_url?`<a href="${esc(i.photo_credit_url)}" target="_blank" rel="noopener">${esc(i.photo_credit)}</a>`:esc(i.photo_credit)}, bearbeitet mit KI.`:''}</p>`:''}
  <h2>${esc(i.title)}</h2><div class="meta" style="margin:0 0 8px"><span class="vt" style="background:${BZ[l.b]}">${esc(l.o)}</span>${i.example?'<span class="ex">Beispiel</span>':''}${l.n?`<span>${esc(l.n)}</span>`:''}<span>· ${ago(i.created_at)}</span></div>
  ${i.example?'<p class="hint">Eine Beispielidee vom Projektteam, damit du siehst, was möglich ist.</p>':''}
  ${i.body?`<p style="margin:0 0 10px">${esc(i.body)}</p>`:''}
  <div class="tags" style="margin:0 0 6px"><span class="cat">${esc(i.category||catOf(i.needs||[],i.items||[]))}</span>${(i.needs||[]).map(n=>`<span>${esc(n)}</span>`).join('')}${(i.who||[]).map(n=>`<span>für ${esc(n)}</span>`).join('')}</div>
  <div class="box"><h3>${own?'So kommt deine Idee an':'Wie findest du die Idee?'}</h3>
   ${own?'':`<div class="rate" id="rate">${[1,2,3,4,5].map(n=>`<button data-r="${n}" class="${n<=mine?'on':''}" aria-label="${n} ${n===1?'Stern':'Sterne'}"><svg viewBox="0 0 24 24"><use href="#star"/></svg></button>`).join('')}</div>`}
   <div>${starRow(i)} <span class="note">· ${Math.min(i.ratings,GOAL)} von ${GOAL} Bewertungen bis zur beliebten Idee</span></div>
   <div class="goal" style="margin:8px 0 0;padding:0;background:none"><div class="tr"><b style="width:${Math.max(4,Math.min(100,i.ratings/GOAL*100))}%"></b></div></div></div>
  <div class="links"><button class="btn main" id="d-share" style="flex:1">Nachbarn einladen</button><a class="btn sec" href="https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}" target="_blank" rel="noopener">In Google Maps</a></div>
  <div class="box"><h3>Was passiert damit?</h3><ol class="tl on">${tl}</ol></div>
  <div class="box"><h3>Kommentare</h3><div id="cms"><p class="note">Lade …</p></div>
   <form class="cform" id="cform"><label class="vh" for="c-name">Dein Vorname (freiwillig)</label><input class="t" id="c-name" maxlength="30" placeholder="Vorname oder Spitzname (freiwillig)">
   <label class="vh" for="c-body">Kommentar</label><textarea id="c-body" maxlength="300" placeholder="Was denkst du? Wen sollte man noch fragen?"></textarea>
   <button class="btn main" id="c-go">Kommentieren</button></form></div>
  ${own?'':`<button class="flag" data-flag="idea:${esc(i.id)}">Diese Idee melden</button>`}</div>`;
  $('d-share').addEventListener('click',()=>share(i));
  const dv=$('dv');if(dv)dv.addEventListener('input',()=>{$('dbig').querySelector('svg').innerHTML=sceneSVG(i,{cmp:+dv.value,key:'dv'})});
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
  repTarget={kind,id};repReason=null;drawReasons();openSheet('rep')});
function drawReasons(){$('rep-r').innerHTML=REASONS.map(r=>`<button class="chip${repReason===r?' on':''}" data-rr="${r}">${r}</button>`).join('')}
$('rep-r').addEventListener('click',e=>{const b=e.target.closest('[data-rr]');if(b){repReason=b.dataset.rr;drawReasons()}});
$('rep-go').addEventListener('click',async()=>{if(!repTarget)return;if(!repReason){toast('Wähl einen Grund');return}
  try{await api.report(repTarget.kind,repTarget.id,repReason);me.reported.push(repTarget.kind+':'+repTarget.id);save();closeSheets();toast('Danke! Wir schauen uns das an.');
    if(repTarget.kind==='comment')loadComments(openId)}catch(err){toast('Melden hat nicht geklappt')}});

/* ================= Sprechen statt tippen =================
   Nutzt die Spracherkennung des Browsers (Safari: Apple, Chrome: Google). Kein zusätzlicher Dienst nötig. */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let recOn=null;
function voiceFallback(input){const t=$('toast');t.textContent='Die Spracheingabe klappt in diesem Browser nicht. Tipp ins Textfeld und nutz das Mikrofon-Symbol deiner Tastatur.';t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),5000);try{input.focus()}catch(_){}}
function listen(btn,input,{onDone,append}={}){
  if(!window.isSecureContext){toast('Das Mikrofon geht nur über eine sichere Verbindung (https). Die richten wir gerade ein.');return}
  if(recOn){recOn.stop();return}
  const r=new SR();r.lang='de-DE';r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  const base=append&&input.value.trim()?input.value.trim()+' ':'';let finalTxt='';
  r.onresult=e=>{let interim='';for(let k=e.resultIndex;k<e.results.length;k++){const t=e.results[k][0].transcript;if(e.results[k].isFinal)finalTxt+=t;else interim+=t}
    input.value=(base+finalTxt+interim).slice(0,+input.maxLength>0?+input.maxLength:500)};
  let ok=false;r.onstart=()=>{ok=true};r.onaudiostart=()=>{ok=true};
  setTimeout(()=>{if(!ok&&recOn===r){try{r.abort()}catch(_){};recOn=null;btn.classList.remove('rec');voiceFallback(input)}},3000);
  r.onerror=e=>{if(e.error==='no-speech')toast('Ich habe nichts gehört. Nochmal?');else if(e.error==='not-allowed')toast('Bitte erlaub der Seite den Zugriff aufs Mikrofon (Einstellungen deines Browsers).');else if(e.error!=='aborted')voiceFallback(input)};
  r.onend=()=>{recOn=null;btn.classList.remove('rec');btn.setAttribute('aria-label','Sprechen');if(onDone&&finalTxt.trim())onDone()};
  try{r.start();recOn=r;btn.classList.add('rec');btn.setAttribute('aria-label','Aufnahme stoppen');if(navigator.vibrate)navigator.vibrate(15)}catch(e){toast('Spracheingabe nicht verfügbar')}}
if(SR){
  $('say-mic').hidden=false;$('w-mic').hidden=false;
  $('say-mic').addEventListener('click',()=>listen($('say-mic'),$('say-in'),{onDone:()=>{const v=$('say-in').value;$('say-in').value='';say(v)}}));
  $('w-mic').addEventListener('click',()=>listen($('w-mic'),$('w-text'),{append:true}));
  $('ai-mic').hidden=false;$('ai-mic').addEventListener('click',()=>listen($('ai-mic'),$('ai-wish'),{append:true}));
}else{$('say-in').placeholder='Schreib los oder nutz das Mikrofon deiner Tastatur …'}

/* ================= KI-Begleiter ================= */
let chat=[],chatSeed=null,busy=false,chips=[],started=false,chatPlace=null;
function startChat(){
  if(!started){started=true;chat=[{role:'assistant',content:'Hi! Ich bin dein Viertel-Begleiter. Erzähl mir, was dich in deinem Viertel in Bonn nervt oder was du dir wünschst. Tipp einfach aufs Mikrofon und sprich los. Wir machen zusammen eine Idee draus.'}];chips=STARTERS}
  drawChat();
  if(chatSeed){const q=chatSeed;chatSeed=null;chat.push({role:'assistant',content:q});chips=['Der Bürgersteig','Zu wenig Schatten','Zu viel Verkehr','Nichts für Kinder'];drawChat()}
  setTimeout(()=>$('say-in').focus({preventScroll:true}),50)}
function drawChat(){
  $('log').innerHTML=chat.map((m,k)=>{
    if(m.idea){const pr={title:m.idea.title,bg:'platz',items:spread(m.idea.stickers)};
      return `<div class="msg bot">${esc(m.content)}</div><div class="prop"><div class="mini">${mini(pr,'p'+k)}</div><h3>${esc(m.idea.title)}</h3><div class="tags">${m.idea.needs.map(n=>`<span>${esc(n)}</span>`).join('')}</div><button class="btn main" data-take="${k}" style="width:100%">Ort wählen und weiterbauen</button></div>`}
    return `<div class="msg ${m.role==='user'?'me':'bot'}">${esc(m.content)}</div>`}).join('')+(busy?'<div class="msg bot typing">Ich überlege …</div>':'');
  $('cchips').innerHTML=busy?'':(!chatPlace&&navigator.geolocation?'<button class="chip loc" data-loc="1">📍 Ich bin gerade unterwegs</button>':'')+chips.map(c=>`<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  requestAnimationFrame(()=>{$('main').scrollTop=$('main').scrollHeight})}
async function say(text){text=text.trim();if(!text||busy)return;chat.push({role:'user',content:text.slice(0,500)});busy=true;chips=[];drawChat();
  try{const msgs=chat.map(m=>({role:m.role,content:m.content}));
    if(chatPlace){const k=msgs.findIndex(m=>m.role==='user');if(k>=0)msgs[k]={role:'user',content:`(Ich bin gerade in Bonn-${chatPlace.o}${chatPlace.name?', bei '+chatPlace.name:''}.) `+msgs[k].content}}
    const r=await api.chat(msgs);
    chat.push({role:'assistant',content:r.reply,idea:r.idea&&r.idea.stickers&&r.idea.stickers.length?{title:r.idea.title||'Meine Idee',needs:(r.idea.needs||[]).filter(n=>NEEDS.includes(n)),stickers:r.idea.stickers.filter(t=>STN[t]).slice(0,8)}:null});
    chips=(r.chips||[]).slice(0,4)}
  catch(e){chat.push({role:'assistant',content:'Ich bin gerade nicht erreichbar. Du kannst aber direkt auf der Karte einen Ort wählen und loslegen.'});chips=[]}
  finally{busy=false;drawChat()}}
$('say').addEventListener('submit',e=>{e.preventDefault();const v=$('say-in').value;$('say-in').value='';say(v)});
$('cchips').addEventListener('click',e=>{if(e.target.closest('[data-loc]'))return locate();const b=e.target.closest('[data-c]');if(b)say(b.dataset.c)});
async function locate(){
  if(!window.isSecureContext){toast('Der Standort geht nur über eine sichere Verbindung (https). Die richten wir gerade ein.');return}
  if(!GEO){try{GEO=await (await fetch('data/bonn.json')).json()}catch(_){}}
  toast('Einen Moment, ich schaue, wo du bist …');
  navigator.geolocation.getCurrentPosition(async p=>{const lat=p.coords.latitude,lng=p.coords.longitude,w=whereIs(lat,lng);
    if(!w){toast('Du bist gerade nicht in Bonn. Erzähl mir einfach von einem Ort.');return}
    chatPlace={lat,lng,...w,name:''};const n=await reverse(lat,lng);if(n)chatPlace.name=n;
    chat.push({role:'assistant',content:`Du bist gerade in ${w.o}${n?', bei '+n:''} unterwegs. Schau dich kurz um: Was fällt dir hier auf? Was fehlt, was nervt, was ist schön?`});
    chips=['Zu wenig Grün','Kein Platz zum Sitzen','Der Weg ist unsicher','Hier ist es eigentlich schön'];drawChat()},
  err=>toast(err&&err.code===1?'Der Standort ist für diese Seite gesperrt. Erlaube ihn in den Einstellungen deines Browsers (beim iPhone: Einstellungen → Datenschutz → Ortungsdienste → Safari-Websites).':'Ich konnte deinen Standort gerade nicht bestimmen. Erzähl mir einfach, wo du bist.'),{enableHighAccuracy:true,timeout:10000})}
$('log').addEventListener('click',e=>{const b=e.target.closest('[data-take]');if(!b)return;pending=chat[+b.dataset.take].idea;show('karte');
  if(chatPlace){const cp=chatPlace;setTimeout(()=>{if(setSpot(cp.lat,cp.lng,cp.name||'',true))toast('Dein Standort ist schon gewählt. Passt der Ort?')},500)}
  else toast('Wo soll deine Idee hin? Such den Ort oder tipp auf die Karte')});

/* ================= Meine ================= */
async function drawMine(){await loadIdeas();const l=IDEAS.filter(i=>me.mine.includes(i.id));
  $('mine').innerHTML=l.length?l.map(card).join('')+'<p class="note">Welche Ideen deine sind, merkt sich nur dieses Gerät.</p>':
  '<div class="empty"><h3>Noch keine eigene Idee</h3><p>Tipp auf der Karte auf einen Ort oder frag den Begleiter.</p><button class="btn main" id="gomap" style="margin-top:8px">Zur Karte</button></div>';
  const g=$('gomap');if(g)g.addEventListener('click',()=>show('karte'))}

/* ================= Start ================= */
nudgeI=Math.floor(Math.random()*NUDGES.length);
function route(){const h=location.hash.slice(1);
  if(h.startsWith('idee-'))return openIdea(h.slice(5));
  if(['ideen','begleiter','meine','karte'].includes(h)){if(h!==cur)show(h);return}
  if(!cur)show('karte')}
window.addEventListener('hashchange',route);
loadIdeas().then(()=>{route();if(cur==='karte')drawPins()});
show('karte');
}
