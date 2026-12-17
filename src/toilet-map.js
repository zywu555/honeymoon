// 🚻 Google Maps link for an event's toilet_note.
// ev.toilet_map (string) overrides the guess; toilet_map: "" hides the link.
// Concatenated into startTrip() by scripts/build.mjs, before today.js and p2p.js.
// Otherwise the first clause of the note that names a Latin-script place becomes the search, plus the city.
const CITIES=[
  {en:'Prague',keys:['布拉格','Prague','Praha']},
  {en:'Český Krumlov',keys:['CK小鎮','庫倫洛夫','Krumlov']},
  {en:'Hallstatt',keys:['哈修塔特','Hallstatt']},
  {en:'Vienna',keys:['維也納','Wien','Vienna']},
  {en:'Budapest',keys:['布達佩斯','Budapest']},
];
const cityOf=text=>CITIES.find(c=>c.keys.some(k=>text.includes(k)));
const LATIN=/[A-Za-zÀ-ž]{3,}/;
const HAN=/[\u3400-\u9fff]/;
const NOT_PLACE=/收費|免費|小時|CZK|HUF|€|\d:\d/;

// Split on a separator only outside （…） so a comma inside brackets stays in its part.
function splitTop(text,sep){
  const out=[''];
  let depth=0;
  for(const ch of text){
    if(ch==='（'||ch==='(') depth++;
    if(ch==='）'||ch===')') depth=Math.max(0,depth-1);
    if(ch===sep && depth===0) out.push(''); else out[out.length-1]+=ch;
  }
  return out;
}

function tidy(part){
  return part
    .replace(/[（(]([^）)]*)[）)]/g,(_,inner)=>' '+inner.split(/[，,、；：]/)[0]+' ')
    .replace(/\d{1,2}:\d{2}(\s*[–-]\s*\d{1,2}:\d{2})?/g,' ')
    .replace(/[−-]?\d+(／[−-]?\d+)?\s*樓|約?\s*\d+\s*公尺|\bFCSM\b/g,' ')
    .replace(/地下公廁|市營公廁|公共廁所|公廁|廁所/g,' WC ')
    .replace(/地鐵站|地鐵通道/g,' station ')
    .replace(/[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]+/g,' ')
    .replace(/\s+/g,' ').trim();
}

function clauseQuery(clause){
  const parts=splitTop(clause.trim().replace(/^[\u3400-\u9fff]{1,10}：/,'').replace(/^或\s*/,''),'，');
  const head=parts[0].split('或')[0];
  if(/未確認|未查證/.test(head.replace(/[（(][^）)]*[）)]/g,''))) return '';
  const name=LATIN.test(tidy(head))?tidy(head):'';
  const addr=parts[1] && !NOT_PLACE.test(parts[1]) && LATIN.test(tidy(parts[1]))?tidy(parts[1]):'';
  return [name,addr].filter(Boolean).join(' ');
}

function toiletQuery(note){
  const clauses=splitTop(String(note||'').replace(/^.*?建議廁所：/,''),'；').filter(c=>!/已關/.test(c));
  const open=clauses.filter(c=>!/才開/.test(c));
  for(const clause of [...open,...clauses]){
    const q=clauseQuery(clause);
    if(q) return q;
  }
  return '';
}

// City for each event of a day: "A → B" days switch to B after the first event that mentions B.
function eventCities(day){
  const names=String(day.city||'').split('→').map(s=>cityOf(s.trim()));
  const dest=names[names.length-1];
  let current=names[0];
  return (day.events||[]).map(ev=>{
    const here=current;
    if(dest && dest!==current && dest.keys.some(k=>String(ev.text||'').includes(k))) current=dest;
    return here;
  });
}

function toiletMapUrl(ev,city){
  if(!ev) return '';
  let q;
  if(typeof ev.toilet_map==='string') q=ev.toilet_map.trim();
  else {
    q=toiletQuery(ev.toilet_note);
    const c=cityOf(String(ev.toilet_note||'')) || city;
    if(q && !cityOf(q) && c) q+=' '+c.en;
  }
  return q?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q):'';
}

// The day that holds ev decides the city appended to the search.
function toiletMapFor(ev){
  const day=trip.days.find(d=>(d.events||[]).includes(ev));
  return toiletMapUrl(ev,day?eventCities(day)[day.events.indexOf(ev)]:undefined);
}
// 🚻 note plus a 「Google 地圖」 link that opens the search in the Maps app (new tab on desktop).
function toiletLine(ev,tag,cls){
  const line=add(tag,'🚻 '+ev.toilet_note+' ',cls);
  const url=toiletMapFor(ev);
  if(url){
    const link=anchor('📍 Google 地圖 ↗',url,'toilet-map',true);
    link.setAttribute('aria-label','在 Google 地圖找這個廁所');
    line.append(link);
  }
  return line;
}
