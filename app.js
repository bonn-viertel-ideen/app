const SHIC='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
{
/* ================= Daten & Konstanten ================= */
const BZ={'Bonn':'#2ec4b6','Beuel':'#5aa9e6','Bad Godesberg':'#b8a1ff','Hardtberg':'#7bd389'};
const BZN={'Bonn':'Stadtbezirk Bonn','Beuel':'Beuel','Bad Godesberg':'Bad Godesberg','Hardtberg':'Hardtberg'};
const OLD={k1:['Kessenich',50.7192,7.1062,'platz'],k2:['Kessenich',50.7168,7.1011,'brache'],k3:['Kessenich',50.7201,7.1095,'ecke'],d1:['Dottendorf',50.7046,7.1101,'wiese'],d2:['Dottendorf',50.7071,7.1150,'platz'],d3:['Dottendorf',50.7020,7.1172,'ecke'],f1:['Friesdorf',50.6993,7.1340,'platz'],f2:['Friesdorf',50.6962,7.1302,'wiese'],f3:['Friesdorf',50.7010,7.1381,'brache']};
const CAT={'Grün & Klima':[['Grün','Schatten','Sauberkeit'],['baum','beet','segel','wasser','brunnen']],'Spielen & Bewegung':[['Spielen'],['schaukel','rutsche']],'Treffpunkt & Kultur':[['Treffpunkt','Kultur','Kunst'],['cafe','buehne','leute']],'Mobilität & Sicherheit':[['Sicherheit'],['rad','lampe']],'Ruhe & Sitzen':[['Ruhe','Sitzplätze'],['bank']]};
const catOf=(needs,items)=>{let best='Treffpunkt & Kultur',m=0;for(const k in CAT){const v=CAT[k];const sc=3*needs.filter(n=>v[0].includes(n)).length+items.filter(t=>v[1].includes(t.t)).length;if(sc>m){m=sc;best=k}}return best};
const ST=[['baum','Baum'],['bank','Bank'],['schaukel','Schaukel'],['rutsche','Rutsche'],['brunnen','Trinkbrunnen'],['cafe','Café-Tisch'],['segel','Sonnensegel'],['beet','Hochbeet'],['rad','Fahrradbügel'],['lampe','Laterne'],['wasser','Wasserspiel'],['buehne','Bühne'],['leute','Nachbarn']];
const STN=Object.fromEntries(ST);
const WHO=['Kinder','Familien','Jugendliche','Ältere','Alle'];
const GOAL=25;
const STEPS=[['Veröffentlicht','Die Idee ist auf der Karte und für alle sichtbar.'],['Unterstützung sammeln',`Mit ${GOAL} Bewertungen wird sie zur beliebten Idee.`],['Beliebte Idee','Wir bündeln beliebte Ideen. Ziel ist, sie künftig gemeinsam mit der Stadt anzuschauen.']];
const stepOf=i=>Math.min(i.status||0,STEPS.length-1);
const STARTERS=['Zu grau und trist','Zu wenig Grün','Kein Platz zum Sitzen','Dreckig, vermüllt','Nichts für Kinder'];
const REASONS=['Beleidigend','Persönliche Daten','Spam oder Werbung','Gehört nicht hierher'];

const CFG=window.BVI_CONFIG||{};
const LIVE=!!(CFG.supabaseUrl&&CFG.supabaseAnonKey);
const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const loc=i=>{if(i.lat!=null)return {lat:+i.lat,lng:+i.lng,o:i.ortsteil||'Bonn',b:i.bezirk||'Bonn',n:i.place_name||'',bg:i.bg||'platz'};
  const p=OLD[i.place_id]||OLD.k1;return {lat:p[1],lng:p[2],o:p[0],b:p[0]==='Friesdorf'?'Bad Godesberg':'Bonn',n:'',bg:p[3]}};
const seedOf=l=>Math.abs(Math.round(l.lat*1e4)*7+Math.round(l.lng*1e4))%100000+7;
const uid=()=>(crypto.randomUUID?crypto.randomUUID():'x'+Date.now().toString(36)+Math.random().toString(36).slice(2));

/* Gerätespeicher */
const LS='bvi-app-v1';
let me={device:'',mine:[],rated:{},reported:[],photos:{},demo:null,fvoted:{}};
try{const r=localStorage.getItem(LS);if(r)me=Object.assign(me,JSON.parse(r))}catch(e){}
if(!me.device)me.device=uid();if(!me.fvoted)me.fvoted={};
/* Nutzungsstatistik (PostHog EU): ohne Cookies, ohne Speicherung auf dem Gerät, ohne Personenprofil.
   Die Kennung gilt nur, solange die Seite offen ist. Keine Texte, Fotos oder genauen Orte. */
const SID=uid();
function track(event,props={}){if(!CFG.posthogKey)return;
  try{fetch('https://eu.i.posthog.com/i/v0/e/',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({api_key:CFG.posthogKey,event,distinct_id:SID,properties:Object.assign({$process_person_profile:false,$geoip_disable:true,
      app_version:'20261229c',home_screen:matchMedia('(display-mode: standalone)').matches||!!navigator.standalone,mobil:matchMedia('(pointer:coarse)').matches},props)})}).catch(()=>{})}catch(e){}}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify(me))}catch(e){try{me.photos={};localStorage.setItem(LS,JSON.stringify(me))}catch(e2){}}};
save();
const day=864e5;
let EXAMPLES=[];
const DEMO={comments:{}};
if(!me.demo)me.demo={ideas:[],comments:{}};

/* ================= API ================= */
const K=CFG.supabaseAnonKey,U=(CFG.supabaseUrl||'').replace(/\/$/,'');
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
    if(LIVE)return rest('ideas',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id:idea.id,title:idea.title,needs:idea.needs,who:idea.who,body:idea.body||null,items:[],lat:idea.lat,lng:idea.lng,ortsteil:idea.ortsteil,bezirk:idea.bezirk,place_name:idea.place_name||null,bg:'platz',category:idea.category,photo_url:idea.photo_url,vision_url:idea.vision_url,kosten:idea.kosten||null,folgekosten:idea.folgekosten??null,device:me.device})});
    me.demo.ideas.unshift({...idea,items:[],example:false,status:0,answer:null,stars:0,ratings:0,comments:0,created_at:Date.now()});save()},
  async comments(id){
    if(LIVE)return (await rest(`comments_public?idea_id=eq.${encodeURIComponent(id)}&order=created_at.asc`)).map(c=>({...c,created_at:Date.parse(c.created_at)}));
    return [...(DEMO.comments[id]||[]),...(me.demo.comments[id]||[])].filter(c=>!me.reported.includes('comment:'+c.id))},
  async comment(id,name,body){
    if(LIVE)return rest('comments',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({idea_id:id,name:name||null,body,device:me.device})});
    (me.demo.comments[id]=me.demo.comments[id]||[]).push({id:uid(),name:name||null,body,created_at:Date.now()});save()},
  async aerger(){if(!LIVE)return [];return (await rest('aerger_public?select=*&order=created_at.desc&limit=300')).map(a=>({...a,created_at:Date.parse(a.created_at)}))},
  async aergerAdd(a){return rest('aerger',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({...a,device:me.device})})},
  async maengelmelder(id){return rest('rpc/melde_maengelmelder',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device})})},
  async nervtAuch(id,an){return rest('rpc/nervt_mich_auch',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device,p_an:an})})},
  async aergerZurIdee(id,idea){return rest('rpc/aerger_zur_idee',{method:'POST',body:JSON.stringify({p_id:id,p_idea:idea,p_device:me.device})})},
  async geloest(kind,id,foto){return rest('rpc/melde_geloest',{method:'POST',body:JSON.stringify({p_kind:kind,p_id:id,p_device:me.device,p_foto:foto||null})})},
  async cleanPhoto(img){const r=await fetch(`${U}/functions/v1/foto-ki`,{method:'POST',headers:H(),body:JSON.stringify({image:img,nurfoto:true,device:me.device})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Das Foto konnte nicht verarbeitet werden.');return j},
  async setImagesNachbar(id,photo,vision){return rest('rpc/set_idea_images_nachbar',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device,p_photo:photo,p_vision:vision})})},
  async setImages(id,photo,vision){return rest('rpc/set_idea_images',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device,p_photo:photo,p_vision:vision})})},
  async setKosten(id,k,f){return rest('rpc/set_idea_kosten',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device,p_kosten:k,p_folge:f})})},
  async markAntrag(id,done){return rest('rpc/mark_antrag',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device,p_done:done})})},
  async setAntragResult(id,text){return rest('rpc/set_antrag_result',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device,p_result:text})})},
  async rate(id,stars){if(LIVE)return rest('rpc/rate_idea',{method:'POST',body:JSON.stringify({p_idea:id,p_device:me.device,p_stars:stars})})},
  async report(kind,id,reason){if(LIVE)return rest('rpc/report_item',{method:'POST',body:JSON.stringify({p_kind:kind,p_target:id,p_device:me.device,p_reason:reason})})},
  async vision(p){
    if(!LIVE)throw new Error('Im Demo-Modus malt die KI nicht.');
    const r=await fetch(`${U}/functions/v1/foto-ki`,{method:'POST',headers:H(),body:JSON.stringify({...p,device:me.device})});
    const j=await r.json().catch(()=>null);if(!r.ok||!j||!j.after)throw new Error(j&&j.error||'Die Foto-KI ist gerade nicht erreichbar. Versuch es gleich nochmal.');return j},
  async speech(blob){
    if(!LIVE)throw new Error('Im Demo-Modus gibt es keine Spracheingabe.');
    const type=(blob.type||'audio/webm').split(';')[0];
    const h=H();h['Content-Type']=type;h['x-device']=me.device;
    const r=await fetch(`${U}/functions/v1/sprache`,{method:'POST',headers:h,body:blob});
    const j=await r.json().catch(()=>null);if(!r.ok||!j)throw new Error(j&&j.error||'Die Spracheingabe ist gerade nicht erreichbar. Tipp deine Antwort einfach ein.');return j.text||''},
  async feedbacks(){if(!LIVE)return [];return (await rest('feedback_public?select=*&order=created_at.desc&limit=300')).map(f=>({...f,created_at:Date.parse(f.created_at)}))},
  async sendFeedback(f){if(!LIVE)throw new Error('Im Demo-Modus geht kein Feedback.');
    const r=await fetch(`${U}/rest/v1/rpc/submit_feedback`,{method:'POST',headers:H(),body:JSON.stringify({p_id:f.id,p_kind:f.kind,p_body:f.body,p_name:f.name||null,p_device:me.device,p_email:f.email||null,p_updates:!!f.updates,p_contact:!!f.contact})});
    if(!r.ok){const j=await r.json().catch(()=>null);throw new Error(j&&j.message&&/Heute/.test(j.message)?j.message:'Das hat nicht geklappt. Prüf deine Verbindung und versuch es nochmal.')}},
  async abo(action,data){const r=await fetch(`${U}/functions/v1/benachrichtigung`,{method:'POST',headers:H(),body:JSON.stringify({action,...(data||{})})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error==='nicht_eingerichtet'?'nicht_eingerichtet':(j.error||'Das hat nicht geklappt.'));return j},
  convEvent(conv,event,idea){if(!LIVE||!conv)return;fetch(`${U}/functions/v1/begleiter`,{method:'POST',headers:H(),body:JSON.stringify({conv,event,idea})}).catch(()=>{})},
  async voteFeedback(id){return rest('rpc/vote_feedback',{method:'POST',body:JSON.stringify({p_id:id,p_device:me.device})})},
  async chat(messages,meta){
    if(!LIVE)return demoChat(messages);
    const r=await fetch(`${U}/functions/v1/begleiter`,{method:'POST',headers:H(),body:JSON.stringify({messages,...(meta||{})})});
    const j=await r.json().catch(()=>null);if(!j||!j.reply)throw new Error('Begleiter nicht erreichbar');return j}};
function demoStats(i){
  const base={ratings:i.ratings||0,stars:i.stars||0,comments:(DEMO.comments[i.id]||[]).length+(me.demo.comments[i.id]||[]).length};
  const mine=me.rated[i.id];if(mine){const tot=base.stars*base.ratings+mine;base.ratings+=1;base.stars=tot/base.ratings}
  return base}
function demoChat(msgs){const users=msgs.filter(m=>m.role==='user');const n=users.length;
  if(n<2)return {reply:'Verstehe. Stell dir vor, die Ecke ist in einem Jahr dein Lieblingsort: Was siehst du dort?',chips:['Bäume und Bänke','Ein buntes Wandbild','Ein Spielplatz'],idea:null};
  const all=users.map(m=>m.content.replace(/^\(.*?\)\s*/,'')).join(' ');
  return {reply:'Super, ich lasse jetzt ein Bild davon malen.',chips:[],idea:{title:'Meine Idee für die Ecke',wish:all.slice(0,500),summary:all.slice(0,300),needs:['Treffpunkt'],who:[],category:'Treffpunkt & Kultur'}}}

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
    if(o.cmp!=null&&bef)return imgT(vis)+`<defs><clipPath id="cl-${o.key}"><rect width="${o.cmp}" height="270"/></clipPath></defs><g clip-path="url(#cl-${o.key})">${imgT(bef)}</g>`+handle(o.cmp);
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
const starRow=i=>`<span class="stars"><svg viewBox="0 0 24 24"><use href="#star"/></svg>${i.ratings?i.stars.toFixed(1).replace('.',','):'neu'}<span style="font-weight:600;color:var(--mute)">${i.ratings?` (${i.ratings})`:''}</span></span>`;
const isNew=i=>!i.example&&Date.now()-i.created_at<2*day;
const ago=t=>{const d=Math.floor((Date.now()-t)/day);return d<=0?'heute':d===1?'gestern':`vor ${d} Tagen`};

/* ================= Navigation ================= */
const TT={karte:'Bau dir dein Viertel',neu:'Neue Idee',ok:'Geschafft',ideen:'Ideen aus Bonn',idee:'Idee',meine:'Meine Ideen',feedback:'Feedback'};
let cur='',prev='karte',sortBy='neu',IDEAS=[],AERGER=[],openId=null,W=null;
/* Verweildauer: welcher Bereich wie lange offen war (Wizard je Schritt) */
let AREA='',AREA_T=0;
let seg='liste';
const areaName=()=>cur==='neu'&&W?'idee_schritt_'+W.step:cur==='ideen'&&seg==='atlas'?'atlas':cur;
function areaTick(){const a=areaName();if(a===AREA)return;
  if(AREA&&!document.hidden)track('bereich_verlassen',{bereich:AREA,sekunden:Math.round((Date.now()-AREA_T)/1000)});
  AREA=a;AREA_T=Date.now();if(a)track('bereich_angesehen',{bereich:a})}
document.addEventListener('visibilitychange',()=>{if(!AREA)return;
  if(document.hidden)track('bereich_verlassen',{bereich:AREA,sekunden:Math.round((Date.now()-AREA_T)/1000),app_verlassen:true});else AREA_T=Date.now()});
/* Ausgewählte Klicks: nur benannte Bedienelemente, keine Texte */
const CLICKS={cta:'idee_starten_karte',sharebtn:'app_empfehlen_kopf',infobtn:'so_gehts',back:'zurueck',closebtn:'idee_schliessen',
  'spot-go':'hier_idee_starten','spot-x':'ort_auswahl_weg','pc-go':'pin_idee_ansehen','pc-x':'pin_karte_zu',
  'w1-loc':'mein_standort','w1-map':'auf_karte_zeigen','w1-cam':'foto_machen','w1-tipcam':'foto_tipp_kamera','nf-cam':'ohne_foto_doch_foto','nf-go':'ohne_foto_skizze','nf-text':'ohne_foto_nur_text','d-latecam':'foto_nachreichen_kamera','d-latelib':'foto_nachreichen_mediathek','w1-tiplib':'foto_tipp_mediathek','w1-libopt':'foto_mediathek','w1-addlib':'foto_mediathek_nachtraeglich','w1-change':'ort_aendern','w1-addphoto':'foto_nachtraeglich','w1-next':'weiter_1',
  'say-mic':'mikrofon_begleiter','say-go':'senden_begleiter','w2-skip':'begleiter_ueberspringen',
  'w3-again':'bild_neu_malen','w3-fbgo':'bild_anpassen','w3-fbmic':'mikrofon_bild_anpassen','w3-mic':'mikrofon_neu_malen','w3-next':'hauptknopf_bild','w3-cam':'foto_im_bildschritt','w3-lib':'foto_mediathek_im_bildschritt',
  'w-mic':'mikrofon_begruendung','w-send':'veroeffentlichen','ok-share':'teilen_nach_veroeffentlichen','ok-open':'idee_oeffnen_nach_veroeffentlichen',
  'd-share':'idee_teilen_detail','fb-new':'feedback_oeffnen','in-fb':'feedback_aus_so_gehts','fb-go':'feedback_senden','fb-mic':'mikrofon_feedback','inv-go':'app_empfehlen_meine','gonew':'idee_starten_meine',
  'rec-ok':'aufnahme_fertig','rec-x':'aufnahme_abbrechen','qu-go':'verwerfen_bestaetigt','qu-x':'verwerfen_abgebrochen','notice-ok':'hinweis_ok'};
document.addEventListener('click',e=>{const t=e.target;if(!(t instanceof Element))return;
  let el=t.closest('[id]'),name=el&&CLICKS[el.id];
  if(!name){const d=t.closest('[data-go],[data-o],[data-cf],[data-c],[data-lg],[data-fs],[data-fk],[data-n],[data-st],[data-flag],[data-vote],[data-open],label[for="photo-in"],summary');
    if(!d)return;
    name=d.dataset.go?'tab_'+d.dataset.go:d.dataset.o?'sortierung_'+d.dataset.o:d.dataset.cf!=null?'filter_kategorie':d.dataset.c?'vorschlag_chip':d.dataset.lg?'liga_'+d.dataset.lg
      :d.dataset.fs?'feedback_sortierung_'+d.dataset.fs:d.dataset.fk?'feedback_filter_'+d.dataset.fk:d.dataset.n?'zielgruppe_waehlen':d.dataset.st?'stepper_zurueck':d.dataset.flag?'melden_oeffnen'
      :d.dataset.vote?'feedback_daumen':d.dataset.open?'idee_karte_antippen':d.tagName==='LABEL'?'foto_machen':'ganz_neu_malen_aufklappen'}
  track('klick',{element:name,bereich:areaName()})},true);
function show(n,opt={}){
  if(cur&&cur!==n&&!['idee','neu','ok'].includes(cur))prev=cur;
  cur=n;document.querySelectorAll('.scr').forEach(e=>e.classList.toggle('on',e.id==='s-'+n));
  $('ttl').textContent=TT[n];
  const wiz=n==='neu';document.body.classList.toggle('wiz',wiz);
  $('stepper').hidden=!wiz;$('closebtn').hidden=!wiz;$('pill').hidden=wiz;$('sharebtn').hidden=wiz;$('infobtn').hidden=wiz;
  $('back').hidden=!(n==='idee'||wiz);$('logo').style.display=$('back').hidden?'':'none';
  document.querySelectorAll('#tabs [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===n));
  closeSheets();if(!opt.keepScroll)$('main').scrollTop=0;
  if(n==='karte'){drawMap();if(IDEAS&&IDEAS.length)checkNews()}if(n==='ideen')drawFeed();if(n==='meine')drawMine();if(n==='feedback')drawFeedback();
  const h=n==='idee'?'idee-'+openId:n==='neu'?'':n==='ideen'&&seg==='atlas'?'atlas':n;
  if(h&&!opt.nohash&&location.hash!=='#'+h)history.replaceState(null,'','#'+h);
  areaTick()}
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;
  if(g==='neu')startIdea(null);else show(g)});
$('infobtn').addEventListener('click',()=>openSheet('info'));
$('in-fb').addEventListener('click',()=>{closeSheets();show('feedback');setTimeout(()=>$('fb-new').click(),250)});
$('sharebtn').addEventListener('click',()=>shareApp());
$('back').addEventListener('click',()=>{if(cur==='neu'){if(W&&W.step>1)goStep(W.step-1);else askQuit()}else show(prev)});
$('closebtn').addEventListener('click',askQuit);
const SHEETS=['info','rep','quit','fbsheet','antrag','nofoto','teilen','nervt','aerger','studio'];
function closeSheets(){$('notice').hidden=true;SHEETS.forEach(i=>{const s=$(i);s.classList.remove('on');s.style.transform=''});$('scrim').classList.remove('on')}
function openSheet(id){closeSheets();$(id).classList.add('on');$('scrim').classList.add('on')}
$('scrim').addEventListener('click',closeSheets);
// Nach unten wischen schließt ein Fenster, wie in einer App
SHEETS.forEach(id=>{const s=$(id);const z=document.createElement('div');z.className='grabzone';s.prepend(z);let y0=null,dy=0;
  z.addEventListener('pointerdown',e=>{y0=e.clientY;dy=0;s.style.transition='none';try{z.setPointerCapture(e.pointerId)}catch(err){}});
  z.addEventListener('pointermove',e=>{if(y0==null)return;dy=Math.max(0,e.clientY-y0);s.style.transform=`translateY(${dy}px)`});
  const end=()=>{if(y0==null)return;s.style.transition='';y0=null;if(dy>70)closeSheets();else s.style.transform='';dy=0};
  z.addEventListener('pointerup',end);z.addEventListener('pointercancel',end)});
$('in-x').addEventListener('click',closeSheets);$('rep-x').addEventListener('click',closeSheets);$('qu-x').addEventListener('click',closeSheets);
$('qu-go').addEventListener('click',()=>{if(W)track('idee_abgebrochen',{schritt:W.step,mit_foto:!!W.photo});W=null;stopRec(true);show(prev||'karte')});
function askQuit(){if(W&&(W.place||W.photo||W.sent))openSheet('quit');else{W=null;show(prev||'karte')}}
function notice(t){$('notice-t').textContent=t;$('notice').hidden=false;$('scrim').classList.add('on');$('notice-ok').focus()}
$('notice-ok').addEventListener('click',()=>{$('notice').hidden=true;if(!SHEETS.some(i=>$(i).classList.contains('on')))$('scrim').classList.remove('on')});
let tt;function toast(m,ms=2600){$('toast').textContent=m;$('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),ms)}
$('pill').textContent=LIVE?'Beta':'Demo';$('pill').hidden=false;

async function loadIdeas(){const ag=api.aerger().then(l=>{AERGER=l.filter(a=>!me.reported.includes('aerger:'+a.id))}).catch(()=>{});try{IDEAS=await api.ideas()}catch(e){toast('Ideen konnten nicht geladen werden');IDEAS=IDEAS||[]}await ag;return IDEAS}

/* ================= Orte: Ortsteile, Suche, Standort ================= */
let GEO=null,geoP=null;
const ensureGeo=()=>geoP||(geoP=fetch('data/bonn.json').then(r=>r.json()).then(g=>(GEO=g)).catch(()=>{geoP=null;return null}));
function inRing([x,y],r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi||1e-12)+xi)c=!c}return c}
function whereIs(lat,lng){if(!GEO)return null;for(const f of GEO.features)for(const poly of f.geometry.coordinates)if(inRing([lng,lat],poly[0]))return {o:f.properties.n,b:f.properties.b};return null}
const BBOX='7.02,50.63,7.22,50.78';
const label=p=>{const st=[p.street,p.housenumber].filter(Boolean).join(' ');return {t:p.name||st||p.district||'Ort',d:[p.name?st:'',p.district||p.locality||p.city].filter(Boolean).join(' · ')}};
async function reverse(lat,lng){try{const r=await (await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=de`)).json();const p=(r.features||[])[0];if(!p)return '';const l=label(p.properties);return l.t}catch(e){return ''}}
// Suchfeld mit Vorschlägen. onPick(lat,lng,name)
function searchBox(form,input,res,onPick){let qT=null,qN=0;
  async function go(q){const n=++qN;await ensureGeo();
    try{const r=await (await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&bbox=${BBOX}&limit=6&lang=de`)).json();if(n!==qN)return;
      const fs=(r.features||[]).filter(f=>whereIs(f.geometry.coordinates[1],f.geometry.coordinates[0]));
      res.innerHTML=fs.length?fs.map((f,k)=>{const l=label(f.properties);return `<button type="button" data-k="${k}"><b>${esc(l.t)}</b><small>${esc(l.d)}</small></button>`}).join(''):'<p class="note" style="padding:10px 14px;margin:0">Nichts in Bonn gefunden. Versuch es mit Straße und Hausnummer.</p>';
      track('suche',{treffer:fs.length,bereich:areaName()});
      res.hidden=false;res.onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;const f=fs[+b.dataset.k];const l=label(f.properties);track('suchtreffer_gewaehlt',{position:+b.dataset.k+1,bereich:areaName()});
        res.hidden=true;input.value='';input.blur();onPick(f.geometry.coordinates[1],f.geometry.coordinates[0],l.t)}}
    catch(e){res.innerHTML='<p class="note" style="padding:10px 14px;margin:0">Die Suche ist gerade nicht erreichbar.</p>';res.hidden=false}}
  input.addEventListener('input',()=>{clearTimeout(qT);const q=input.value.trim();if(q.length<3){res.hidden=true;return}qT=setTimeout(()=>go(q),300)});
  form.addEventListener('submit',e=>{e.preventDefault();const q=input.value.trim();if(q.length>=2)go(q)})}
// Ort aus einem Suchbegriff (für den Begleiter)
async function findPlace(q){await ensureGeo();try{const r=await (await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&bbox=${BBOX}&limit=5&lang=de`)).json();
  const f=(r.features||[]).find(f=>whereIs(f.geometry.coordinates[1],f.geometry.coordinates[0]));if(!f)return null;return {lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0],name:label(f.properties).t}}catch(e){return null}}
// Standort: liefert {lat,lng} oder {error:Text}
// Kurze Anleitung zum Freischalten, passend zum Browser
function locHelp(){const u=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1);
  const app=/CriOS/.test(u)?'Chrome':/FxiOS/.test(u)?'Firefox':/EdgiOS/.test(u)?'Edge':/OPiOS|OPT\//.test(u)?'Opera':/DuckDuckGo/.test(u)?'DuckDuckGo':/Brave/.test(u)?'Brave':/GSA\//.test(u)?'Google':/Instagram|FBAN|FBAV/.test(u)?'Instagram/Facebook':'';
  if(ios&&app)return ` (Freischalten: iPhone-Einstellungen → Apps → ${app} → Standort → „Beim Verwenden der App“.)`;
  if(ios)return ' (Freischalten in Safari: auf „aA“ bzw. das Symbol links in der Adresszeile → Website-Einstellungen → Standort → Fragen. Oder: Einstellungen → Apps → Safari → Standort → Fragen.)';
  if(/Android/.test(u))return ' (Freischalten: auf das Symbol links neben der Adresse tippen → Berechtigungen → Standort → Zulassen.)';
  return ''}
function getPos(){return new Promise(res=>{
  if(!window.isSecureContext)return res({error:'Der Standort geht nur über eine sichere Verbindung.'});
  if(!navigator.geolocation)return res({error:'Dein Browser kann den Standort nicht bestimmen.'});
  const ok=p=>res({lat:p.coords.latitude,lng:p.coords.longitude});
  const fail=err=>{track('standort_fehler',{code:err&&err.code||0,browser:(navigator.userAgent.match(/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave|GSA|Instagram|FBAV|Android|Safari/)||['?'])[0]});res({error:err&&err.code===1
    ?'Dein Browser gibt deinen Standort für diese Seite gerade nicht frei. Kein Problem: Such den Ort oder zeig ihn auf der Karte.'+locHelp()
    :'Ich konnte deinen Standort gerade nicht bestimmen, z. B. drinnen oder ohne GPS-Empfang. Such den Ort einfach oder zeig ihn auf der Karte.',code:err&&err.code||0})};
  // Erst genau versuchen; klappt das nicht (kein GPS, Zeitüberschreitung), ungenauer nochmal
  navigator.geolocation.getCurrentPosition(ok,err=>{if(err&&err.code===1)return fail(err);
    navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:false,timeout:15000,maximumAge:300000})},
    {enableHighAccuracy:true,timeout:10000,maximumAge:60000})})}

/* ================= Karte zum Entdecken (MapLibre, OpenStreetMap über OpenFreeMap) ================= */
let MAP=null,MAPOK=false,pins=[],tapMarker=null,mapSpot=null;
const dark=matchMedia('(prefers-color-scheme: dark)').matches;
const STYLE=`https://tiles.openfreemap.org/styles/${dark?'dark':'liberty'}`;
const bzColor=['match',['get','b'],...Object.entries(BZ).flat(),'#2ec4b6'];
function foldAttrib(){document.querySelectorAll('.maplibregl-ctrl-attrib.maplibregl-compact-show').forEach(e=>e.classList.remove('maplibregl-compact-show'))}
function tint(m){foldAttrib();try{m.setPaintProperty('water','fill-color',dark?'#0e3440':'#a9d6e0');m.setPaintProperty('park','fill-color',dark?'#123a2c':'#cfe8c9')}catch(e){}}
async function initMap(){
  if(MAP||!window.maplibregl)return;
  MAP=new maplibregl.Map({container:'map',style:STYLE,center:[7.11,50.715],zoom:11.2,minZoom:10,maxZoom:19,maxBounds:[[6.9,50.56],[7.34,50.86]],attributionControl:{compact:true}});
  MAP.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right');
  // Eigener Standort-Knopf mit verständlicher Meldung statt eines stillen Fehlers
  class Here{onAdd(){const d=document.createElement('div');d.className='maplibregl-ctrl maplibregl-ctrl-group';d.innerHTML='<button type="button" title="Mein Standort" aria-label="Mein Standort"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#0b3c46" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>';
    d.firstChild.addEventListener('click',async()=>{toast('Ich suche dich …');const p=await getPos();if(p.error){notice(p.error);return}MAP.flyTo({center:[p.lng,p.lat],zoom:16,duration:800})});return d}onRemove(){}}
  MAP.addControl(new Here(),'bottom-right');
  MAP.on('click',e=>{$('results').hidden=true;
    const t=e.originalEvent&&e.originalEvent.target,pe=t&&t.closest&&t.closest('.pin[data-id]');
    if(pe){const i=IDEAS.find(x=>x.id===pe.dataset.id);if(i){pinCard(i,pe);return}}
    hidePcard();
    if(MAP.getZoom()<14.5){MAP.flyTo({center:e.lngLat,zoom:16,duration:700});return}
    mapPick(e.lngLat.lat,e.lngLat.lng,'',false)});
  ensureGeo();
  MAP.on('load',async()=>{await ensureGeo();tint(MAP);
    if(GEO){MAP.addSource('ot',{type:'geojson',data:GEO});const fl=firstLabel(MAP);
      MAP.addLayer({id:'ot-fill',type:'fill',source:'ot',paint:{'fill-color':bzColor,'fill-opacity':.08}},fl);
      MAP.addLayer({id:'ot-line',type:'line',source:'ot',paint:{'line-color':bzColor,'line-width':1.2,'line-opacity':.7}},fl)}
    MAPOK=true;drawPins()})}
function firstLabel(m){const l=m.getStyle().layers.find(x=>x.type==='symbol');return l&&l.id}
function pinEl(i){const d=document.createElement('button');d.type='button';d.className='pin'+(i.example?' ex':'')+(i.vision_url?' ph':'')+(i.geloest_at?' done':'');d.dataset.id=i.id;d.setAttribute('aria-label',(i.example?'Beispielidee: ':'Idee: ')+i.title);
  d.innerHTML=i.vision_url?`<img src="${esc(i.vision_url)}" alt="" loading="lazy">`:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg>';if(i.geloest_at)d.insertAdjacentHTML('beforeend','<span class="pinok">✅</span>');return d}
let pcOpen=null;
function hidePcard(){$('pcard').hidden=true;document.querySelectorAll('.pin.on').forEach(x=>x.classList.remove('on'));pcOpen=null}
function pinCard(i,el){track('pin_angetippt',{beispiel:!!i.example});hidePcard();clearSpot();pcOpen=i.id;el.classList.add('on');const l=loc(i);
  $('pc-img').hidden=!i.vision_url;if(i.vision_url)$('pc-img').src=i.vision_url;
  $('pc-t').textContent=i.title;$('pc-d').textContent=`${l.o}${i.example?' · Beispiel':''}${i.ratings?` · ${(+i.stars).toFixed(1)} ★`:''}`;$('pcard').hidden=false}
$('pc-go').addEventListener('click',()=>{const id=pcOpen;hidePcard();if(id)openIdea(id)});
$('pc-x').addEventListener('click',hidePcard);
function drawLatest(){const l=IDEAS.filter(i=>!i.example).sort((a,b)=>b.created_at-a.created_at).slice(0,3);const el=$('latest');if(!el)return;
  el.hidden=!l.length;el.innerHTML=l.length?`<h3>Zuletzt eingereicht</h3>${l.map(i=>`<button class="lrow" data-open="${esc(i.id)}"><span class="lthumb">${i.vision_url?`<img src="${esc(i.vision_url)}" alt="">`:'💡'}</span><span><b>${esc(i.title)}</b><small>${isNew(i)?'<span class="newb">Neu</span> ':''}${esc(loc(i).o)} · ${ago(i.created_at)}</small></span></button>`).join('')}<button class="link" id="latest-all" type="button">Alle Ideen ansehen</button>`:''}
function drawPins(){drawLatest();if(!MAPOK)return;pins.forEach(m=>m.remove());pins=[];
  IDEAS.forEach(i=>{const l=loc(i);const el=pinEl(i);
    el.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();pinCard(i,el)}});
    const mk=new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([l.lng,l.lat]).addTo(MAP);if(!i.example)mk.getElement().style.zIndex='2';pins.push(mk)});
  AERGER.filter(a=>!a.idea_id).forEach(a=>{const el=document.createElement('button');el.type='button';el.className='apin'+(a.geloest_at?' ok':'');el.textContent=a.geloest_at?'✅':'😤';el.setAttribute('aria-label',(a.geloest_at?'Gelöst: ':'Das nervt: ')+a.body);
    el.addEventListener('click',ev=>{ev.stopPropagation();openAerger(a.id)});pins.push(new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([a.lng,a.lat]).addTo(MAP))})}
function drawMap(){if(!MAP)initMap();else{setTimeout(()=>MAP.resize(),60);drawPins()}}
async function mapPick(lat,lng,name,fly){await ensureGeo();const w=whereIs(lat,lng);
  if(!w){toast('Dieser Ort liegt außerhalb von Bonn');return}
  mapSpot={lat:+lat.toFixed(5),lng:+lng.toFixed(5),...w,name:name||''};
  if(MAPOK){if(tapMarker)tapMarker.remove();const te=document.createElement('div');te.className='pin new';te.innerHTML='<span>+</span>';tapMarker=new maplibregl.Marker({element:te,anchor:'bottom'}).setLngLat([lng,lat]).addTo(MAP);
    if(fly)MAP.flyTo({center:[lng,lat],zoom:Math.max(MAP.getZoom(),16.5),duration:800})}
  $('spot-t').textContent=name||`Ort in ${w.o}`;$('spot-d').textContent=`${w.o} · ${BZN[w.b]}`;hidePcard();$('spot').hidden=false;
  if(!name)reverse(lat,lng).then(n=>{if(n&&mapSpot&&mapSpot.lat===+lat.toFixed(5)){mapSpot.name=n;$('spot-t').textContent=n}})}
function clearSpot(){$('spot').hidden=true;if(tapMarker){tapMarker.remove();tapMarker=null}}
$('spot-x').addEventListener('click',()=>{clearSpot();mapSpot=null});
$('spot-go').addEventListener('click',()=>{const p=mapSpot;clearSpot();startIdea(p)});
$('cta').addEventListener('click',()=>startIdea(null));
searchBox($('search'),$('q'),$('results'),(lat,lng,name)=>mapPick(lat,lng,name,true));

/* ================= Neue Idee: 4 Schritte ================= */
function startIdea(place){stopRec(true);
  W={step:1,place:null,photo:null,msg1:'',chat:[],chips:STARTERS,busy:false,sent:0,idea:null,wish:'',paintedWish:'',before:null,vision:null,variants:null,vi:0,gen:false,err:'',title:'',text:'',who:new Set(),needs:[],category:''};
  if(place)W.place={lat:place.lat,lng:place.lng,o:place.o,b:place.b,name:place.name||''};
  W.maxStep=1;W.t0=Date.now();track('idee_gestartet',{ort_vorgewaehlt:!!place});
  show('neu');goStep(1)}
function placeText(){const p=W.place;return p?`${p.name?p.name+', ':''}Bonn-${p.o}`:'Bonn'}
const userText=()=>W.chat.filter(m=>m.role==='user').map(m=>m.content).join(' ').slice(0,600);
function goStep(k){if(!W)return;
  if(k>=2&&!W.place)k=1;
  if(k>=3&&!(W.wish||W.sent))k=2;
  if(k===3&&W.mode==='text')k=W.step===4?2:4;
  if(k>=4&&!W.vision&&W.mode!=='text')k=3;
  W.step=k;if(k>(W.maxStep||1)){W.maxStep=k;track('schritt_erreicht',{schritt:k,mit_foto:!!W.photo,sekunden:Math.round((Date.now()-W.t0)/1000)})}
  document.querySelectorAll('#s-neu .step').forEach(e=>e.classList.toggle('on',e.id==='w'+k));
  document.querySelectorAll('#stepper li').forEach(li=>{const n=+li.dataset.st;li.classList.toggle('on',n===k);li.classList.toggle('done',n<k)});
  $('main').scrollTop=0;
  areaTick();
  if(k===1)render1();if(k===2)render2();if(k===3){if(!W.wish.trim())W.wish=userText();W.err='';render3();if(!W.vision&&!W.gen&&W.wish.trim().length>=3)paint()}if(k===4)render4()}
$('stepper').addEventListener('click',e=>{const li=e.target.closest('li.done');if(li)goStep(+li.dataset.st)});

/* Schritt 1: Ort */
let PMAP=null,pMarker=null;
function render1(){const has=!!W.place;
  $('w1-pick').hidden=has;$('w1-place').hidden=!has;$('w1-next').classList.toggle('wait',!has);if(!has){$('w1-next').textContent='Weiter';$('w1-next').classList.remove('nophoto')}
  $('w1-msg').hidden=!W.msg1;$('w1-msg').textContent=W.msg1;
  $('w1-ph').hidden=!(W.photo&&!has);if(W.photo&&!has)$('w1-phimg').src=W.photo;
  $('w1-photoopt').hidden=!!(W.photo&&!has);
  if(!has){const pend=!!W.photo;if(pend)$('w1-nofoto').open=true;
    $('w1-nofoto-s').textContent=pend?'Wo hast du das Foto gemacht?':'Kein Foto zur Hand?';$('w1-nofoto-why').hidden=pend}
  if(!has)return;
  $('w1-name').textContent=W.place.name||`Ort in ${W.place.o}`;$('w1-area').textContent=`${W.place.o} · ${BZN[W.place.b]}`;
  $('w1-img').hidden=!W.photo;if(W.photo)$('w1-img').src=W.photo;
  $('w1-addphoto').innerHTML=(W.photo?'Anderes Foto':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l2-3h4l2 3"/></svg>Foto vom Ort machen (empfohlen)');
  $('w1-photo').classList.toggle('has',!!W.photo);$('w1-photo').hidden=!W.photo;$('w1-tip').hidden=!!W.photo;
  $('w1-next').textContent=W.photo?'Weiter':'Trotzdem ohne Foto weiter';$('w1-next').classList.toggle('nophoto',!W.photo);
  placeMap()}
function placeMap(){if(!window.maplibregl)return;const c=[W.place.lng,W.place.lat];
  if(!PMAP){PMAP=new maplibregl.Map({container:'pmap',style:STYLE,center:c,zoom:16.5,minZoom:11,maxZoom:19,maxBounds:[[6.9,50.56],[7.34,50.86]],attributionControl:{compact:true}});
    PMAP.on('load',()=>tint(PMAP));
    class Back{onAdd(){const d=document.createElement('div');d.className='maplibregl-ctrl maplibregl-ctrl-group';d.innerHTML='<button type="button" title="Zurück zum Ort" aria-label="Zurück zum gewählten Ort"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#0b3c46" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>';
      d.firstChild.addEventListener('click',()=>{if(W&&W.place)PMAP.flyTo({center:[W.place.lng,W.place.lat],zoom:16.5,duration:600})});return d}onRemove(){}}
    PMAP.addControl(new Back(),'top-right');
    const el=document.createElement('div');el.className='pin new';el.innerHTML='<span>✓</span>';
    pMarker=new maplibregl.Marker({element:el,anchor:'bottom',draggable:true}).setLngLat(c).addTo(PMAP);
    pMarker.on('dragend',()=>{const ll=pMarker.getLngLat();setPlace(ll.lat,ll.lng,'',false)})}
  else{pMarker.setLngLat(c);PMAP.jumpTo({center:c})}
  setTimeout(()=>PMAP.resize(),50)}
async function setPlace(lat,lng,name,fly=true){await ensureGeo();if(!W)return;const w=whereIs(lat,lng);
  if(!w){W.msg1='Dieser Ort liegt außerhalb von Bonn. Such einen Ort in Bonn.';render1();return}
  const keep=!fly&&W.place;
  if(!W.place)track('ort_gewaehlt',{stadtbezirk:w.b});
  W.place={lat:+lat.toFixed(5),lng:+lng.toFixed(5),...w,name:name||''};W.msg1='';
  if(W.vision){W.vision=null;W.before=null;W.variants=null;W.vi=0}
  if(W.step===1)render1();
  if(!name){const n=await reverse(lat,lng);if(n&&W&&W.place&&W.place.lat===+lat.toFixed(5)){W.place.name=n;if(W.step===1)$('w1-name').textContent=n}}
  if(keep&&navigator.vibrate)navigator.vibrate(10)}
searchBox($('w1-search'),$('w1-q'),$('w1-res'),(lat,lng,name)=>setPlace(lat,lng,name));
$('w1-loc').addEventListener('click',async()=>{W.msg1='Einen Moment, ich suche dich …';render1();const p=await getPos();if(!W)return;
  if(p.error){W.msg1='';render1();notice(p.error+(p.code!=null?` (Code ${p.code}${navigator.standalone||matchMedia('(display-mode: standalone)').matches?', Home-Bildschirm':''})`:''));return}
  await setPlace(p.lat,p.lng,'');if(W&&!W.place){W.msg1='Du bist gerade nicht in Bonn. Such den Ort einfach hier unten.';render1()}});
$('w1-change').addEventListener('click',()=>{W.place=null;W.msg1='';render1();setTimeout(()=>$('w1-q').focus(),100)});
async function onPhoto(e,lib){const f=e.target.files&&e.target.files[0];e.target.value='';if(!f||!W)return;
  const gps=await exifGps(f).catch(()=>null);
  try{W.photo=await loadPhoto(f)}catch(err){W.msg1='Das Foto ließ sich nicht laden. Versuch es nochmal.';render1();track('foto_fehler');return}
  track('foto_hinzugefuegt',{quelle:lib?'mediathek':'kamera'});
  if(W.mode)W.mode=undefined;
  W.vision=null;W.before=null;W.variants=null;W.vi=0;
  if(W.place&&W.step===3){render3();paint();return}
  if(W.place){render1();toast('Foto ist drin');return}
  if(gps){await ensureGeo();if(whereIs(gps.lat,gps.lng)){await setPlace(gps.lat,gps.lng,'');if(W&&W.place){track('ort_aus_foto');toast('Ort aus dem Foto übernommen');return}}}
  W.msg1='Ich suche, wo du bist …';render1();
  const p=await getPos();if(!W)return;
  if(!p.error){await setPlace(p.lat,p.lng,'');if(W&&W.place)return}
  W.msg1='';render1();setTimeout(()=>$('w1-q').focus(),200)}
$('photo-in').addEventListener('change',e=>onPhoto(e,false));
$('photo-lib').addEventListener('change',e=>onPhoto(e,true));
$('w1-next').addEventListener('click',()=>{if(W.place){if(!W.photo){track('ohne_foto_gefragt');return openSheet('nofoto')}return goStep(2)}
  track('weiter_ohne_ort',{mit_foto:!!W.photo});
  W.msg1=W.photo?'Fast geschafft: Wo hast du das Foto gemacht? Such den Ort (Straße, Laden, Platz …) oder zeig ihn auf der Karte.'
    :'Mach am besten zuerst ein Foto vom Ort. Kein Foto zur Hand? Dann such den Ort unten oder zeig ihn auf der Karte.';$('w1-nofoto').open=true;
  render1();$('w1-msg').scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>$('w1-q').focus({preventScroll:true}),350)});
$('nf-go').addEventListener('click',()=>{closeSheets();W.mode='sketch';track('ohne_foto_weiter',{art:'skizze'});goStep(2)});
$('nf-text').addEventListener('click',()=>{closeSheets();W.mode='text';track('ohne_foto_weiter',{art:'nur_text'});goStep(2)});
$('nf-cam').addEventListener('click',()=>closeSheets());
$('w1-nofoto').addEventListener('toggle',()=>{if($('w1-nofoto').open&&W&&!W.photo)track('ohne_foto_aufgeklappt')});
$('w1-map').addEventListener('click',async()=>{const c=MAP&&MAPOK?MAP.getCenter():{lat:50.7353,lng:7.1022};
  await setPlace(c.lat,c.lng,'');if(W&&W.place){W.msg1='Zieh den Pin an die Stelle, an der deine Idee entstehen soll.';render1()}});
// GPS aus den Foto-Daten (JPEG/EXIF), falls das Handy sie mitschickt
async function exifGps(f){if(!/jpe?g/i.test(f.type||'')&&!/\.jpe?g$/i.test(f.name||''))return null;
  const v=new DataView(await f.slice(0,131072).arrayBuffer());if(v.getUint16(0)!==0xFFD8)return null;
  let o=2;while(o+4<v.byteLength){const m=v.getUint16(o),len=v.getUint16(o+2);
    if(m===0xFFE1&&v.getUint32(o+4)===0x45786966){const t=o+10,le=v.getUint16(t)===0x4949;
      const u16=p=>v.getUint16(p,le),u32=p=>v.getUint32(p,le);
      const ifd=p=>{const n=u16(p),r={};for(let k=0;k<n;k++){const e=p+2+k*12;r[u16(e)]={type:u16(e+2),count:u32(e+4),val:e+8}}return r};
      const ifd0=ifd(t+u32(t+4));const g=ifd0[0x8825];if(!g)return null;const gi=ifd(t+u32(g.val));
      const rat=(e)=>{const p=t+u32(e.val);const r=i=>u32(p+i*8)/(u32(p+i*8+4)||1);return r(0)+r(1)/60+r(2)/3600};
      if(!gi[2]||!gi[4])return null;let lat=rat(gi[2]),lng=rat(gi[4]);
      const ch=e=>e?String.fromCharCode(v.getUint8(e.val)):'';if(ch(gi[1])==='S')lat=-lat;if(ch(gi[3])==='W')lng=-lng;
      return isFinite(lat)&&isFinite(lng)&&(lat||lng)?{lat,lng}:null}
    if((m&0xFF00)!==0xFF00)break;o+=2+len}
  return null}
// Kleine Fassung des Fotos für den Begleiter (512 × 384), damit er sieht, was wirklich da ist
function smallPhoto(src){return new Promise(res=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=512;c.height=384;c.getContext('2d').drawImage(im,0,0,512,384);try{res(c.toDataURL('image/jpeg',.7))}catch(e){res(null)}};im.onerror=()=>res(null);im.src=src})}
function loadPhoto(f){return new Promise((res,rej)=>{const url=URL.createObjectURL(f);const im=new Image();
  im.onload=()=>{const c=document.createElement('canvas');c.width=1024;c.height=768;const r=4/3;let sw=im.width,sh=im.height;if(sw/sh>r)sw=sh*r;else sh=sw/r;
    c.getContext('2d').drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,0,0,1024,768);URL.revokeObjectURL(url);
    try{res(c.toDataURL('image/jpeg',.82))}catch(err){rej(err)}};
  im.onerror=rej;im.src=url})}

/* Schritt 2: Wunsch, im Gespräch mit dem Begleiter */
function render2(){
  if(!W.chat.length){W.chat.push({role:'assistant',content:`Du bist bei ${W.place.name||'deinem Ort'} in ${W.place.o}${W.photo?' und hast schon ein Foto':''}. Was stört dich dort, oder was wünschst du dir? Erzähl einfach, gern auch per Mikrofon.`});W.chips=STARTERS}
  drawChat()}
function drawChat(){const last=W.chat.map(m=>!!m.idea).lastIndexOf(true);
  $('log').innerHTML=W.chat.map((m,k)=>{
    let h=`<div class="msg ${m.role==='user'?'me':'bot'}">${esc(m.content)}</div>`;
    if(m.idea&&k===last)h+=W.mode==='text'?`<div class="prop"><small>Deine Idee</small><p>${esc(m.idea.wish)}</p><button class="btn main" data-paint="1">Weiter zum Veröffentlichen</button><small>Etwas ändern? Schreib oder sprich einfach weiter.</small></div>`
      :`<div class="prop"><small>Dein Wunsch fürs Bild</small><p>${esc(m.idea.wish)}</p><button class="btn main" data-paint="1">Bild malen lassen</button><small>Etwas ändern? Schreib oder sprich einfach weiter.</small></div>`;
    return h}).join('')+(W.busy?'<div class="msg bot typing"><i></i><i></i><i></i></div>':'');
  $('cchips').innerHTML=W.busy?'':W.chips.map(c=>`<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  $('w2-skip').hidden=!(W.sent&&!W.idea&&!W.busy);
  $('w2-hint').hidden=W.busy||!W.chips.length||W.sent>2;
  requestAnimationFrame(()=>{$('main').scrollTop=$('main').scrollHeight})}
async function say(text){text=String(text||'').trim();if(!text||!W||W.busy)return;
  W.chat.push({role:'user',content:text.slice(0,600)});W.sent++;W.busy=true;W.chips=[];drawChat();
  try{const msgs=W.chat.map(m=>({role:m.role,content:m.content}));
    const k=msgs.findIndex(m=>m.role==='user');msgs[k]={role:'user',content:`(Ort: ${placeText()}. ${W.photo?'Foto vorhanden':W.mode==='text'?'Kein Foto. Die Person möchte die Idee nur beschreiben, ohne Bild; erwähne kein Malen':'Kein Foto'}.) `+msgs[k].content};
    if(!W.conv)W.conv=uid();
    if(W.photo&&W.photoSmallOf!==W.photo){W.photoSmall=await smallPhoto(W.photo);W.photoSmallOf=W.photo}
    const r=await api.chat(msgs,{conv:W.conv,ortsteil:W.place&&W.place.o||null,foto:!!W.photo,photo:W.photo?W.photoSmall:null});if(!W)return;
    let idea=null;
    if(r.idea){idea={title:String(r.idea.title||'Meine Idee').slice(0,60),wish:String(r.idea.wish||userText()).slice(0,600),summary:String(r.idea.summary||'').slice(0,1200),needs:r.idea.needs||[],who:(r.idea.who||[]).filter(x=>WHO.includes(x)),category:CAT[r.idea.category]?r.idea.category:'',kosten:KOSTEN[r.idea.kosten]?r.idea.kosten:null,folgekosten:typeof r.idea.folgekosten==='boolean'?r.idea.folgekosten:null}}
    W.chat.push({role:'assistant',content:r.reply,idea});W.chips=(r.chips||[]).slice(0,4);
    if(r.place_query){const np=await findPlace(r.place_query);if(!W)return;
      if(np){await setPlace(np.lat,np.lng,np.name);if(W&&W.place)W.chat.push({role:'assistant',content:`📍 Neuer Ort: ${W.place.name||np.name}, ${W.place.o}. Du kannst ihn bei Schritt 1 noch genauer setzen.`})}
      else W.chat.push({role:'assistant',content:'Den Ort habe ich auf der Karte nicht gefunden. Tipp oben auf „1 Ort“ und such ihn dort.'})}
    if(idea){W.idea=idea;W.wish=idea.wish;W.title=idea.title;W.text=idea.summary;W.who=new Set(idea.who);W.needs=idea.needs;W.category=idea.category;W.kosten=idea.kosten;W.folge=idea.folgekosten;
      W.busy=false;drawChat();setTimeout(()=>{if(W&&W.step===2&&W.idea===idea)goStep(3)},1600);return}}
  catch(e){W.chat.push({role:'assistant',content:'Ich bin gerade nicht erreichbar. Du kannst trotzdem direkt weiter zum Bild.'});W.chips=[]}
  W.busy=false;drawChat()}
$('say').addEventListener('submit',e=>{e.preventDefault();const v=$('say-in').value;$('say-in').value='';grow();say(v)});
const grow=()=>{const t=$('say-in');t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight)+'px'};
$('say-in').addEventListener('input',grow);
$('say-in').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('say').requestSubmit()}});
$('cchips').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b)say(b.dataset.c)});
$('log').addEventListener('click',e=>{if(e.target.closest('[data-paint]'))goStep(3)});
$('w2-skip').addEventListener('click',()=>{if(!W.wish)W.wish=userText();goStep(3)});
$('say-mic').addEventListener('click',()=>record($('say-mic'),t=>say(t)));

/* Schritt 3: KI-Bild */
const WAITS=['Die KI malt …','Ich schaue mir den Ort an …','Gleich siehst du es …','Noch ein paar Pinselstriche …','Fast fertig …'];
function render3(){
  if($('w3-wish').value!==W.wish)$('w3-wish').value=W.wish;
  const v=W.vision,cmp=!!(v&&W.before);
  $('v-img').hidden=!v;if(v&&$('v-img').getAttribute('src')!==v)$('v-img').src=v;
  $('vclip').hidden=!cmp;if(cmp&&$('v-before').getAttribute('src')!==W.before)$('v-before').src=W.before;
  $('vcmp').hidden=!cmp;$('v-lbl').hidden=!v;$('v-lbl').textContent=W.photo?'KI-Entwurf':'Freie Skizze, nicht der echte Ort';$('v-lbl').classList.toggle('skizze',!W.photo);
  $('vempty').hidden=!!(v||W.gen);$('vempty').textContent=W.photo?'Hier erscheint gleich dein Ort als KI-Entwurf.':'Hier erscheint gleich dein Bild.';
  if(!v&&W.photo&&!W.gen){$('vempty').style.backgroundImage=`url("${W.photo}")`;$('vempty').classList.add('ph')}else{$('vempty').style.backgroundImage='';$('vempty').classList.remove('ph')}
  $('aiwait').hidden=!W.gen;
  const vs=W.variants||[];$('vvar').hidden=!(vs.length>1&&!W.gen);
  if(vs.length>1){$('vvar-row').innerHTML=vs.map((x,k)=>`<button type="button" class="vv${k===W.vi?' on':''}" data-vi="${k}" aria-pressed="${k===W.vi}"><img src="${esc(x.url)}" alt=""><span>${esc(x.label||'Vorschlag '+(k+1))}</span></button>`).join('');$('vvar-note').textContent=(vs[W.vi]||{}).note||''}
  $('w3-err').hidden=!W.err;$('w3-err').textContent=W.err;
  $('w3-fix').hidden=!W.vision;$('w3-wishbox').hidden=!!W.vision;
  $('w3-real').hidden=!(W.vision&&!W.photo&&!W.gen);$('w3-again').hidden=!W.vision||W.gen;
  w3Btn();
  if(cmp)setCmp(+$('cmpr').value)}
function setCmp(v){$('vclip').style.clipPath=`inset(0 ${100-v}% 0 0)`;$('vhandle').style.left=v+'%'}
/* Vergleich direkt auf dem Bild ziehen (der Regler darunter bleibt) */
function dragCmp(el,range,max,wo){if(!el||el.dataset.drag)return;el.dataset.drag=1;el.classList.add('cmpdrag');let on=false,moved=false;
  const set=e=>{const r=el.getBoundingClientRect();const f=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));range.value=Math.round(f*max);range.dispatchEvent(new Event('input'))};
  el.addEventListener('pointerdown',e=>{if(e.target.closest('button,a')||range.closest('[hidden]'))return;on=true;moved=false;el.setPointerCapture&&el.setPointerCapture(e.pointerId);set(e)});
  el.addEventListener('pointermove',e=>{if(!on)return;moved=true;set(e)});
  const end=()=>{if(on&&moved)track('vergleich_gezogen',{wo});on=false};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)}
$('cmpr').addEventListener('input',e=>setCmp(+e.target.value));dragCmp($('vstage'),$('cmpr'),100,'entwurf');
$('vvar-row').addEventListener('click',e=>{const b=e.target.closest('[data-vi]');if(!b||!W||!W.variants)return;W.vi=+b.dataset.vi;W.vision=W.variants[W.vi].url;track('variante_gewaehlt',{nr:W.vi+1});render3()});
$('w3-wish').addEventListener('input',()=>{W.wish=$('w3-wish').value;if(W.err){W.err=''}render3()});
async function paint(fix){if(!W||W.gen)return;const wish=$('w3-wish').value.trim()||W.wish.trim();
  if(!fix&&wish.length<3){W.err='Beschreib kurz, was auf dem Bild zu sehen sein soll.';render3();return}
  if(!fix)W.wish=wish;W.gen=true;W.err='';render3();
  let k=0;$('aiwait-t').textContent=WAITS[0];$('aiwait-s').textContent=fix?'Das dauert etwa 20 Sekunden.':(W.photo&&!W.before?'Die KI prüft dein Foto und malt drei Vorschläge. Das dauert etwa 40 Sekunden.':'Die KI malt drei Vorschläge. Das dauert etwa 30 Sekunden.');const tick=setInterval(()=>$('aiwait-t').textContent=WAITS[++k%WAITS.length],3500);
  const mine=W,t1=Date.now(),modus=fix?'anpassung':W.photo?'foto':'ohne_foto';
  try{const r=fix?await api.vision({before:W.vision,edit:true,wish:fix,place:placeText(),w:1024,h:768})
      :await api.vision({image:W.photo&&!W.before?W.photo:null,before:W.before,nophoto:!W.photo,wish,place:placeText(),w:1024,h:768});
    if(W!==mine)return;
    if(fix){W.vision=r.after;if(W.variants&&W.variants[W.vi])W.variants[W.vi].url=r.after;$('w3-fb').value='';toast('Bild angepasst')}
    else{api.convEvent(W.conv,'bild');if(r.bereinigt){toast('Zum Schutz haben wir Personen und Autokennzeichen auf deinem Foto unkenntlich gemacht.');track('foto_bereinigt')}W.before=r.before||null;W.variants=Array.isArray(r.variants)&&r.variants.length?r.variants:[{url:r.after,label:'',note:''}];W.vi=0;W.vision=W.variants[0].url;W.paintedWish=wish}
    $('cmpr').value=50;if(navigator.vibrate)navigator.vibrate([20,40,20]);track('bild_erzeugt',{modus,varianten:fix?1:(W.variants||[]).length,aussortiert:r.aussortiert||0,sekunden:Math.round((Date.now()-t1)/1000)})}
  catch(e){track('bild_fehler',{modus});if(W!==mine)return;W.err=e.message||'Das hat nicht geklappt. Versuch es nochmal.'}
  finally{clearInterval(tick);if(W===mine){W.gen=false;if(W.step===3)render3()}}}
$('w3-again').addEventListener('click',()=>{const t=$('w3-fb').value.trim();if(t){W.wish=(W.wish+' '+t).trim();$('w3-wish').value=W.wish;$('w3-fb').value=''}W.err='';paint()});
$('w3-fb').addEventListener('input',w3Btn);
$('w3-fbmic').addEventListener('click',()=>record($('w3-fbmic'),t=>{const a=$('w3-fb');a.value=((a.value.trim()?a.value.trim()+' ':'')+t).slice(0,400);w3Btn()}));
// Ein Hauptknopf, der immer das Naheliegende tut: malen, anpassen oder weiter
function w3Mode(){if(!W)return 'next';if(!W.vision)return 'paint';return $('w3-fb').value.trim().length>=3?'fix':'next'}
function w3Btn(){const m=w3Mode(),b=$('w3-next');b.textContent=m==='paint'?'Bild malen':m==='fix'?'Bild anpassen':'Gefällt mir, weiter';b.disabled=!!(W&&W.gen)}
$('w3-next').addEventListener('click',()=>{const m=w3Mode();if(m==='paint'){W.err='';paint()}else if(m==='fix'){W.err='';paint($('w3-fb').value.trim())}else goStep(4)});
$('w3-mic').addEventListener('click',()=>record($('w3-mic'),t=>{const a=$('w3-wish');a.value=(a.value.trim()?a.value.trim()+' ':'')+t;W.wish=a.value;render3()}));

/* Schritt 4: Teilen */
function render4(){
  $('w4-prev').innerHTML=W.vision?`<img src="${esc(W.vision)}" alt="Dein KI-Entwurf"><span class="kib">${W.photo?'KI-Entwurf':'Freie Skizze'}</span>`
    :'<div class="w4none">Ohne Bild. Du kannst später bei deiner Idee ein Foto nachreichen, dann malt die KI deinen echten Ort.</div>';
  if(!$('w-title').value)$('w-title').value=W.title||'';
  if(!$('w-text').value)$('w-text').value=W.text||'';
  drawWho();drawKosten();$('w-err').textContent=''}
const KOSTEN={bis2000:'bis 2.000 €',bis10000:'2.000 bis 10.000 €',ueber10000:'über 10.000 €',unklar:'weiß nicht'};
const MMB_URL='https://bonn-macht-mit.de/beteiligungen/bonner-mitmachbudget-20252026';
// Grobe Einordnung fürs Bonner Mitmachbudget: höchstens 10.000 €, einmalig, keine dauerhafte Pflege/Personal der Stadt.
function mmbOk(i){const k=i.kosten;if(!k||k==='unklar'||i.folgekosten==null)return null;return (k==='bis2000'||k==='bis10000')&&i.folgekosten===false}
function drawKosten(){const ok=mmbOk({kosten:W.kosten,folgekosten:W.folge});
  $('w-kosten').innerHTML=Object.entries(KOSTEN).map(([k,n])=>`<button class="chip${W.kosten===k?' on':''}" data-k="${k}" aria-pressed="${W.kosten===k}">${W.kosten===k?'✓ ':''}${n}</button>`).join('');
  $('w-folge').checked=W.folge===true;
  $('w-mmb').innerHTML=ok===true?'<b>💶 Mitmachbudget-tauglich.</b> Deine Idee passt grob zu den Regeln des Bonner Mitmachbudgets. Läuft die nächste Runde, kannst du sie dort einreichen.'
    :ok===false?'Fürs Bonner Mitmachbudget ist die Idee wohl zu groß oder braucht dauerhafte Pflege. Ein Bürgerantrag geht trotzdem.'
    :'Schätz grob, was die Umsetzung kosten würde. Ideen bis 10.000 € ohne dauerhafte Pflege passen zum Bonner Mitmachbudget.'}
$('w-kosten').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b||!W)return;W.kosten=W.kosten===b.dataset.k?null:b.dataset.k;if(W.folge==null)W.folge=false;drawKosten()});
$('w-folge').addEventListener('change',()=>{if(!W)return;W.folge=$('w-folge').checked;drawKosten()});
function drawWho(){$('w-who').innerHTML=WHO.map(n=>`<button class="chip${W.who.has(n)?' on':''}" data-n="${n}" aria-pressed="${W.who.has(n)}">${W.who.has(n)?'✓ ':''}${n}</button>`).join('')}
$('w-who').addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;const n=b.dataset.n;W.who.has(n)?W.who.delete(n):W.who.add(n);drawWho()});
$('w-title').addEventListener('input',()=>{if(W)W.title=$('w-title').value});
$('w-text').addEventListener('input',()=>{if(W)W.text=$('w-text').value});
$('w-mic').addEventListener('click',()=>record($('w-mic'),t=>{const a=$('w-text');a.value=((a.value.trim()?a.value.trim()+' ':'')+t).slice(0,1200);W.text=a.value}));
let sending=false;
$('w-send').addEventListener('click',async()=>{if(sending||!W)return;const title=$('w-title').value.trim();
  if(title.length<3){$('w-err').textContent='Gib deiner Idee noch einen Namen (mindestens 3 Zeichen).';$('w-title').focus();return}
  const needs=(W.needs||[]).slice(0,8);
  const idea={id:uid(),title,body:$('w-text').value.trim(),needs,who:[...W.who],category:W.category||catOf(needs,[]),
    lat:W.place.lat,lng:W.place.lng,ortsteil:W.place.o,bezirk:W.place.b,place_name:(W.place.name||'').slice(0,60),photo_url:W.vision?(W.before||null):null,vision_url:W.vision||null,kosten:W.kosten||null,folgekosten:W.kosten?!!W.folge:null};
  sending=true;$('w-send').textContent='Wird veröffentlicht …';$('w-err').textContent='';
  try{await api.add(idea);me.mine.unshift(idea.id);save();openId=idea.id;if(W.aerger){api.aergerZurIdee(W.aerger.id,idea.id).catch(()=>{});track('aerger_zur_idee',{})}api.convEvent(W.conv,'veroeffentlicht',idea.id);
    track('idee_veroeffentlicht',{mit_foto:!!idea.photo_url,art:idea.photo_url?'foto':(idea.vision_url?'skizze':'nur_text'),kategorie:idea.category,kosten:idea.kosten||'keine',mitmachbudget:mmbOk(idea)===true,stadtbezirk:idea.bezirk,zielgruppen:idea.who.length,sekunden:Math.round((Date.now()-W.t0)/1000)});
    $('okprev').innerHTML=W.vision?`<button class="imgshare" data-share="${esc(idea.id)}" data-src="erfolg_bild" aria-label="Bild teilen"><img src="${esc(W.vision)}" alt=""><span class="shpill">${SHIC}Teilen</span></button>`:'';$('ok-share-t').textContent=W.vision?'Mein Bild teilen':'Meine Idee teilen';$('w-title').value='';$('w-text').value='';W=null;
    await loadIdeas();show('ok');confetti()}
  catch(err){$('w-err').textContent='Das hat nicht geklappt. Prüf deine Verbindung und versuch es nochmal.'}
  finally{sending=false;$('w-send').textContent='Idee veröffentlichen'}});
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const c=$('conf');const cols=['#c6f432','#0e6470','#2ec4b6','#ffffff','#5aa9e6'];
  c.innerHTML=Array.from({length:60},(_,i)=>`<i style="left:${Math.random()*100}%;background:${cols[i%5]};animation-delay:${Math.random()*.5}s;animation-duration:${1.2+Math.random()}s"></i>`).join('');setTimeout(()=>c.innerHTML='',2600)}
$('ok-share').addEventListener('click',()=>share(IDEAS.find(i=>i.id===openId),'erfolg'));
document.addEventListener('click',e=>{const b=e.target.closest('[data-share]');if(!b)return;e.preventDefault();e.stopPropagation();share(IDEAS.find(i=>i.id===b.dataset.share),b.dataset.src||'karte')},true);
$('ok-open').addEventListener('click',()=>openIdea(openId));

/* ================= Sprechen: eigene Aufnahme, Text über Mistral (Funktion "sprache") =================
   Einmal tippen startet, "Fertig" oder nochmal tippen beendet. Pausen und Husten brechen nichts ab. */
const CANREC=!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.MediaRecorder);
let REC=null;
const fmt=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
async function record(btn,onText){
  if(REC){if(REC.state==='rec')stopRec(false);return}
  if(!window.isSecureContext){toast('Das Mikrofon geht nur über eine sichere Verbindung.');return}
  if(!CANREC||!LIVE){notice('Die Spracheingabe klappt in diesem Browser nicht. Tipp ins Textfeld und nutz das Mikrofon-Symbol deiner Tastatur.');return}
  let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}
  catch(e){notice(e&&e.name==='NotAllowedError'?'Bitte erlaub der Seite das Mikrofon. Beim iPhone: Einstellungen → Apps → Safari → Mikrofon → „Erlauben“. Danach die Seite neu laden.':'Ich komme gerade nicht an dein Mikrofon.');return}
  const type=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||'';
  let mr;try{mr=new MediaRecorder(stream,type?{mimeType:type}:undefined)}catch(e){stream.getTracks().forEach(t=>t.stop());toast('Aufnehmen klappt in diesem Browser nicht.');return}
  const r={mr,stream,chunks:[],btn,onText,state:'rec',t0:Date.now(),cancel:false};REC=r;
  mr.ondataavailable=e=>{if(e.data&&e.data.size)r.chunks.push(e.data)};
  mr.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());clearInterval(r.timer);
    if(r.cancel){endRec();return}
    const blob=new Blob(r.chunks,{type:(mr.mimeType||type||'audio/mp4')});
    if(blob.size<800||Date.now()-r.t0<700){endRec();toast('Das war zu kurz. Tipp aufs Mikrofon und sprich los.');return}
    r.state='busy';$('rec-s').textContent='Ich schreibe auf, was du gesagt hast …';$('rec-t').textContent='';$('recbar').classList.add('busy');
    const sek=Math.round((Date.now()-r.t0)/1000);
    try{const text=(await api.speech(blob)).trim();endRec();track('sprache_genutzt',{erfolg:!!text,sekunden:sek});if(text)onText(text);else toast('Ich habe nichts verstanden. Nochmal?')}
    catch(e){endRec();track('sprache_genutzt',{erfolg:false,sekunden:sek});notice(e.message||'Das hat nicht geklappt. Tipp es einfach ein.')}};
  mr.start(1000);
  btn.classList.add('rec');$('recbar').hidden=false;$('recbar').classList.remove('busy');$('rec-s').textContent='Ich höre zu und schreibe gleich mit';$('rec-t').textContent='0:00';
  // Pegelanzeige: die Balken bewegen sich mit deiner Stimme
  try{const AC=window.AudioContext||window.webkitAudioContext;const ac=new AC();ac.resume&&ac.resume();const an=ac.createAnalyser();an.fftSize=512;ac.createMediaStreamSource(stream).connect(an);
    const buf=new Uint8Array(an.fftSize),bars=[...document.querySelectorAll('#lvl i')];r.ac=ac;
    const loop=()=>{if(REC!==r||r.state!=='rec'){bars.forEach(b=>b.style.transform='');return}an.getByteTimeDomainData(buf);let m=0;for(const v of buf)m=Math.max(m,Math.abs(v-128));const lv=Math.min(1,m/50);
      bars.forEach((b,k)=>b.style.transform=`scaleY(${(.25+lv*[.6,1,.8,1,.6][k]*(.7+Math.random()*.3)).toFixed(2)})`);requestAnimationFrame(loop)};loop()}catch(e){}
  r.timer=setInterval(()=>{const s=Math.floor((Date.now()-r.t0)/1000);$('rec-t').textContent=fmt(s);if(s>=120)stopRec(false)},500);
  if(navigator.vibrate)navigator.vibrate(15)}
function stopRec(cancel){const r=REC;if(!r)return;if(r.state!=='rec'){if(cancel)endRec();return}r.cancel=cancel;r.state='stopping';try{r.mr.stop()}catch(e){endRec()}}
function endRec(){const r=REC;if(r){r.btn.classList.remove('rec');clearInterval(r.timer);try{r.ac&&r.ac.close()}catch(e){}try{r.stream.getTracks().forEach(t=>t.stop())}catch(e){}}REC=null;$('recbar').hidden=true;$('recbar').classList.remove('busy')}
$('rec-ok').addEventListener('click',()=>stopRec(false));
$('rec-x').addEventListener('click',()=>stopRec(true));

/* Teilen: eigenes Teilen-Fenster mit Bild (für Instagram & Co.) und direkten Wegen (WhatsApp, Facebook, LinkedIn, nebenan.de …).
   Jeder Weg wird gezählt, damit wir sehen, wo Leute am liebsten teilen. */
let SH=null;
function shareText(i){if(!i)return `Hey, kennst du schon „Bau dir dein Viertel“? Da kannst du Ideen für Ecken in Bonn sammeln: Foto machen, erzählen, was dich stört oder was du dir wünschst, und eine KI zeigt dir, wie es aussehen könnte. Schau mal rein und mach mit:`;
  const l=loc(i),own=me.mine.includes(i.id);
  return own?`Hey, schau mal! Ich habe mir überlegt, wie ${l.n?l.n+' in '+l.o:'eine Ecke in '+l.o} schöner werden könnte: „${i.title}“.${i.vision_url?' Die KI hat gemalt, wie das aussehen würde.':''} Wie findest du die Idee? Gib ihr gern ein paar Sterne:`
    :`Hey, schau mal, eine Idee für ${l.o}: „${i.title}“. Wie findest du sie? Gib ihr gern ein paar Sterne:`}
const shareUrl=i=>i?`https://baudirdeinviertel.de/#idee-${i.id}`:'https://baudirdeinviertel.de';
function loadImg(src){return new Promise((ok,no)=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>ok(im);im.onerror=no;im.src=src})}
function wrapText(c,t,x,y,maxW,lh,maxL){const w=t.split(/\s+/);let line='',n=0;
  for(let k=0;k<w.length;k++){const test=line?line+' '+w[k]:w[k];
    if(c.measureText(test).width>maxW&&line){if(n===maxL-1){while(c.measureText(line+' …').width>maxW&&line.includes(' '))line=line.slice(0,line.lastIndexOf(' '));c.fillText(line+' …',x,y+n*lh);return n+1}
      c.fillText(line,x,y+n*lh);n++;line=w[k]}else line=test}
  if(line){c.fillText(line,x,y+n*lh);n++}return n}
function cover(c,im,x,y,w,h){const r=Math.max(w/im.width,h/im.height),iw=im.width*r,ih=im.height*r;c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih);c.restore()}
function pill(c,t,x,y,bg,fg,fs){c.font=`800 ${fs}px -apple-system,Helvetica,Arial,sans-serif`;const w=c.measureText(t).width+fs*1.2,h=fs*1.8;
  c.fillStyle=bg;c.beginPath();c.roundRect(x,y,w,h,h/2);c.fill();c.fillStyle=fg;c.textBaseline='middle';c.fillText(t,x+fs*.6,y+h/2+1);c.textBaseline='alphabetic';return w}
async function shareCard(i,fmt){const W0=1080,H0=fmt==='story'?1920:1350,cv=document.createElement('canvas');cv.width=W0;cv.height=H0;const c=cv.getContext('2d');
  const F='-apple-system,Helvetica,Arial,sans-serif',deep='#0b3c46',neon='#c6f432';
  c.fillStyle=deep;c.fillRect(0,0,W0,H0);
  const ih=fmt==='story'?940:780,top=fmt==='story'?190:0;
  if(fmt==='story'){pill(c,'Bau dir dein Viertel',60,80,neon,deep,40)}
  let vis=null,ph=null;try{if(i&&i.vision_url)vis=await loadImg(i.vision_url)}catch(e){}try{if(i&&i.photo_url&&vis)ph=await loadImg(i.photo_url)}catch(e){}
  if(!i){try{vis=await loadImg('og.jpg')}catch(e){}}
  if(vis){cover(c,vis,0,top,W0,ih);
    if(i&&ph){const pw=330,phh=250,px=40,py=top+40;c.fillStyle='#fff';c.fillRect(px-6,py-6,pw+12,phh+12);cover(c,ph,px,py,pw,phh);pill(c,'Heute',px+12,py+phh-58,'#ffffff',deep,26)}
    if(i)pill(c,i.photo_url?'Mögliche Umsetzung · KI-Entwurf':'Freie KI-Skizze',40,top+ih-90,neon,deep,30)}
  else{const g=c.createLinearGradient(0,top,W0,top+ih);g.addColorStop(0,'#0e6470');g.addColorStop(1,'#12262b');c.fillStyle=g;c.fillRect(0,top,W0,ih);
    c.fillStyle='rgba(198,244,50,.9)';c.font=`900 260px ${F}`;c.fillText('“',60,top+300);c.fillStyle='#fff';c.font=`800 64px ${F}`;wrapText(c,i?(i.body||'Eine Idee aus der Nachbarschaft.'):'',90,top+380,W0-180,80,4)}
  let y=top+ih+70;
  if(i){const l=loc(i);pill(c,l.o,60,y-46,BZ[l.b]||'#2ec4b6','#1d1f24',30);y+=40;
    c.fillStyle='#fff';c.font=`800 ${fmt==='story'?76:66}px ${F}`;y+=wrapText(c,i.title,60,y+44,W0-120,fmt==='story'?88:78,fmt==='story'?4:2)*(fmt==='story'?88:78)+20;
    if(fmt==='story'&&i.body){c.fillStyle='#cfe3e3';c.font=`400 40px ${F}`;y+=wrapText(c,i.body,60,y+40,W0-120,54,3)*54+20}
    c.fillStyle='#cfe3e3';c.font=`500 ${fmt==='story'?44:38}px ${F}`;if(y+40<H0-200)c.fillText('Wie findest du die Idee? Gib ihr Sterne:',60,y+40)}
  else{c.fillStyle='#fff';c.font=`900 84px ${F}`;y+=wrapText(c,'Was fehlt in deinem Viertel?',60,y+60,W0-120,96,2)*96;
    c.fillStyle='#cfe3e3';c.font=`500 40px ${F}`;wrapText(c,'Foto machen, Idee erzählen, die KI zeigt, wie es aussehen könnte.',60,y+50,W0-120,54,2)}
  c.fillStyle=neon;c.fillRect(60,H0-170,W0-120,8);
  c.fillStyle='#fff';c.font=`900 50px ${F}`;c.fillText('Bau dir dein Viertel',60,H0-90);
  c.fillStyle=neon;c.font=`700 40px ${F}`;const u='baudirdeinviertel.de';c.fillText(u,W0-60-c.measureText(u).width,H0-90);
  if(i&&i.photo_credit){c.fillStyle='rgba(255,255,255,.6)';c.font=`400 22px ${F}`;c.fillText(`Foto: ${i.photo_credit}, bearbeitet mit KI`,60,H0-40)}
  return new Promise(ok=>cv.toBlob(b=>ok(b),'image/jpeg',.88))}
const SHI={whatsapp:'W',instagram:'◎',nebenan:'n',facebook:'f',linkedin:'in',telegram:'➤',email:'@',link:'🔗'};
const CH=[['whatsapp','WhatsApp'],['instagram','Instagram'],['nebenan','nebenan.de'],['facebook','Facebook'],['linkedin','LinkedIn'],['telegram','Telegram'],['email','E-Mail'],['link','Link kopieren']];
async function openShare(i,src){SH={i,fmt:'post',blob:null};$('sh-t').textContent=i?'Idee teilen':'App weiterempfehlen';
  $('sh-grid').innerHTML=CH.map(([k,n])=>`<button class="sh-b" data-ch="${k}"><span class="sh-i sh-${k}" aria-hidden="true">${SHI[k]}</span>${n}</button>`).join('');
  document.querySelectorAll('#sh-fmt [data-f]').forEach(b=>b.classList.toggle('on',b.dataset.f==='post'));
  openSheet('teilen');track('teilen_geoeffnet',{was:i?'idee':'app',eigene:!!(i&&me.mine.includes(i.id)),quelle:src||(i?'detail':'app')});renderShare()}
async function renderShare(){const s=SH;$('sh-prev').innerHTML='<p class="note">Bild wird erstellt …</p>';
  try{const b=await shareCard(s.i,s.fmt);if(SH!==s)return;s.blob=b;const u=URL.createObjectURL(b);$('sh-prev').innerHTML=`<img src="${u}" alt="Vorschau des Bildes zum Teilen" class="${s.fmt}">`}
  catch(e){$('sh-prev').innerHTML='<p class="note">Das Bild konnte nicht erstellt werden. Teilen per Link geht trotzdem.</p>'}}
$('sh-fmt').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b||!SH||SH.fmt===b.dataset.f)return;SH.fmt=b.dataset.f;
  document.querySelectorAll('#sh-fmt [data-f]').forEach(x=>x.classList.toggle('on',x===b));renderShare()});
function shared(kanal){if(!SH)return;const i=SH.i;track(i?'idee_geteilt':'app_empfohlen',{kanal,format:SH.fmt,eigene:!!(i&&me.mine.includes(i.id))});if(i&&cur==='ok')setTimeout(()=>openIdea(i.id),600)}
async function shareImage(kanal){const s=SH;if(!s||!s.blob){toast('Bild wird noch erstellt …');return}
  const f=new File([s.blob],s.i?'idee-bau-dir-dein-viertel.jpg':'bau-dir-dein-viertel.jpg',{type:'image/jpeg'});
  const text=shareText(s.i)+'\n'+shareUrl(s.i);
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],text});shared(kanal);return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(s.blob);a.download=f.name;document.body.appendChild(a);a.click();a.remove();
  try{await navigator.clipboard.writeText(text)}catch(e){}
  toast('Bild gespeichert und Text kopiert. Jetzt in der App hochladen und Text einfügen.',4200);shared(kanal)}
$('sh-img').addEventListener('click',()=>shareImage('bild'));
$('sh-grid').addEventListener('click',async e=>{const b=e.target.closest('[data-ch]');if(!b||!SH)return;const k=b.dataset.ch,i=SH.i,url=shareUrl(i),txt=shareText(i),both=txt+'\n'+url,E=encodeURIComponent;
  const open=u=>window.open(u,'_blank','noopener');
  if(k==='instagram'){if(SH.fmt!=='story'){SH.fmt='story';document.querySelectorAll('#sh-fmt [data-f]').forEach(x=>x.classList.toggle('on',x.dataset.f==='story'));await renderShare()}return shareImage('instagram')}
  if(k==='whatsapp'){open('https://wa.me/?text='+E(both));return shared(k)}
  if(k==='facebook'){open('https://www.facebook.com/sharer/sharer.php?u='+E(url));return shared(k)}
  if(k==='linkedin'){open('https://www.linkedin.com/sharing/share-offsite/?url='+E(url));return shared(k)}
  if(k==='telegram'){open('https://t.me/share/url?url='+E(url)+'&text='+E(txt));return shared(k)}
  if(k==='email'){location.href='mailto:?subject='+E(i?'Idee für '+loc(i).o+': '+i.title:'Bau dir dein Viertel')+'&body='+E(both);return shared(k)}
  if(k==='nebenan'){try{await navigator.clipboard.writeText(both)}catch(e){}toast('Text kopiert. Bei nebenan.de einen Beitrag anlegen und einfügen, gern mit dem Bild.',4500);open('https://nebenan.de/');return shared(k)}
  if(k==='link'){try{await navigator.clipboard.writeText(both);toast('Text mit Link kopiert')}catch(e){toast(url)}return shared(k)}});
function share(i,src){if(!i)return;openShare(i,src)}

/* ================= Foto nachreichen und weitere Entwürfe (Entwurf-Studio) ================= */
async function rpc(name,body){const r=await fetch(`${U}/rest/v1/rpc/${name}`,{method:'POST',headers:H(),body:JSON.stringify({p_device:me.device,...(body||{})})});
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){}
  if(!r.ok)throw new Error(j&&j.message&&!/^(nicht erlaubt|ungültig)/.test(j.message)?j.message:'Das hat nicht geklappt. Versuch es nochmal.');return j}
const ideaWish=i=>[i.title,i.body].filter(Boolean).join('. ');
const placeOf=i=>{const l=loc(i);return (l.n?l.n+', ':'')+'Bonn-'+l.o};
let S=null;
function openStudio(i,mode,photo){S={i,mode,photo:photo||null,before:mode==='entwurf'?i.photo_url:null,variants:null,vi:0,busy:false,err:'',wish:'',edits:[]};
  $('st-wish').value=mode==='foto'?ideaWish(i).slice(0,300):'';$('st-r').value=50;drawStudio();openSheet('studio');track('studio_geoeffnet',{modus:mode})}
function drawStudio(){if(!S)return;const v=S.variants&&S.variants[S.vi],bef=S.before||S.photo;
  $('st-t').textContent=S.mode==='foto'?'📸 Foto nachreichen':'🎨 Eigener Entwurf';
  $('st-lead').textContent=v?'Such dir einen Vorschlag aus. Wenn noch etwas nicht passt, schreib es unten hin.':S.mode==='foto'?'Prüf kurz den Wunsch. Die KI malt dann drei Vorschläge in dein Foto, du suchst dir einen aus.':'Was würdest du hier anders machen? Die KI malt drei Vorschläge auf das echte Foto. Deinen Favoriten zeigen wir bei der Idee, andere können ihn mit ♥ unterstützen.';
  $('st-img').src=v?v.url:bef;
  $('st-clip').hidden=!v;$('st-handle').hidden=!v;$('st-cmp').hidden=!v;if(v){if($('st-before').getAttribute('src')!==bef)$('st-before').src=bef;stCmp(+$('st-r').value)}
  const vs=S.variants||[];$('st-var').hidden=vs.length<2;$('st-var').innerHTML=vs.map((x,k)=>`<button type="button" class="vv${k===S.vi?' on':''}" data-si="${k}" aria-pressed="${k===S.vi}"><img src="${esc(x.url)}" alt=""><span>${esc(x.label||'Vorschlag '+(k+1))}</span></button>`).join('');
  $('st-wl').textContent=v?'Etwas ändern? (freiwillig)':S.mode==='foto'?'Das wünscht sich die Idee (du kannst es anpassen)':'Was soll auf deinem Entwurf zu sehen sein?';
  $('st-wish').placeholder=v?'z. B. mehr Bäume, der Brunnen in die Mitte':'z. B. eine kleine Markthalle mit Brunnen davor';
  $('st-wait').hidden=!S.busy;$('st-err').textContent=S.err||'';
  $('st-go').textContent=v?'Mit Änderung neu malen':'3 Vorschläge malen';$('st-go').className='btn '+(v?'sec':'main');$('st-go').disabled=S.busy;
  $('st-pub').hidden=!v;$('st-pub').disabled=S.busy;$('st-pub').textContent=S.mode==='foto'?'Übernehmen':'Veröffentlichen'}
function stCmp(v){$('st-clip').style.clipPath=`inset(0 ${100-v}% 0 0)`;$('st-handle').style.left=v+'%'}
$('st-r').addEventListener('input',e=>stCmp(+e.target.value));dragCmp($('st-stage'),$('st-r'),100,'studio');
$('st-var').addEventListener('click',e=>{const b=e.target.closest('[data-si]');if(!b||!S)return;S.vi=+b.dataset.si;track('variante_gewaehlt',{nr:S.vi+1,wo:'studio'});drawStudio()});
$('st-x').addEventListener('click',()=>{if(S&&S.variants&&!confirm('Abbrechen? Die Vorschläge gehen dann verloren.'))return;S=null;closeSheets()});
$('st-go').addEventListener('click',async()=>{if(!S||S.busy)return;const t=$('st-wish').value.trim(),v=S.variants&&S.variants[S.vi],mine=S;
  if(t.length<3){S.err=v?'Schreib kurz, was anders sein soll.':'Beschreib kurz, was auf dem Entwurf zu sehen sein soll.';drawStudio();return}
  S.busy=true;S.err='';drawStudio();const t1=Date.now(),modus=v?'anpassung':S.mode==='foto'?'foto_nachgereicht':'weiterer_entwurf';
  let k=0;$('st-wait-t').textContent=WAITS[0];const tick=setInterval(()=>$('st-wait-t').textContent=WAITS[++k%WAITS.length],3500);
  try{const wish=S.mode==='entwurf'&&!v?`${ideaWish(S.i)}. Dazu: ${t}`:t;
    const r=v?await api.vision({before:v.url,edit:true,wish:t,place:placeOf(S.i),w:1024,h:768})
      :await api.vision({image:S.before?null:S.photo,before:S.before,wish,place:placeOf(S.i),w:1024,h:768});
    if(S!==mine)return;
    if(v){v.url=r.after;S.edits.push(t)}
    else{if(!r.before)throw new Error('Das Foto konnte nicht verwendet werden. Versuch es mit einem anderen.');
      if(r.bereinigt)toast('Zum Schutz haben wir Personen und Autokennzeichen auf deinem Foto unkenntlich gemacht.');
      S.before=r.before;S.variants=Array.isArray(r.variants)&&r.variants.length?r.variants:[{url:r.after}];S.vi=0;S.wish=t}
    $('st-wish').value='';$('st-r').value=50;if(navigator.vibrate)navigator.vibrate([20,40,20]);
    track('bild_erzeugt',{modus,varianten:v?1:S.variants.length,sekunden:Math.round((Date.now()-t1)/1000)})}
  catch(x){track('bild_fehler',{modus});if(S===mine)S.err=x.message||'Das hat nicht geklappt. Versuch es nochmal.'}
  finally{clearInterval(tick);if(S===mine){S.busy=false;drawStudio()}}});
$('st-pub').addEventListener('click',async()=>{if(!S||S.busy)return;const v=S.variants&&S.variants[S.vi];if(!v)return;const i=S.i,mine=S;S.busy=true;S.err='';drawStudio();
  try{if(S.mode==='foto'){const own=me.mine.includes(i.id);
      if(own)await api.setImages(i.id,S.before,v.url);else{await rpc('set_idea_images_nachbar',{p_id:i.id,p_photo:S.before,p_vision:v.url});(me.fotos=me.fotos||[]).push(i.id);save()}
      track('foto_nachgereicht',{von:own?'person':'nachbarschaft',tage_spaeter:Math.round((Date.now()-new Date(i.created_at||Date.now()))/864e5),aenderungen:S.edits.length});
      toast(own?'Foto ist drin, die Idee zeigt jetzt deinen echten Ort':'Danke! Dein Foto zeigt jetzt allen, wo die Idee hingehört.',3500)}
    else{const wunsch=[S.wish,...S.edits].join(' · ').slice(0,300);const id=await rpc('add_entwurf',{p_id:i.id,p_vision:v.url,p_wunsch:wunsch});
      (me.entw=me.entw||[]).push(id);ENTSEL=id;save();track('entwurf_veroeffentlicht',{aenderungen:S.edits.length});toast('Danke! Dein Entwurf ist jetzt bei der Idee zu sehen.',3500)}
    S=null;closeSheets();await refreshDetail(i.id)}
  catch(x){if(S===mine){S.busy=false;S.err=x.message||'Das hat nicht geklappt.';drawStudio()}}});
async function latePhoto(e){const f=e.target.files&&e.target.files[0];e.target.value='';const i=IDEAS.find(x=>x.id===openId);if(!f||!i)return;
  try{openStudio(i,'foto',await loadPhoto(f))}catch(x){const err=$('d-lateerr');if(err)err.textContent=x.message||'Das Foto konnte nicht gelesen werden.'}}
async function refreshDetail(id){await loadIdeas();const f=IDEAS.find(x=>x.id===id);if(f&&cur==='idee'&&openId===id){const y=$('main').scrollTop;renderDetail(f);loadComments(id);$('main').scrollTop=y}}

/* Entwürfe zur Idee: Galerie, Favoriten, Hauptbild */
let ENT={},ENTSEL=null,DVIS=null;
const ddk=t=>new Date(t).toLocaleDateString('de-DE',{day:'numeric',month:'short'});
const pateMine=i=>!!i.pate&&(me.paten||[]).includes(i.id);
const darf=i=>me.mine.includes(i.id)||pateMine(i);
async function loadEnt(i){if(!$('d-ent'))return;let l=[];try{l=await rest(`entwuerfe_public?idea_id=eq.${encodeURIComponent(i.id)}&order=created_at.asc`)}catch(e){}
  if(openId!==i.id)return;ENT[i.id]=l||[];drawEnt(i)}
function showVis(i,url){DVIS=url&&url!==i.vision_url?url:null;const dv=$('dv'),sv=$('dbig')&&$('dbig').querySelector('svg');if(dv&&sv)sv.innerHTML=sceneSVG(DVIS?{...i,vision_url:DVIS}:i,{cmp:+dv.value,key:'dv'})}
function drawEnt(i){const el=$('d-ent');if(!el)return;const l=ENT[i.id]||[],mgr=darf(i);
  const add='<button class="btn sec entadd" id="d-entadd">🎨 Eigenen Entwurf machen</button>';
  if(l.length<2){el.innerHTML=`<div class="entbox solo"><p class="note" style="margin:0 0 8px">Andere Idee für diesen Ort? Mach deinen eigenen Entwurf auf demselben Foto.</p>${add}</div>`;$('d-entadd').addEventListener('click',()=>openStudio(i,'entwurf'));return}
  const sel=l.find(e=>e.id===ENTSEL)||l.find(e=>e.haupt)||l[0],fav=!!(me.efav||{})[sel.id];
  el.innerHTML=`<div class="entbox"><h3>🎨 ${l.length} Entwürfe</h3><p class="note" style="margin:0 0 8px">Tipp einen an, dann siehst du ihn oben. Mit ♥ unterstützt du deinen Favoriten.${i.haupt_fest?'':' Der Entwurf mit den meisten Herzen wird automatisch das Hauptbild.'}</p>
   <div class="entrow">${l.map((e,k)=>`<button class="ent${e.id===sel.id?' on':''}" data-ent="${esc(e.id)}" aria-pressed="${e.id===sel.id}"><img src="${esc(e.vision_url)}" alt="Entwurf ${k+1}">${e.haupt?'<b class="enthb">Hauptbild</b>':''}<span>♥ ${e.favs}</span></button>`).join('')}</div>
   <p class="entw">${sel.wunsch?`„${esc(sel.wunsch)}“`:sel.erster?'Der erste Entwurf zum Foto':''} <small>${ddk(Date.parse(sel.created_at))}</small></p>
   <div class="entact"><button class="btn ${fav?'main':'sec'}" id="d-efav">${fav?'♥ Dein Favorit':'♡ Favorit'}</button>${mgr&&!sel.haupt?'<button class="btn sec" id="d-ehaupt">⭐ Als Hauptbild</button>':''}</div>
   ${mgr&&!sel.erster?'<button class="link" id="d-eweg">Diesen Entwurf entfernen</button>':''}${add}</div>`;
  showVis(i,sel.vision_url);
  el.querySelector('.entrow').addEventListener('click',e=>{const b=e.target.closest('[data-ent]');if(!b)return;ENTSEL=b.dataset.ent;track('entwurf_angesehen',{});drawEnt(i)});
  $('d-entadd').addEventListener('click',()=>openStudio(i,'entwurf'));
  $('d-efav').addEventListener('click',async()=>{const on=!fav;me.efav=me.efav||{};try{await rpc('fav_entwurf',{p_entwurf:sel.id,p_an:on});if(on)me.efav[sel.id]=1;else delete me.efav[sel.id];save();track('entwurf_favorit',{an:on});await refreshDetail(i.id)}catch(x){toast(x.message,3500)}});
  const h=$('d-ehaupt');if(h)h.addEventListener('click',async()=>{try{await rpc('set_haupt',{p_entwurf:sel.id});track('hauptbild_festgelegt',{wer:me.mine.includes(i.id)?'person':'pate'});toast('Das ist jetzt das Hauptbild.');await refreshDetail(i.id)}catch(x){toast(x.message,3500)}});
  const w=$('d-eweg');if(w)w.addEventListener('click',async()=>{if(!confirm('Diesen Entwurf entfernen? Er ist dann für alle weg.'))return;try{await rpc('entwurf_entfernen',{p_entwurf:sel.id});ENTSEL=null;track('entwurf_entfernt',{});toast('Entwurf entfernt');await refreshDetail(i.id)}catch(x){toast(x.message,3500)}})}

/* Verlauf: was wann dazukam, ohne Namen */
const LOGT={foto:'📸 Foto ergänzt',foto_nachbar:'📸 Foto aus der Nachbarschaft',entwurf:'🎨 Neuer Entwurf',entwurf_entfernt:'🗑️ Ein Entwurf wurde entfernt',haupt_auto:'⭐ Neues Hauptbild: der Entwurf mit den meisten Herzen',haupt_fest:'⭐ Hauptbild festgelegt',foto_entfernt:'↩️ Foto aus der Nachbarschaft zurückgenommen',pate:'🤝 Jemand kümmert sich jetzt um die Idee',pate_ende:'🤝 Betreuung beendet'};
async function loadLog(i){if(!$('d-log'))return;let l=[];try{l=await rest(`idea_log_public?idea_id=eq.${encodeURIComponent(i.id)}&order=created_at.asc`)}catch(e){return}
  const el=$('d-log');if(openId!==i.id||!el||!l||!l.length)return;
  el.innerHTML=`<details class="vlog"${l.length<=4?' open':''}><summary>Verlauf <small>${l.length}</small></summary><ul>${l.map(x=>`<li><span>${ddk(Date.parse(x.created_at))}</span>${LOGT[x.art]||'🛠️ Vom Projektteam angepasst'}</li>`).join('')}</ul></details>`}
$('late-cam').addEventListener('change',latePhoto);$('late-lib').addEventListener('change',latePhoto);

/* ================= Bürgerantrag (§ 24 GO NRW) ================= */
const ANTRAG_FORM='https://formulare.bonn.de/metaform/Form-Solutions/sid/assistant/61e67f2ef5d43b481498169f';
const ANTRAG_INFO='https://www.bonn.de/vv/produkte/buergerantrag-anregungen-und-beschwerden-gemaess-24-gemeindeordnung-nrw.php';
function rvBox(i,own){if(!own||!i.foto_nachbar||!i.photo_at||(me.fotoOk||{})[i.id])return '';const bis=Date.parse(i.photo_at)+14*day;if(Date.now()>bis)return '';
  return `<div class="box rvbox"><h3 style="margin-top:0">📸 Neues Foto aus der Nachbarschaft</h3><p style="margin:0 0 4px">Jemand hat ein Foto von deinem Ort beigesteuert, und die KI hat deine Idee hineingemalt. Passt das?</p><p class="note" style="margin:0">Bis ${ddk(bis)} kannst du es wieder entfernen. Sagst du nichts, bleibt es.</p><div class="row"><button class="btn sec" id="d-fweg">Foto entfernen</button><button class="btn main" id="d-fok">Passt, danke!</button></div></div>`}
function pateBox(i,own,pm){if(i.example||own)return '';
  if(pm)return `<div class="box patebox"><h3 style="margin-top:0">🤝 Du kümmerst dich um diese Idee</h3><p style="margin:0 0 6px">Du kannst das Hauptbild festlegen, Entwürfe entfernen und die Idee als Bürgerantrag einreichen. Kommt die Person zurück, die sie eingereicht hat, hat sie wieder Vorrang.</p><button class="link" id="d-pend">Nicht mehr kümmern</button></div>`;
  if(!i.verwaist)return '';
  return `<div class="box patebox"><h3 style="margin-top:0">🤝 Magst du dich um diese Idee kümmern?</h3><p style="margin:0 0 8px">Wer sie eingereicht hat, war seit über 30 Tagen nicht mehr da. Als Pate oder Patin legst du das Hauptbild fest, kümmerst dich um Entwürfe und kannst die Idee als Bürgerantrag einreichen. Kommt die Person zurück, hat sie wieder Vorrang.</p><label class="vh" for="d-pname">Dein Vorname (freiwillig)</label><input class="t" id="d-pname" maxlength="30" placeholder="Vorname (freiwillig, wird angezeigt)"><button class="btn main" id="d-pate" style="margin-top:8px;width:100%">Ich kümmere mich</button></div>`}
function bindRvPate(i){
  const ok=$('d-fok');if(ok)ok.addEventListener('click',()=>{(me.fotoOk=me.fotoOk||{})[i.id]=1;save();track('nachbarfoto_bestaetigt',{});renderDetail(i);loadComments(i.id);toast('Schön! Das Foto bleibt.')});
  const fw=$('d-fweg');if(fw)fw.addEventListener('click',async()=>{if(!confirm('Foto und Entwurf aus der Nachbarschaft entfernen? Dann ist wieder Platz für ein neues Foto.'))return;try{await rpc('nachbar_foto_entfernen',{p_id:i.id});track('nachbarfoto_entfernt',{});toast('Foto entfernt');await refreshDetail(i.id)}catch(x){toast(x.message,4000)}});
  const pt=$('d-pate');if(pt)pt.addEventListener('click',async()=>{try{await rpc('pate_werden',{p_id:i.id,p_name:$('d-pname').value.trim()||null});(me.paten=me.paten||[]).push(i.id);save();track('pate_geworden',{});toast('Danke, dass du dich kümmerst! Neues zur Idee siehst du unter „Meine“.',4000);await refreshDetail(i.id)}catch(x){toast(x.message,4000)}});
  const pe=$('d-pend');if(pe)pe.addEventListener('click',async()=>{if(!confirm('Nicht mehr um diese Idee kümmern?'))return;try{await rpc('pate_beenden',{p_id:i.id});me.paten=(me.paten||[]).filter(x=>x!==i.id);save();track('pate_beendet',{});await refreshDetail(i.id)}catch(x){toast(x.message,4000)}})}
function mmbBox(i,own){if(i.example)return '';const ok=mmbOk(i);if(!own&&!ok)return '';
  const c=(v,t)=>`<li class="${v===true?'y':v===false?'n':'q'}">${v===true?'✓':v===false?'✗':'?'} ${t}</li>`;
  const k=i.kosten,kOk=k==='bis2000'||k==='bis10000'?true:k==='ueber10000'?false:null;
  return `<div class="box mmbox"><h3>💶 Bonner Mitmachbudget</h3>
   <p class="note" style="margin:0 0 6px">Die Stadt Bonn gibt Geld für kleine Projekte in den Stadtbezirken. Bürgerinnen und Bürger schlagen vor und stimmen ab. ${ok?'Diese Idee passt grob zu den Regeln.':own?'So passt deine Idee zu den Regeln:':''}</p>
   <ul class="mmbl">${c(kOk,`Höchstens 10.000 € ${k?`<small>(geschätzt: ${esc(KOSTEN[k]||'')})</small>`:''}`)}${c(i.folgekosten==null?null:!i.folgekosten,'Einmalig, keine dauerhafte Pflege oder Personal der Stadt')}${c(true,'Klar an einem Ort im Stadtbezirk '+esc(loc(i).b))}${c(null,'Nützt der Allgemeinheit: entscheiden die Prüfung und die Abstimmung')}</ul>
   ${own?`<p class="f" style="margin:10px 0 4px">Grobe Kosten</p><div class="chips" id="d-kosten">${Object.entries(KOSTEN).map(([kk,n])=>`<button class="chip${k===kk?' on':''}" data-k="${kk}">${k===kk?'✓ ':''}${n}</button>`).join('')}</div>
   <label class="chk"><input type="checkbox" id="d-folge"${i.folgekosten?' checked':''}> Braucht dauerhafte Pflege oder Personal der Stadt</label>
   ${ok?'<button class="btn sec" id="d-mmbcopy">Text fürs Mitmachbudget kopieren</button>':''}`:''}
   <p class="note" style="margin:8px 0 0">Die nächste Runde ist noch nicht angekündigt, die letzte Einreichphase war im Sommer 2025. Unsere Einschätzung ist grob, prüfen tut am Ende die Stadt. <a href="${MMB_URL}" target="_blank" rel="noopener">Mehr zum Mitmachbudget</a></p></div>`}
function mmbText(i){const l=loc(i);return `Vorschlag fürs Bonner Mitmachbudget: ${i.title}

Ort: ${(l.n?l.n+', ':'')}Bonn-${l.o} (Stadtbezirk ${l.b})
${i.body?'\nWorum es geht: '+i.body+'\n':''}${(i.who||[]).length?'\nWer davon profitiert: '+i.who.join(', ')+'\n':''}
Grobe Kosten: ${KOSTEN[i.kosten]||'noch offen'}, einmalig, ohne dauerhafte Pflege.

Idee mit Bild und Unterstützung aus der Nachbarschaft: https://baudirdeinviertel.de/#idee-${i.id}`}
function bindMmb(i){const dk=$('d-kosten');if(!dk)return;
  const upd=async(k,f)=>{try{await api.setKosten(i.id,k,f);i.kosten=k;i.folgekosten=f;track('kosten_geaendert',{kosten:k||'keine',mitmachbudget:mmbOk(i)===true});renderDetail(i)}catch(e){toast('Das hat nicht geklappt. Versuch es nochmal.')}};
  dk.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)upd(i.kosten===b.dataset.k?null:b.dataset.k,i.kosten===b.dataset.k?null:!!i.folgekosten)});
  $('d-folge').addEventListener('change',e=>upd(i.kosten||'unklar',e.target.checked));
  const cp=$('d-mmbcopy');if(cp)cp.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(mmbText(i));toast('Text kopiert');track('mitmachbudget_text_kopiert')}catch(e){toast('Kopieren ging nicht')}})}
function antragText(i){const l=loc(i),url=`https://baudirdeinviertel.de/#idee-${i.id}`;
  const wo=(l.n?l.n+', ':'')+'Bonn-'+l.o;
  return `Bürger*innenantrag nach § 24 GO NRW: ${i.title}

Sehr geehrte Damen und Herren,

ich beantrage, dass die Bezirksvertretung ${l.b} prüft, wie folgende Idee umgesetzt werden kann:

${i.title}
Ort: ${wo}
${i.body?'\nWorum es geht: '+i.body+'\n':''}${(i.needs||[]).length?'Was dort heute fehlt: '+i.needs.join(', ')+'\n':''}${(i.who||[]).length?'Für wen: '+i.who.join(', ')+'\n':''}
Die Idee ist öffentlich auf baudirdeinviertel.de zu sehen${i.ratings?` und wurde dort bisher von ${i.ratings} ${i.ratings===1?'Person':'Personen'} bewertet (im Schnitt ${(+i.stars).toFixed(1).replace('.',',')} von 5 Sternen)`:''}. Dort gibt es auch ein KI-Bild, das zeigt, wie der Ort aussehen könnte. Es ist eine Anregung, keine Planung:
${url}

Mit freundlichen Grüßen
[Dein Vor- und Nachname]
[Deine Anschrift]`}
function openAntrag(i){const l=loc(i);track('antrag_geoeffnet',{eingereicht:!!i.antrag_at,bewertungen:i.ratings||0});
  const body=$('an-body');body.className='antrag';
  if(i.antrag_at){body.innerHTML=`<p class="done">✓ Eingereicht am ${new Date(i.antrag_at).toLocaleDateString('de-DE')}</p>
    <h4>Was ist bei der Beratung herausgekommen?</h4>
    <textarea id="an-res" maxlength="400" placeholder="z. B. Die Bezirksvertretung hat zugestimmt und die Verwaltung beauftragt, das zu prüfen.">${esc(i.antrag_result||'')}</textarea>
    <p class="note">Wird öffentlich bei der Idee angezeigt. Keine Namen anderer Personen.</p>
    <p class="err" id="an-err"></p>
    <button class="btn main" id="an-save">Speichern</button>
    <button class="btn ghost" id="an-undo">Vermerk „eingereicht“ zurücknehmen</button>`;
    $('an-save').onclick=async()=>{try{await api.setAntragResult(i.id,$('an-res').value);i.antrag_result=$('an-res').value.trim()||null;track('antrag_ergebnis_eingetragen');closeSheets();renderDetail(i);toast('Gespeichert, danke!')}catch(e){$('an-err').textContent='Das hat nicht geklappt. Versuch es nochmal.'}};
    $('an-undo').onclick=async()=>{try{await api.markAntrag(i.id,false);i.antrag_at=null;i.antrag_result=null;closeSheets();renderDetail(i)}catch(e){$('an-err').textContent='Das hat nicht geklappt.'}};
    openSheet('antrag');return}
  body.innerHTML=`<p class="lead" style="margin-top:0">Mit einem Bürgerantrag bringst du deine Idee offiziell in die Bonner Politik. So läuft es:</p>
    <ol>
      <li><b>Wer darf:</b> alle, die seit mindestens drei Monaten in Bonn wohnen. Es kostet nichts.</li>
      <li><b>Wer berät:</b> Bei einer Idee für einen Ort meist die <b>Bezirksvertretung ${esc(l.b)}</b>, in einer öffentlichen Sitzung. Die Stadt leitet den Antrag an das zuständige Gremium weiter.</li>
      <li><b>Wann:</b> Geht er mindestens 21 Tage vor einer Sitzung ein, kommt er in die nächste, sonst meist rund einen Monat später.</li>
      <li><b>Du darfst ihn in der Sitzung kurz vorstellen</b>, musst aber nicht.</li>
    </ol>
    ${i.photo_url?'':'<p class="warn"><b>Hinweis:</b> Deine Idee hat kein echtes Foto, das Bild ist nur eine Skizze. Für einen Antrag ist ein Foto vom Ort viel überzeugender. Leg es als Anhang dazu, wenn du kannst.</p>'}
    <p class="warn"><b>Ehrlich gesagt:</b> Beraten heißt nicht umgesetzt. Die Politik kann zustimmen, ablehnen oder den Antrag weitergeben. Er wird ohne deinen Namen im Ratsinformationssystem der Stadt veröffentlicht.${(i.ratings||0)<5?' <br><b>Tipp:</b> Teil deine Idee vorher mit Nachbarn. Mit mehr Unterstützung hat sie mehr Gewicht.':''}</p>
    <h4>1. Text übernehmen</h4>
    <textarea id="an-text" aria-label="Text für den Bürgerantrag">${esc(antragText(i))}</textarea>
    <button class="btn sec" id="an-copy">Text kopieren</button>
    <h4>2. Bei der Stadt Bonn einreichen</h4>
    <a class="btn main" id="an-form" href="${ANTRAG_FORM}" target="_blank" rel="noopener">Zum Online-Formular der Stadt</a>
    <p class="note">Dort gibst du Name und Anschrift an. Die gehen nur an die Stadt, nicht an uns. ${i.vision_url?`Das KI-Bild kannst du als Anhang dazulegen: <a href="${esc(i.vision_url)}" target="_blank" rel="noopener">KI-Bild öffnen</a> und speichern.`:''} Statt des Formulars geht auch eine E-Mail oder ein Brief, siehe <a href="${ANTRAG_INFO}" target="_blank" rel="noopener">Infos der Stadt Bonn</a>.</p>
    <h4>3. Hier vermerken</h4>
    <p class="note" style="margin-top:0">Dann sehen alle, dass deine Idee bei der Stadt liegt, und du kannst später das Ergebnis eintragen.</p>
    <p class="err" id="an-err"></p>
    <button class="btn main" id="an-done">Ich habe den Antrag eingereicht</button>`;
  $('an-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('an-text').value);toast('Text kopiert');track('antrag_text_kopiert')}catch(e){$('an-text').select();toast('Markier den Text und kopier ihn')}};
  $('an-form').onclick=()=>track('antrag_formular_geoeffnet');
  $('an-done').onclick=async()=>{try{const t=await api.markAntrag(i.id,true);i.antrag_at=t||new Date().toISOString();track('antrag_eingereicht',{stadtbezirk:l.b,bewertungen:i.ratings||0});closeSheets();renderDetail(i);toast('Super! Jetzt sehen alle, dass deine Idee bei der Stadt liegt.')}
    catch(e){$('an-err').textContent='Das hat nicht geklappt. Geht nur auf dem Gerät, mit dem du die Idee veröffentlicht hast.'}};
  openSheet('antrag')}

/* ================= Board ================= */
function card(i){const l=loc(i);
  return `<article class="idea"><button data-open="${esc(i.id)}" style="display:block;width:100%;text-align:left"><div class="mini">${mini(i,'c'+i.id,me.photos[i.id])}${i.vision_url?'<span class="kib">KI-Entwurf</span>':''}</div><h3>${esc(i.title)}</h3>
  <div class="meta">${i.geloest_at?'<span class="okb">✅ Gelöst</span>':''}${isNew(i)?'<span class="newb">Neu</span>':''}<span class="vt" style="background:${BZ[l.b]}">${esc(l.o)}</span>${i.example?'<span class="ex">Beispiel</span>':''}${l.n?`<span>${esc(l.n)}</span>`:''}<span>· ${ago(i.created_at)}</span></div></button>
  <div class="act">${starRow(i)}<span class="stars" style="margin-left:12px"><svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2.2"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4a2 2 0 0 1-2-2z"/></svg>${i.comments||0}</span>
  <span class="tags" style="margin:0 0 0 auto"><span>${esc(i.category||catOf(i.needs||[],i.items||[]))}</span></span>${me.mine.includes(i.id)?`<button class="cshare" data-share="${esc(i.id)}" data-src="karte_eigene" aria-label="Teilen">${SHIC}</button>`:''}</div></article>`}
let cf='alle',lg='o';
// Ortsteil-Liga: Punkte für Beteiligung. Idee 10, Kommentar 3, Bewertung 1. Beispielideen zählen nur über Bewertungen und Kommentare.
function league(){const sc={};IDEAS.forEach(i=>{const l=loc(i);const k=lg==='o'?l.o:l.b;sc[k]=(sc[k]||0)+(i.example?0:10)+(i.comments||0)*3+(i.ratings||0)});
  const top=Object.entries(sc).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,lg==='o'?6:4);const mx=Math.max(1,...top.map(x=>x[1]));
  const col=k=>lg==='o'?BZ[(GEO&&GEO.features.find(f=>f.properties.n===k)||{properties:{b:'Bonn'}}).properties.b]||BZ.Bonn:BZ[k];
  $('duel').innerHTML=`<div class="chips" id="lgt">${[['o','Ortsteile'],['b','Stadtbezirke']].map(([k,n])=>`<button class="chip${lg===k?' on':''}" data-lg="${k}">${n}</button>`).join('')}</div>`+
   (top.length?top.map(([k,v],n)=>`<div class="bar"><span>${n+1}. ${esc(lg==='o'?k:BZN[k])}</span><span class="tr"><b style="width:${v/mx*100}%;background:${col(k)}"></b></span><em>${v}</em></div>`).join(''):'<p class="note">Noch ist alles offen. Mit deiner Idee holst du Punkte für deinen Ortsteil!</p>')+
   '<p class="note" style="margin-top:4px">Punkte: Idee 10 · Kommentar 3 · Bewertung 1</p>'}
$('iseg').addEventListener('click',e=>{const b=e.target.closest('[data-seg]');if(!b||b.dataset.seg===seg)return;seg=b.dataset.seg;
  track('ideen_ansicht',{ansicht:seg});history.replaceState(null,'','#'+(seg==='atlas'?'atlas':'ideen'));drawFeed();areaTick()});
// Ideen-Atlas: was sich Bonn wünscht, zusammengefasst aus den veröffentlichten Ideen (ohne persönliche Daten).
const CATC={'Grün & Klima':'#7bd389','Spielen & Bewegung':'#ffb84d','Treffpunkt & Kultur':'#b8a1ff','Mobilität & Sicherheit':'#5aa9e6','Ruhe & Sitzen':'#2ec4b6'};
function drawAtlas(){const real=IDEAS.filter(i=>!i.example),pre=real.length<5,L=pre?IDEAS:real;
  const cnt=(arr)=>{const m={};arr.forEach(k=>{if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1])};
  const bars=(rows,col,lab=k=>esc(k))=>{const mx=Math.max(1,...rows.map(r=>r[1]));return rows.map(([k,v])=>`<div class="bar"><span>${lab(k)}</span><span class="tr"><b style="width:${v/mx*100}%;background:${col(k)}"></b></span><em>${v}</em></div>`).join('')};
  const sup=L.reduce((a,i)=>a+(i.ratings||0),0),withPh=L.filter(i=>i.photo_url).length,mmb=L.filter(i=>mmbOk(i)).length;
  const cats=cnt(L.map(i=>i.category||catOf(i.needs||[],i.items||[])));
  const ort={};L.forEach(i=>{const l=loc(i);const o=ort[l.o]||(ort[l.o]={n:0,s:0,b:l.b,c:{}});o.n++;o.s+=(i.ratings||0)+(i.comments||0);const c=i.category||catOf(i.needs||[],i.items||[]);o.c[c]=(o.c[c]||0)+1});
  const orte=Object.entries(ort).sort((a,b)=>b[1].n-a[1].n||b[1].s-a[1].s).slice(0,8);
  const bez=cnt(L.map(i=>loc(i).b));
  const needs=cnt(L.flatMap(i=>i.needs||[])).slice(0,6),who=cnt(L.flatMap(i=>i.who||[])).slice(0,5);
  const top=[...L].sort((a,b)=>(b.stars*Math.min(b.ratings,10))-(a.stars*Math.min(a.ratings,10))||b.ratings-a.ratings).slice(0,3);
  const topCat=o=>Object.entries(o.c).sort((a,b)=>b[1]-a[1])[0][0];
  $('atlas').innerHTML=`<div class="atl">
   <h2 class="atl-h">Was wünscht sich Bonn?</h2>
   <p class="note">${pre?'<b>Vorschau:</b> Noch gibt es wenige Ideen aus der Nachbarschaft, deshalb zählen die Beispielideen hier mit. Mit jeder neuen Idee wird der Atlas echter.':'Zusammengefasst aus allen veröffentlichten Ideen aus der Nachbarschaft. Ohne Namen, ohne persönliche Daten.'}</p>
   <div class="kpis"><div><b>${L.length}</b><span>Ideen</span></div><div><b>${Object.keys(ort).length}</b><span>Ortsteile</span></div><div><b>${sup}</b><span>Bewertungen</span></div><div><b>${L.length?Math.round(withPh/L.length*100):0}%</b><span>mit echtem Foto</span></div></div>
   <div class="box"><h3>Die großen Themen</h3>${bars(cats,k=>CATC[k]||'#2ec4b6')}</div>
   <div class="box"><h3>Wo am meisten los ist</h3>${orte.map(([o,v],n)=>`<div class="orow"><span class="vt" style="background:${BZ[v.b]}">${n+1}. ${esc(o)}</span><span class="note">${v.n} ${v.n===1?'Idee':'Ideen'} · vor allem ${esc(topCat(v))}</span></div>`).join('')||'<p class="note">Noch keine Ideen.</p>'}</div>
   <div class="box"><h3>Stadtbezirke</h3>${bars(bez,k=>BZ[k]||'#2ec4b6',k=>esc(BZN[k]||k))}</div>
   ${needs.length?`<div class="box"><h3>Was gebraucht wird</h3>${bars(needs,()=>'#c6f432')}</div>`:''}
   ${who.length?`<div class="box"><h3>Für wen</h3>${bars(who,()=>'#5aa9e6')}</div>`:''}
   <div class="box"><h3>Beliebteste Ideen</h3>${top.map(i=>`<button class="trow" data-open="${esc(i.id)}"><b>${esc(i.title)}</b><span class="note">${esc(loc(i).o)} · ${i.ratings||0} Bewertungen${i.example?' · Beispiel':''}</span></button>`).join('')}</div>
   <div class="box"><h3>💶 Passt zum Mitmachbudget</h3><p style="margin:0"><b>${mmb}</b> ${mmb===1?'Idee passt':'Ideen passen'} grob zu den Regeln des Bonner Mitmachbudgets: höchstens 10.000 €, einmalig, ohne dauerhafte Pflege.</p></div>
   <div class="box atl-cta"><h3>Dein Viertel fehlt noch?</h3><p class="note" style="margin:0 0 8px">Mach ein Foto von einer Ecke, die mehr könnte, und bring dein Viertel in den Atlas.</p><button class="btn main" id="atl-new">Idee starten</button></div>
  </div>`;
  $('atl-new').onclick=()=>{track('klick',{element:'atlas_idee_starten',bereich:'atlas'});startIdea(null)}}
$('atlas').addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)openIdea(b.dataset.open)});
async function drawFeed(){
  document.querySelectorAll('#iseg [data-seg]').forEach(b=>{const on=b.dataset.seg===seg;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  $('ilist').hidden=seg==='atlas';$('atlas').hidden=seg!=='atlas';$('ttl').textContent=seg==='atlas'?'Ideen-Atlas':TT.ideen;
  if(seg==='atlas'){await loadIdeas();drawAtlas();return}
  await loadIdeas();league();
  $('sort').innerHTML=[['neu','Neueste'],['beliebt','Beliebteste'],['diskutiert','Meistdiskutiert']].map(([k,n])=>`<button class="chip${sortBy===k?' on':''}" data-o="${k}">${n}</button>`).join('')+
    ['alle',...Object.keys(CAT)].map(k=>`<button class="chip${cf===k?' on':''}" data-cf="${esc(k)}">${k==='alle'?'Alle Themen':esc(k)}</button>`).join('');
  let l=IDEAS.filter(i=>cf==='alle'||(i.category||catOf(i.needs||[],i.items||[]))===cf);
  if(sortBy==='beliebt')l.sort((a,b)=>(b.stars*Math.min(b.ratings,10))-(a.stars*Math.min(a.ratings,10))||b.ratings-a.ratings);
  else if(sortBy==='diskutiert')l.sort((a,b)=>(b.comments||0)-(a.comments||0)||b.created_at-a.created_at);
  else l.sort((a,b)=>b.created_at-a.created_at);
  const real=l.filter(i=>!i.example),ex=l.filter(i=>i.example);
  $('feed').innerHTML=(real.map(card).join('')||'<div class="empty"><h3>Noch keine Ideen von Nachbarn</h3><p>Sei die erste Person mit einer Idee für deinen Ortsteil!</p></div>')+
    (ex.length?`<h3 class="exh">Beispielideen zum Inspirieren</h3><p class="note">Vom Projektteam angelegt, damit du siehst, was möglich ist. Bewerten und kommentieren geht trotzdem.</p>${ex.map(card).join('')}`:'')+
    (LIVE?'':'<p class="note">Demo-Modus: deine Beiträge bleiben auf diesem Gerät.</p>')}
document.addEventListener('click',e=>{if(e.target.id==='latest-all'){sortBy='neu';seg='liste';show('ideen');track('klick',{element:'latest_alle'})}});
$('duel').addEventListener('click',e=>{const b=e.target.closest('[data-lg]');if(b){lg=b.dataset.lg;league()}});
$('sort').addEventListener('click',e=>{const b=e.target.closest('[data-o]'),c=e.target.closest('[data-cf]');if(b)sortBy=b.dataset.o;if(c)cf=c.dataset.cf;if(b||c)drawFeed()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)openIdea(b.dataset.open)});

/* ================= Detailansicht ================= */
async function openIdea(id){openId=id;track('idee_angesehen',{via_link:location.hash==='#idee-'+id&&!cur});if(!IDEAS.some(i=>i.id===id))await loadIdeas();
  const i=IDEAS.find(x=>x.id===id);
  if(!i){toast('Diese Idee gibt es nicht mehr');show('ideen');return}
  const nw=watched().includes(i)?newsOf(i):null;show('idee');renderDetail(i,nw);markSeen(i);checkNews();loadComments(id)}
function renderDetail(i,nw){const l=loc(i),mine=me.rated[i.id]||0,own=me.mine.includes(i.id),st=i.status||0,pm=pateMine(i),mgr=own||pm;if(!(ENT[i.id]||[]).some(e=>e.id===ENTSEL))ENTSEL=null;DVIS=null;
  const dd=t=>new Date(t).toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'});
  const TL=[['Veröffentlicht','Die Idee ist auf der Karte und für alle sichtbar.',true],
    ['Unterstützung sammeln',i.ratings?`${i.ratings} ${i.ratings===1?'Bewertung':'Bewertungen'} bisher. Je mehr, desto mehr Gewicht.`:'Teilen und bewerten gibt der Idee Gewicht.',i.ratings>0],
    ['Als Bürgerantrag eingereicht',i.antrag_at?`Am ${dd(i.antrag_at)} bei der Stadt Bonn eingereicht (laut der Person, die die Idee veröffentlicht hat).`:'Wer die Idee veröffentlicht hat, kann sie als Bürgerantrag bei der Stadt Bonn einreichen.',!!i.antrag_at],
    ['Beratung in der Politik',i.antrag_result?esc(i.antrag_result):`Meist in der Bezirksvertretung ${esc(l.b)}, in einer öffentlichen Sitzung.`,!!i.antrag_result]];
  if(i.example)TL.splice(2,2);
  const tl=TL.map(x=>`<li class="${x[2]?'done':''}">${x[0]}<small>${x[1]}</small></li>`).join('')+(i.answer?`<li class="done">Rückmeldung vom Projektteam<small>${esc(i.answer)}</small></li>`:'')+(i.geloest_at?`<li class="done">Umgesetzt 🎉<small>Am ${dd(i.geloest_at)} als gelöst gemeldet.</small></li>`:'');
  const late=own&&!i.example&&!i.photo_url?`<div class="box real latebox"><h3 style="margin-top:0">${i.vision_url?'Echtes Foto nachreichen':'Foto fehlt noch'}</h3><p style="margin:0 0 4px">${i.vision_url?'Das Bild ist eine freie Skizze. Mit einem Foto vom Ort malt die KI deinen echten Ort, und andere erkennen die Stelle wieder.':'Mach ein Foto von dem Ort, wenn du das nächste Mal vorbeikommst. Dann malt die KI, wie deine Idee dort aussehen könnte.'}</p>
    <div class="po-btns"><label class="po-btn" for="late-cam" id="d-latecam">Foto machen</label><label class="po-btn" for="late-lib" id="d-latelib">Aus der Mediathek</label></div><p class="err" id="d-lateerr"></p></div>`
    :!own&&!i.example&&!i.photo_url?`<div class="box real latebox"><h3 style="margin-top:0">📸 Kommst du dort vorbei?</h3><p style="margin:0 0 4px">Diese Idee hat noch kein echtes Foto. Steuer eins bei, dann malt die KI die Idee in den echten Ort, und alle sehen, wo sie hingehört. Personen und Kennzeichen machen wir automatisch unkenntlich.</p>
    <div class="po-btns"><label class="po-btn" for="late-cam" id="d-latecam">Foto machen</label><label class="po-btn" for="late-lib" id="d-latelib">Aus der Mediathek</label></div><p class="err" id="d-lateerr"></p></div>`:'';
  const abox=mgr&&!i.example?`<div class="box abox"><h3>Bei der Stadt einbringen</h3>${i.antrag_at
      ?`<p class="done">✓ Als Bürgerantrag eingereicht am ${dd(i.antrag_at)}</p><p class="note">${i.antrag_result?'Ergebnis eingetragen. Danke!':'Trag hier ein, was bei der Beratung herausgekommen ist.'}</p><button class="btn sec" id="d-antrag">${i.antrag_result?'Ergebnis ändern':'Ergebnis eintragen'}</button>`
      :`<p class="note" style="margin:0">Mit einem Bürgerantrag kommt deine Idee offiziell auf die Tagesordnung der Bonner Politik. Wir helfen dir, ihn vorzubereiten.</p><button class="btn main" id="d-antrag">Als Bürgerantrag einreichen</button>`}</div>`:'';
  const shl=own?(i.vision_url?'Mein Bild teilen':'Meine Idee teilen'):(i.vision_url?'Bild teilen':'Idee teilen');
  $('detail').innerHTML=`${nw?`<p class="newsin">🔔 Seit deinem letzten Besuch: ${esc(nw.join(', '))}</p>`:''}<div class="dt"><div class="bigwrap">${i.vision_url?`<button class="shpill onimg" data-share="${esc(i.id)}" data-src="detail_bild">${SHIC}Teilen</button>`:''}<div class="big" id="dbig">${i.vision_url&&i.photo_url?`<svg viewBox="0 0 360 270" role="img" aria-label="Vorher und nachher">${sceneSVG(i,{cmp:180,key:'dv'})}</svg>`:mini(i,'d'+i.id,me.photos[i.id])}</div></div>
  ${i.vision_url&&i.photo_url?'<div class="vcmp"><input type="range" id="dv" min="0" max="360" value="180" aria-label="Vorher und nachher vergleichen"><div><span>← Heute</span><span>KI-Entwurf →</span></div></div>':''}
  ${i.vision_url?`<p class="credit">${i.photo_url?'Links das echte Foto, rechts ein KI-Entwurf: so könnte es aussehen, nichts davon ist geplant. Zum Vergleichen auf dem Bild hin und her ziehen.':'Eine freie KI-Skizze ohne Foto: Die Umgebung ist erfunden, es geht um die Idee. Nichts davon ist geplant.'}${i.foto_nachbar?' 📸 Foto aus der Nachbarschaft.':''}${i.photo_credit?` Foto: ${i.photo_credit_url?`<a href="${esc(i.photo_credit_url)}" target="_blank" rel="noopener">${esc(i.photo_credit)}</a>`:esc(i.photo_credit)}, bearbeitet mit KI.`:''}</p>`:''}
  ${i.photo_url&&i.vision_url&&!i.example?'<div id="d-ent"></div>':''}
  <h2>${esc(i.title)}</h2><div class="meta" style="margin:0 0 8px"><span class="vt" style="background:${BZ[l.b]}">${esc(l.o)}</span>${i.example?'<span class="ex">Beispiel</span>':''}${mmbOk(i)?'<span class="mmbb">💶 Mitmachbudget-tauglich</span>':''}${l.n?`<span>${esc(l.n)}</span>`:''}<span>· ${ago(i.created_at)}</span>${i.pate?`<span>· 🤝 betreut von ${i.pate_name?esc(i.pate_name):'jemandem aus der Nachbarschaft'}</span>`:''}</div>
  ${i.example?'<p class="hint">Eine Beispielidee vom Projektteam, damit du siehst, was möglich ist.</p>':''}
  ${i.body?`<p style="margin:0 0 10px">${esc(i.body)}</p>`:''}
  <div class="tags" style="margin:0 0 6px"><span class="cat">${esc(i.category||catOf(i.needs||[],i.items||[]))}</span>${(i.needs||[]).map(n=>`<span>${esc(n)}</span>`).join('')}${(i.who||[]).map(n=>`<span>für ${esc(n)}</span>`).join('')}</div>
  <div class="box"><h3>${own?'So kommt deine Idee an':'Wie findest du die Idee?'}</h3>
   ${own?'':`<div class="rate" id="rate">${[1,2,3,4,5].map(n=>`<button data-r="${n}" class="${n<=mine?'on':''}" aria-label="${n} ${n===1?'Stern':'Sterne'}"><svg viewBox="0 0 24 24"><use href="#star"/></svg></button>`).join('')}</div>`}
   <div>${starRow(i)} <span class="note">· ${Math.min(i.ratings,GOAL)} von ${GOAL} Bewertungen bis zur beliebten Idee</span></div>
   <div class="goal" style="margin:8px 0 0;padding:0;background:none"><div class="tr"><b style="width:${Math.max(4,Math.min(100,i.ratings/GOAL*100))}%"></b></div></div></div>
  <div class="links"><button class="btn main" id="d-share" style="flex:1">${SHIC}${shl}</button><a class="btn sec" href="https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}" target="_blank" rel="noopener">In Google Maps</a></div>
  ${i.geloest_at?`<div class="box gelbox"><h3 style="margin-top:0">✅ Umgesetzt!</h3>${i.geloest_foto?`<figure class="gelimg"><img src="${esc(i.geloest_foto)}" alt="So sieht es jetzt aus"><figcaption>So sieht es jetzt aus · ${dd(i.geloest_at)}</figcaption></figure>`:`<p style="margin:0">Am ${dd(i.geloest_at)} als gelöst gemeldet.</p>`}</div>`:''}${rvBox(i,own)}${late}${pateBox(i,own,pm)}${mmbBox(i,mgr)}${abox}<div class="box"><h3>Was passiert damit?</h3><ol class="tl on">${tl}</ol><div id="d-log"></div>${!i.example&&!i.geloest_at?`<details class="abodet geldet"><summary>Ist das schon umgesetzt? 🎉</summary><p class="note" style="margin:0 0 8px">${own?'Melde es als gelöst, am besten mit einem Foto, wie es jetzt aussieht.':'Mach ein Foto, wie es jetzt aussieht. Personen und Kennzeichen machen wir unkenntlich.'}</p><div class="po-btns"><button type="button" class="po-btn" data-gl="idee:${esc(i.id)}:cam">Foto machen</button><button type="button" class="po-btn" data-gl="idee:${esc(i.id)}:lib">Aus der Mediathek</button>${own?`<button type="button" class="po-btn" data-gl="idee:${esc(i.id)}:ohne">Ohne Foto</button>`:''}</div></details>`:''}</div>
  <div class="box"><h3>Kommentare</h3><div id="cms"><p class="note">Lade …</p></div>
   <form class="cform" id="cform"><label class="vh" for="c-name">Dein Vorname (freiwillig)</label><input class="t" id="c-name" maxlength="30" placeholder="Vorname oder Spitzname (freiwillig)">
   <label class="vh" for="c-body">Kommentar</label><textarea id="c-body" maxlength="1000" placeholder="Was denkst du? Wen sollte man noch fragen?"></textarea>
   <button class="btn main" id="c-go">Kommentieren</button></form></div>
  ${own?'':`<button class="flag" data-flag="idea:${esc(i.id)}">Diese Idee melden</button>`}</div>`;
  $('d-share').addEventListener('click',()=>share(i));
  const da=$('d-antrag');if(da)da.addEventListener('click',()=>openAntrag(i));
  bindMmb(i);
  const dv=$('dv');if(dv){dv.addEventListener('input',()=>{$('dbig').querySelector('svg').innerHTML=sceneSVG(DVIS?{...i,vision_url:DVIS}:i,{cmp:+dv.value,key:'dv'})});dragCmp($('dbig'),dv,360,'detail')}
  loadEnt(i);loadLog(i);bindRvPate(i);
  const r=$('rate');if(r)r.addEventListener('click',async e=>{const b=e.target.closest('[data-r]');if(!b)return;const n=+b.dataset.r;const old=me.rated[i.id];
    me.rated[i.id]=n;save();try{await api.rate(i.id,n);track('idee_bewertet',{sterne:n,beispiel:!!i.example});toast(old?'Bewertung geändert':'Danke für deine Sterne!')}catch(err){toast('Bewertung hat nicht geklappt');if(old)me.rated[i.id]=old;else delete me.rated[i.id];save()}
    await loadIdeas();const fresh=IDEAS.find(x=>x.id===i.id);if(fresh&&cur==='idee'){const y=$('main').scrollTop;renderDetail(fresh);loadComments(i.id);$('main').scrollTop=y}});
  $('cform').addEventListener('submit',async e=>{e.preventDefault();const body=$('c-body').value.trim();if(!body){toast('Schreib erst etwas');return}
    $('c-go').disabled=true;try{await api.comment(i.id,$('c-name').value.trim(),body);track('kommentar_geschrieben');$('c-body').value='';toast('Kommentar ist online');loadComments(i.id)}catch(err){toast('Kommentar hat nicht geklappt')}finally{$('c-go').disabled=false}})}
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


/* ================= App weiterempfehlen ================= */
function shareApp(){openShare(null)}

/* ================= Feedback ================= */
const FK={idee:['💡','Idee'],problem:['🐞','Problem'],lob:['❤️','Lob'],sonstiges:['💬','Sonstiges']};
const FS=['Neu','Angeschaut','In Arbeit','Umgesetzt'];
let FBS=[],fbSort='top',fbKind='alle',fbNewKind='idee';
async function drawFeedback(){
  try{FBS=await api.feedbacks()}catch(e){$('fb-list').innerHTML='<p class="note">Feedback konnte nicht geladen werden.</p>';return}
  $('fb-sort').innerHTML=[['top','Meiste Stimmen'],['neu','Neueste']].map(([k,n])=>`<button class="chip${fbSort===k?' on':''}" data-fs="${k}">${n}</button>`).join('')+
    ['alle',...Object.keys(FK)].map(k=>`<button class="chip${fbKind===k?' on':''}" data-fk="${k}">${k==='alle'?'Alles':FK[k][0]+' '+FK[k][1]}</button>`).join('');
  let l=FBS.filter(f=>fbKind==='alle'||f.kind===fbKind);
  l.sort(fbSort==='top'?(a,b)=>b.votes-a.votes||b.created_at-a.created_at:(a,b)=>b.created_at-a.created_at);
  $('fb-list').innerHTML=l.length?l.map(fbItem).join(''):'<div class="empty"><h3>Noch kein Feedback</h3><p>Sei die erste Person: Was ist dir aufgefallen?</p></div>'}
function fbItem(f){const k=FK[f.kind]||FK.sonstiges,on=!!me.fvoted[f.id];
  return `<article class="fb"><div class="fb-top"><span class="fk">${k[0]} ${k[1]}</span>${f.status?`<span class="fst s${f.status}">${FS[f.status]}${f.status===3?' ✓':''}</span>`:''}</div>
  <p>${esc(f.body)}</p><div class="fb-meta">${esc(f.name||'Anonym')} · ${ago(f.created_at)}</div>
  ${f.answer?`<div class="fb-ans"><b>Antwort vom Projektteam</b><p>${esc(f.answer)}</p></div>`:''}
  <button class="vote${on?' on':''}" data-vote="${esc(f.id)}" aria-pressed="${on}">👍 Ich auch<span>${f.votes||0}</span></button></article>`}
$('fb-sort').addEventListener('click',e=>{const a=e.target.closest('[data-fs]'),b=e.target.closest('[data-fk]');if(a)fbSort=a.dataset.fs;if(b)fbKind=b.dataset.fk;if(a||b)drawFeedback()});
$('fb-list').addEventListener('click',async e=>{const b=e.target.closest('[data-vote]');if(!b)return;const id=b.dataset.vote;const f=FBS.find(x=>x.id===id);if(!f)return;
  const was=!!me.fvoted[id];if(was)delete me.fvoted[id];else me.fvoted[id]=1;f.votes=(f.votes||0)+(was?-1:1);save();b.outerHTML=fbItem(f).match(/<button class="vote[\s\S]*<\/button>/)[0];
  try{const now=await api.voteFeedback(id);if(now)track('feedback_unterstuetzt');if(now!==!was){if(now)me.fvoted[id]=1;else delete me.fvoted[id];save();drawFeedback()}}catch(err){toast('Das hat nicht geklappt');if(was)me.fvoted[id]=1;else delete me.fvoted[id];save();drawFeedback()}});
function drawFbKinds(){$('fb-kind').innerHTML=Object.entries(FK).map(([k,v])=>`<button class="chip${fbNewKind===k?' on':''}" data-nk="${k}" aria-pressed="${fbNewKind===k}">${v[0]} ${v[1]}</button>`).join('')}
$('fb-kind').addEventListener('click',e=>{const b=e.target.closest('[data-nk]');if(b){fbNewKind=b.dataset.nk;drawFbKinds()}});
$('fb-new').addEventListener('click',()=>{$('fb-err').textContent='';drawFbKinds();openSheet('fbsheet')});
$('fb-x').addEventListener('click',closeSheets);
const mailBox=()=>{$('fb-mailbox').hidden=!($('fb-upd').checked||$('fb-con').checked)};
$('fb-upd').addEventListener('change',mailBox);$('fb-con').addEventListener('change',mailBox);
$('fb-mic').addEventListener('click',()=>record($('fb-mic'),t=>{const a=$('fb-body');a.value=((a.value.trim()?a.value.trim()+' ':'')+t).slice(0,800)}));
let fbSending=false;
$('fb-go').addEventListener('click',async()=>{if(fbSending)return;const body=$('fb-body').value.trim();
  if(body.length<3){$('fb-err').textContent='Schreib kurz, was dir aufgefallen ist.';return}
  const upd=$('fb-upd').checked,con=$('fb-con').checked,mail=$('fb-mail').value.trim();
  if((upd||con)&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)){$('fb-err').textContent='Bitte gib eine gültige E-Mail-Adresse an, oder nimm die Haken raus.';return}
  fbSending=true;$('fb-go').textContent='Wird gesendet …';$('fb-err').textContent='';
  try{await api.sendFeedback({id:uid(),kind:fbNewKind,body,name:$('fb-name').value.trim(),email:upd||con?mail:'',updates:upd,contact:con});
    track('feedback_gegeben',{art:fbNewKind,will_updates:upd,will_kontakt:con});
    $('fb-body').value='';$('fb-upd').checked=false;$('fb-con').checked=false;$('fb-mail').value='';mailBox();closeSheets();
    toast('Danke für dein Feedback!');fbSort='neu';fbKind='alle';if(cur==='feedback')drawFeedback();else show('feedback')}
  catch(err){$('fb-err').textContent=err.message}
  finally{fbSending=false;$('fb-go').textContent='Abschicken'}});

/* ================= Meine ================= */
async function drawMine(){await loadIdeas();const l=IDEAS.filter(i=>me.mine.includes(i.id));
  const pat=IDEAS.filter(i=>pateMine(i)),fav=IDEAS.filter(i=>!i.example&&me.rated[i.id]&&!me.mine.includes(i.id)&&!pateMine(i)),news=checkNews()||[];
  const badge=i=>{const n=newsOf(i);return n?`<p class="newsin small">🔔 ${esc(n.join(', '))}</p>`:''};
  const noPhoto=l.filter(i=>!i.photo_url).length;
  let h=`<div class="mehead"><h2>Meine</h2><p>Deine Ideen und die Ideen, die du unterstützt. Ein 🔔 zeigt, was sich seit deinem letzten Blick getan hat.</p></div>`;
  h+=`<h3 class="mesec">Meine Ideen${l.length?` <small>${l.length}</small>`:''}</h3>`;
  h+=l.length?(noPhoto?`<p class="hint">📸 ${noPhoto===1?'Eine deiner Ideen hat':`${noPhoto} deiner Ideen haben`} noch kein Foto. Mit Foto bekommen Ideen deutlich mehr Unterstützung: Idee öffnen und Foto nachreichen.</p>`:'')+l.map(i=>badge(i)+card(i)).join(''):
    '<div class="empty"><h3>Noch keine eigene Idee</h3><p>Mach ein Foto von einer Ecke, die dich stört, oder such einen Ort. Der Begleiter hilft dir weiter.</p><button class="btn main" id="gonew" style="margin-top:8px">Idee starten</button></div>';
  if(pat.length)h+=`<h3 class="mesec">Um diese kümmere ich mich <small>${pat.length}</small></h3>`+pat.map(i=>badge(i)+card(i)).join('');
  h+=`<h3 class="mesec">Von mir unterstützt${fav.length?` <small>${fav.length}</small>`:''}</h3>`;
  h+=fav.length?fav.map(i=>badge(i)+card(i)).join(''):'<p class="note">Wenn du eine Idee mit Sternen bewertest, landet sie hier. So siehst du, was aus ihr wird.</p>';
  h+=`<div class="box abobox" id="abobox"></div>`;
  h+='<div class="invite"><b>Mehr Ideen, mehr Wirkung</b><p>Lad Nachbarn, Freunde oder deine Familie ein, mitzumachen. Je mehr mitmachen, desto mehr Gewicht haben die Ideen.</p><button class="btn main" id="inv-go">App weiterempfehlen</button></div>';
  h+='<p class="note">Welche Ideen deine sind und welche du unterstützt, merkt sich nur dieses Gerät. Du brauchst kein Konto.</p>';
  $('mine').innerHTML=h;drawAbo();
  $('inv-go').addEventListener('click',()=>shareApp());
  const g=$('gonew');if(g)g.addEventListener('click',()=>startIdea(null))}

/* ================= Start ================= */
function route(){const h=location.hash.slice(1);
  if(h.startsWith('abo-'))return aboLink(h);
  if(h.startsWith('idee-'))return openIdea(h.slice(5));
  if(h==='neu'||h==='begleiter'){if(cur!=='neu')startIdea(null);return}
  if(h==='atlas'){seg='atlas';if(cur!=='ideen')show('ideen');else drawFeed();return}
  if(['ideen','meine','karte','feedback'].includes(h)){if(h==='ideen'&&seg==='atlas'){seg='liste';if(cur==='ideen')drawFeed()}if(h!==cur)show(h);return}
  if(!cur)show('karte')}
window.addEventListener('hashchange',route);
// Neue Version? Handys halten die Seite gern im Speicher. Dann einmal frisch laden.
const APPV='20261229c';
async function checkVersion(){try{const r=await (await fetch('version.json?'+Date.now(),{cache:'no-store'})).json();
  if(r.v&&r.v!==APPV){const k='bvi-reload-'+r.v;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');
    location.replace(location.pathname+'?v='+r.v+location.hash)}}catch(e){}}
$('in-ver').textContent='Version '+APPV;
// Willkommen: beim ersten Besuch erklären, worum es geht (wegklickbar, über „So geht's“ wieder aufrufbar)
function showWelcome(via){$('welcome').hidden=false;track('willkommen_gezeigt',{via})}
function closeWelcome(aktion){$('welcome').hidden=true;if(!me.intro){me.intro=1;save()}track('willkommen_geschlossen',{aktion})}
$('wl-go').addEventListener('click',()=>{closeWelcome('idee_starten');if(!location.hash.startsWith('#idee-'))startIdea(null)});
$('wl-x').addEventListener('click',()=>closeWelcome('umschauen'));
$('in-intro').addEventListener('click',()=>{closeSheets();showWelcome('info')});
if(!me.intro&&!location.hash.startsWith('#idee-')&&!location.hash.startsWith('#abo'))showWelcome('erster_besuch');
checkVersion();document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkVersion()});
track('app_geoeffnet',{einstieg:location.hash.startsWith('#idee-')?'geteilte_idee':location.hash.startsWith('#abo')?'mail':location.hash?location.hash.slice(1,20):'start',
  von:document.referrer?(()=>{try{return new URL(document.referrer).hostname}catch(e){return''}})():''});
loadIdeas().then(()=>{route();if(cur==='karte')drawPins();checkNews()});
if(LIVE&&(me.mine.length||(me.paten||[]).length))rpc('lebenszeichen').catch(()=>{});
// Erst die Karte zeigen, aber die Adresse (z. B. #idee-…) nicht überschreiben, damit route() sie noch öffnen kann
show('karte',{nohash:true});
/* ================= E-Mail-Benachrichtigung ================= */
const APREFS=[['kommentare','Jemand kommentiert meine Idee'],['bewertungen','Jemand bewertet meine Idee'],['foto','Jemand steuert ein Foto bei'],['politik','Neues von Politik und Projektteam'],['unterstuetzt','Neues bei Ideen, die ich unterstütze']];
const maskMail=e=>{const [u,d]=String(e||'').split('@');return d?(u.slice(0,2)+'…@'+d):''};
const prefBoxes=p=>APREFS.map(([k,t])=>`<label class="check"><input type="checkbox" data-pref="${k}" ${!p||p[k]!==false?'checked':''}><span>${t}</span></label>`).join('');
const readPrefs=()=>Object.fromEntries(APREFS.map(([k])=>[k,!!(document.querySelector(`[data-pref="${k}"]`)||{}).checked]));
async function drawAbo(){const b=$('abobox');if(!b)return;const a=me.abo||{};
  if(a.token){b.innerHTML=`<h3 style="margin-top:0">🔔 E-Mail-Benachrichtigung ist an</h3><p class="note" style="margin:0 0 8px">Für ${esc(maskMail(a.email))}. Höchstens eine kurze Mail am Tag, nur wenn es Neues gibt.</p>
    <details class="abodet"><summary>Einstellungen ändern</summary><div id="ab-prefs">${prefBoxes(a.prefs)}</div><button class="btn main" id="ab-save" style="margin-top:8px">Speichern</button></details>
    <button class="linkbtn" id="ab-off">Benachrichtigungen abbestellen</button><p class="err" id="ab-err"></p>`;
    $('ab-save').addEventListener('click',async()=>{try{const prefs=readPrefs();await api.abo('speichern',{token:a.token,prefs});me.abo.prefs=prefs;save();toast('Gespeichert');track('abo_einstellungen',prefs)}catch(e){$('ab-err').textContent=e.message}});
    $('ab-off').addEventListener('click',async()=>{if(!confirm('Benachrichtigungen abbestellen? Deine E-Mail-Adresse wird dann gelöscht.'))return;try{await api.abo('abmelden',{token:a.token})}catch(e){}delete me.abo;save();toast('Abbestellt, deine Adresse ist gelöscht');track('abo_abgemeldet',{});drawAbo()});
    return}
  if(a.pending){b.innerHTML=`<h3 style="margin-top:0">📬 Fast geschafft</h3><p style="margin:0 0 8px">Wir haben eine Mail an <b>${esc(a.pending)}</b> geschickt. Klick dort auf den Link, dann ist die Benachrichtigung an. Schau auch im Spam-Ordner nach.</p><button class="linkbtn" id="ab-again">Andere Adresse eingeben</button>`;
    $('ab-again').addEventListener('click',()=>{delete me.abo;save();drawAbo()});return}
  b.innerHTML=`<h3 style="margin-top:0">🔔 Per E-Mail Bescheid bekommen</h3><p style="margin:0 0 10px">Freiwillig und ohne Konto: Wir schreiben dir kurz, wenn sich bei deinen Ideen etwas tut. Höchstens eine Mail am Tag.</p>
    <label class="vh" for="ab-mail">E-Mail</label><input class="t" id="ab-mail" type="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="Deine E-Mail-Adresse">
    <label class="vh" for="ab-name">Vorname</label><input class="t" id="ab-name" maxlength="30" autocomplete="given-name" placeholder="Vorname (freiwillig, nur für die Anrede)" style="margin-top:8px">
    <details class="abodet"><summary>Worüber? (alles ist an)</summary>${prefBoxes(null)}</details>
    <p class="note" style="margin:8px 0">Du bekommst erst eine Bestätigungsmail. Die Adresse ist nie öffentlich, und du kannst jederzeit mit einem Klick abbestellen. <a href="datenschutz.html#benachrichtigung" target="_blank" rel="noopener">Datenschutz</a></p>
    <button class="btn main" id="ab-go">Bestätigungsmail schicken</button><p class="err" id="ab-err"></p>`;
  $('ab-go').addEventListener('click',async()=>{const email=$('ab-mail').value.trim(),btn=$('ab-go');if(!email){$('ab-err').textContent='Bitte gib deine E-Mail-Adresse ein.';return}
    btn.disabled=true;$('ab-err').textContent='';
    try{await api.abo('anmelden',{email,name:$('ab-name').value.trim(),prefs:readPrefs(),device:me.device});me.abo={pending:email};save();track('abo_angemeldet',{eigene_ideen:me.mine.length});drawAbo()}
    catch(e){$('ab-err').textContent=e.message==='nicht_eingerichtet'?'Die E-Mail-Benachrichtigung startet in den nächsten Tagen. Schau gern bald wieder vorbei!':e.message;if(e.message==='nicht_eingerichtet')track('abo_noch_nicht_da',{})}
    finally{btn.disabled=false}})}
async function aboLink(h){history.replaceState(null,'','#meine');show('meine');
  try{if(h.startsWith('abo-ok-')){const r=await api.abo('bestaetigen',{code:h.slice(7)});me.abo={token:r.token,email:r.email,prefs:r.prefs};save();track('abo_bestaetigt',{});notice('🔔 Geschafft! Du bekommst jetzt eine kurze Mail, wenn sich bei deinen Ideen etwas tut.')}
    else{const t=h.slice(4),r=await api.abo('einstellungen',{token:t});me.abo={token:t,email:r.email,prefs:r.prefs};save();toast('Hier kannst du deine Benachrichtigungen ändern oder abbestellen',3500)}}
  catch(e){notice(e.message)}
  drawAbo();const d=document.querySelector('#abobox details');if(d&&!h.startsWith('abo-ok-'))d.open=true;const bx=$('abobox');if(bx)bx.scrollIntoView({block:'center'})}

/* ================= Das nervt ================= */
const THEMEN=[['muell','🗑️ Müll'],['verkehr','🚗 Verkehr/Parken'],['gruen','🌳 Zu wenig Grün'],['verweilen','🪑 Kein Ort zum Verweilen'],['laerm','🔊 Lärm'],['kaputt','🔧 Kaputt'],['sonstiges','Sonstiges']];
const themaName=k=>(THEMEN.find(t=>t[0]===k)||['',''])[1];
let NV=null;
// Datei auswählen, ohne festes Eingabefeld (funktioniert auch auf dem iPhone, weil der Klick direkt auslöst)
function pickPhoto(cam){return new Promise(res=>{const f=document.createElement('input');f.type='file';f.accept='image/*';if(cam)f.capture='environment';f.style.display='none';
  f.addEventListener('change',()=>{res(f.files&&f.files[0]||null);f.remove()});document.body.appendChild(f);f.click()})}
function openNervt(){NV={photo:null,file:null,place:null,thema:''};$('nv-body').value='';$('nv-err').textContent='';$('nv-mm').hidden=true;$('nv-mmok').checked=false;drawNv();openSheet('nervt');track('aerger_gestartet',{})}
function drawNv(){$('nv-photo').classList.toggle('has',!!NV.photo);
  $('nv-photo').innerHTML=NV.photo?`<img src="${NV.photo}" alt="Dein Foto"><button type="button" class="link" id="nv-rm">Anderes Foto</button>`:'<div class="po-btns"><button type="button" class="po-btn" id="nv-cam">Foto machen</button><button type="button" class="po-btn" id="nv-lib">Aus der Mediathek</button></div>';
  $('nv-place').textContent=NV.place?`${NV.place.name?NV.place.name+', ':''}${NV.place.o}`:'Noch kein Ort';
  $('nv-thema').innerHTML=THEMEN.map(([k,t])=>`<button type="button" class="chip${NV.thema===k?' on':''}" data-nt="${k}">${t}</button>`).join('');
  $('nv-mm').hidden=!['muell','kaputt'].includes(NV.thema)}
async function nvSetPlace(lat,lng,name){await ensureGeo();const w=whereIs(lat,lng);if(!w){$('nv-err').textContent='Der Ort liegt nicht in Bonn.';return}
  NV.place={lat,lng,o:w.o,b:w.b,name:name||''};if(!name){const n=await reverse(lat,lng).catch(()=>null);if(n&&NV.place)NV.place.name=typeof n==='string'?n:(n.name||'')}$('nv-err').textContent='';drawNv()}
async function nvPhoto(cam){const f=await pickPhoto(cam);if(!f)return;try{NV.file=f;NV.photo=await loadPhoto(f);drawNv();const g=await exifGps(f);if(g&&!NV.place)nvSetPlace(g.lat,g.lng)}catch(e){$('nv-err').textContent='Das Foto konnte nicht gelesen werden.'}}
$('nervt').addEventListener('click',e=>{if(e.target.id==='nv-cam')nvPhoto(true);else if(e.target.id==='nv-lib')nvPhoto(false);else if(e.target.id==='nv-rm'){NV.photo=null;NV.file=null;drawNv()}
  const t=e.target.closest('[data-nt]');if(t){NV.thema=NV.thema===t.dataset.nt?'':t.dataset.nt;drawNv()}});
$('cta-nervt').addEventListener('click',openNervt);
$('nv-x').addEventListener('click',closeSheets);
$('nv-here').addEventListener('click',async()=>{const b=$('nv-here');b.disabled=true;const p=await getPos();b.disabled=false;if(p.error){$('nv-err').textContent=p.error;return}nvSetPlace(p.lat,p.lng)});
searchBox($('nv-sform'),$('nv-q'),$('nv-res'),(lat,lng,name)=>nvSetPlace(lat,lng,name));
$('nv-mic').addEventListener('click',()=>record($('nv-mic'),t=>{const a=$('nv-body');a.value=((a.value.trim()?a.value.trim()+' ':'')+t).slice(0,280)}));
let nvBusy=false;
$('nv-go').addEventListener('click',async()=>{if(nvBusy||!NV)return;const body=$('nv-body').value.trim(),err=$('nv-err');
  if(!NV.place){err.textContent='Wo ist das? Nimm deinen Standort oder such den Ort.';return}
  if(body.length<3){err.textContent='Schreib kurz, was dich nervt.';return}
  nvBusy=true;const b=$('nv-go');b.disabled=true;b.textContent=NV.photo?'Foto wird geprüft …':'Wird eingetragen …';err.textContent='';
  try{let photo_url=null,bereinigt=false;if(NV.photo){const r=await api.cleanPhoto(NV.photo);photo_url=r.before;bereinigt=!!r.bereinigt}
    const id=uid();await api.aergerAdd({id,lat:NV.place.lat,lng:NV.place.lng,ortsteil:NV.place.o,bezirk:NV.place.b,place_name:(NV.place.name||'').slice(0,60)||null,body,thema:NV.thema||null,photo_url});
    if(!$('nv-mm').hidden&&$('nv-mmok').checked)try{await api.maengelmelder(id);track('maengelmelder_gemeldet',{wo:'eintragen'})}catch(e){}
    (me.aerger=me.aerger||[]).unshift(id);save();track('aerger_eingetragen',{mit_foto:!!photo_url,thema:NV.thema||'keins',stadtbezirk:NV.place.b});
    closeSheets();await loadIdeas();if(cur==='karte')drawPins();toast(bereinigt?'Eingetragen! Personen und Kennzeichen haben wir unkenntlich gemacht.':'Eingetragen! Jetzt können andere „Nervt mich auch“ drücken.',4000);openAerger(id)}
  catch(x){err.textContent=x.message||'Das hat nicht geklappt. Versuch es nochmal.'}
  finally{nvBusy=false;b.disabled=false;b.textContent='Eintragen'}});
function openAerger(id){const a=AERGER.find(x=>x.id===id);if(!a){toast('Gibt es nicht mehr');return}
  const own=(me.aerger||[]).includes(a.id),auch=(me.auch||{})[a.id],idee=a.idea_id&&IDEAS.find(i=>i.id===a.idea_id);
  $('ag-c').innerHTML=`<h3 id="ag-t">${a.geloest_at?'✅ Gelöst':'😤 Das nervt'}</h3>
   ${a.geloest_at&&a.geloest_foto?`<div class="agimgs"><figure><img src="${esc(a.photo_url||a.geloest_foto)}" alt=""><figcaption>${a.photo_url?'Vorher':'Jetzt'}</figcaption></figure>${a.photo_url?`<figure><img src="${esc(a.geloest_foto)}" alt=""><figcaption>Jetzt ✅</figcaption></figure>`:''}</div>`:a.photo_url?`<img class="agimg" src="${esc(a.photo_url)}" alt="">`:''}
   <p class="agbody">„${esc(a.body)}“</p>
   <p class="note" style="margin:0 0 12px">${esc(a.place_name?a.place_name+', ':'')}${esc(a.ortsteil)} · ${ago(a.created_at)}${a.thema?' · '+esc(themaName(a.thema)):''}${a.geloest_at?` · gelöst ${ago(Date.parse(a.geloest_at))}`:''}</p>
   ${a.geloest_at?'':`<div class="agacts"><button class="btn ${auch?'main':'sec'}" id="ag-auch" type="button">😤 Nervt mich auch${a.auch?` · ${a.auch}`:''}</button>
   <button class="btn main" id="ag-idee" type="button">💡 Mach eine Idee draus</button></div>
   <p class="note" style="margin:8px 0 0">Eine Idee zeigt, wie es besser geht, mit KI-Entwurf. So hat das Anliegen viel mehr Gewicht.</p>`}
   ${a.mm_at?`<p class="mmdone">🏛️ Beim Mängelmelder der Stadt gemeldet · ${ago(Date.parse(a.mm_at))}</p>`:a.geloest_at?'':`<div class="mmbox"><p class="note" style="margin:0 0 8px">Ist das etwas für die Stadt, z. B. Müll, Schlagloch oder kaputte Laterne? Melde es im <a href="https://anliegen.bonn.de" target="_blank" rel="noopener">Mängelmelder</a> und sag hier Bescheid, damit niemand doppelt meldet.</p><button class="btn sec" id="ag-mm" type="button">🏛️ Hab ich beim Mängelmelder gemeldet</button></div>`}
   ${idee?`<button class="link" data-open="${esc(idee.id)}" type="button" style="margin-top:10px">Daraus ist eine Idee geworden: ${esc(idee.title)} →</button>`:''}
   ${a.geloest_at?'':`<details class="abodet" style="margin-top:14px"><summary>Ist das schon behoben?</summary><p class="note" style="margin:0 0 8px">${own?'Du hast es eingetragen und kannst es direkt als gelöst markieren. Mit Foto ist es noch schöner.':'Mach ein Foto, wie es jetzt aussieht. Personen und Kennzeichen machen wir unkenntlich.'}</p>
     <div class="po-btns"><button type="button" class="po-btn" data-gl="aerger:${esc(a.id)}:cam">Foto machen</button><button type="button" class="po-btn" data-gl="aerger:${esc(a.id)}:lib">Aus der Mediathek</button>${own?`<button type="button" class="po-btn" data-gl="aerger:${esc(a.id)}:ohne">Ohne Foto</button>`:''}</div></details>`}
   <div class="row" style="margin-top:14px"><button class="link" data-flag="aerger:${esc(a.id)}" type="button">Melden</button><button class="btn sec" id="ag-x" type="button">Schließen</button></div>`;
  openSheet('aerger');track('aerger_angesehen',{eigene:own,geloest:!!a.geloest_at});
  $('ag-x').addEventListener('click',closeSheets);
  const au=$('ag-auch');if(au)au.addEventListener('click',async()=>{const an=!(me.auch||{})[a.id];try{a.auch=await api.nervtAuch(a.id,an);me.auch=me.auch||{};if(an)me.auch[a.id]=1;else delete me.auch[a.id];save();track('nervt_mich_auch',{an});openAerger(a.id)}catch(e){toast('Hat nicht geklappt')}});
  const mm=$('ag-mm');if(mm)mm.addEventListener('click',async()=>{try{await api.maengelmelder(a.id);a.mm_at=new Date().toISOString();track('maengelmelder_gemeldet',{wo:'aerger'});toast('Danke! Jetzt sehen alle, dass es gemeldet ist.');openAerger(a.id)}catch(e){toast('Hat nicht geklappt')}});
  const ib=$('ag-idee');if(ib)ib.addEventListener('click',()=>{closeSheets();startIdea({lat:a.lat,lng:a.lng,o:a.ortsteil,b:a.bezirk,name:a.place_name||''});W.aerger={id:a.id,body:a.body};track('aerger_idee_gestartet',{})})}

/* ================= Gelöst ================= */
let glBusy=false;
document.addEventListener('click',async e=>{const b=e.target.closest('[data-gl]');if(!b||glBusy)return;const [kind,id,how]=b.dataset.gl.split(':');
  let foto=null;glBusy=true;
  try{if(how!=='ohne'){const f=await pickPhoto(how==='cam');if(!f){glBusy=false;return}const img=await loadPhoto(f);notice('Das Foto wird geprüft. Das dauert einen Moment.');const r=await api.cleanPhoto(img);foto=r.before;$('notice').hidden=true}
    await api.geloest(kind,id,foto);track('geloest_gemeldet',{art:kind,mit_foto:!!foto});confetti();
    await loadIdeas();if(kind==='aerger'){openAerger(id);if(cur==='karte')drawPins()}else{const i=IDEAS.find(x=>x.id===id);if(i&&cur==='idee')renderDetail(i)}
    toast('🎉 Super! Danke, dass du Bescheid gibst.',3500)}
  catch(x){$('notice').hidden=true;toast(x.message||'Das hat nicht geklappt.',4000)}
  finally{glBusy=false}});

/* ================= Neuigkeiten ================= */
// Merkt sich pro eigener und unterstützter Idee den letzten gesehenen Stand (nur auf diesem Gerät) und zeigt, was seitdem passiert ist.
const snap=i=>({r:i.ratings||0,c:i.comments||0,p:!!i.photo_url,a:i.answer||'',t:i.antrag_result||'',s:i.status||0,g:!!i.geloest_at,e:i.entwuerfe||0});
function newsOf(i){const o=(me.seen||{})[i.id];if(!o)return null;const n=snap(i),own=me.mine.includes(i.id),out=[];
  if(n.c>o.c)out.push(`${n.c-o.c} ${n.c-o.c===1?'neuer Kommentar':'neue Kommentare'}`);
  if(own&&n.r>o.r)out.push(`${n.r-o.r} ${n.r-o.r===1?'neue Bewertung':'neue Bewertungen'}`);
  if(n.p&&!o.p&&!(me.fotos||[]).includes(i.id))out.push(own?'ein Foto aus der Nachbarschaft':'jetzt mit Foto');
  if(o.e!=null&&n.e>o.e)out.push(`${n.e-o.e} ${n.e-o.e===1?'neuer Entwurf':'neue Entwürfe'}`);
  if(n.a!==o.a&&n.a)out.push('Antwort vom Projektteam');
  if(n.t!==o.t&&n.t)out.push('Neues von der Politik');
  if(n.g&&!o.g)out.push('als umgesetzt gemeldet 🎉');
  return out.length?out:null}
const watched=()=>IDEAS.filter(i=>!i.example&&(me.mine.includes(i.id)||me.rated[i.id]||(me.paten||[]).includes(i.id)));
function markSeen(i){if(!i)return;me.seen=me.seen||{};me.seen[i.id]=snap(i);save()}
function checkNews(){me.seen=me.seen||{};let ch=false;const list=[];
  watched().forEach(i=>{if(!me.seen[i.id]){me.seen[i.id]=snap(i);ch=true;return}const n=newsOf(i);if(n)list.push([i,n])});
  if(ch)save();
  const tab=document.querySelector('#tabs [data-go="meine"]');if(tab)tab.classList.toggle('dot',list.length>0);
  const b=$('news');if(!b)return list;
  if(!list.length||cur!=='karte'){b.hidden=true;return list}
  const [i,n]=list[0],own=me.mine.includes(i.id);
  b.innerHTML=`<button class="newsb" data-nid="${esc(i.id)}"><span class="nico">🔔</span><span><b>${own?'Neu bei deiner Idee':'Neu bei einer Idee, die du unterstützt'}</b>„${esc(i.title)}“: ${esc(n.join(', '))}${list.length>1?` <small>und bei ${list.length-1} weiteren</small>`:''}</span></button><button class="newsx" aria-label="Ausblenden">×</button>`;
  b.hidden=false;if(!b.dataset.t){b.dataset.t=1;track('neuigkeiten_gezeigt',{anzahl:list.length,eigene:own})}
  return list}
document.addEventListener('click',e=>{const x=e.target.closest('.newsx');if(x){const b=$('news');watched().forEach(markSeen);b.hidden=true;checkNews();return}
  const n=e.target.closest('[data-nid]');if(n){track('neuigkeiten_geoeffnet',{});openIdea(n.dataset.nid)}});
}

// Zeichenzähler: zeigt bei allen Textfeldern mit Höchstlänge, wie viel noch geht, und warum man nicht weitertippen kann
document.addEventListener('input',e=>{const f=e.target;if(!f.matches||!f.matches('textarea[maxlength],input[maxlength]'))return;
  const max=+f.getAttribute('maxlength');if(!max||max<100)return;const n=f.value.length;
  const host=f.parentElement&&f.parentElement.classList.contains('inrow')?f.parentElement:f;
  let c=host.nextElementSibling;if(!c||!c.classList.contains('cnt')){c=document.createElement('div');c.className='cnt';c.setAttribute('aria-live','polite');host.after(c)}
  c.hidden=n<max*.75;c.classList.toggle('max',n>=max);
  c.textContent=n>=max?`Maximale Länge erreicht (${max} Zeichen). Kürze etwas, um weiterzuschreiben.`:`${n} von ${max} Zeichen`});
