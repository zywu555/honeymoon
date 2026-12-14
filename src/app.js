const $ = id => document.getElementById(id);
const add = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
function anchor(label, href, cls, separate=false) {
  const node = add('a',label,cls);
  node.href=href;
  if (separate) {
    node.target='_blank';
    node.rel='noopener noreferrer';
  }
  return node;
}
const external=(label,url,kind)=> {
  const node=anchor(label+' ↗',url,'file',true);
  if(kind) node.dataset.kind=kind;
  return node;
};
const when=(date, zone)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,day:'2-digit',month:'2-digit',year:'numeric'}).format(date);
const fmt = value => value.slice(5).replace('-', '/');
const week = date => '日一二三四五六'[new Date(date+'T12:00:00Z').getUTCDay()];
const dateLabel=date=>fmt(date)+'（'+week(date)+'）';
const weatherCache=new Map();
const refs=[...trip.refs, ...['車票資料夾','Booking 訂單資料夾','餐廳訂位資料夾'].map((label,index)=>[label,trip.folders[index]])];
for(const [name,url] of refs) if(url) $('footer-links').append(anchor(name+' ↗',url,'',true));
const signOutButton=add('button','登出／清除資料','file sign-out');
signOutButton.type='button';
signOutButton.addEventListener('click',signOutAndClear);
$('footer-links').append(signOutButton);

// Extra links per day come from 行程.json: days[].links = [{"label","url","kind"}], plus {"flightTickets":true}
// to show the e-tickets and the boarding section that day. Until the itinerary has that field, the links the
// site used to show are used, matched by date so they stay on the right day if days are added or removed.
const legacyDayLinks=(()=>{
  const flights={flightTickets:true};
  const bkk={label:'布達佩斯 BKK',url:'https://go.bkk.hu/',kind:'車票'};
  return {
    '2026-12-17':[flights],
    '2026-12-18':[flights],
    '2026-12-23':[{label:'WESTbahn',url:'https://westbahn.at/en/',kind:'車票'},{label:'哈修塔特渡輪',url:'https://www.hallstattschifffahrt.at/en/',kind:'車票'}],
    '2026-12-26':[bkk],
    '2026-12-31':[bkk],
    '2027-01-01':[{label:'CAT 機場快線',url:'https://www.cityairporttrain.com/en/home',kind:'車票'},flights],
    '2027-01-02':[flights],
  };
})();
const dayLinks=day=>Array.isArray(day.links)?day.links:(legacyDayLinks[day.date]||[]);
const showsFlights=day=>dayLinks(day).some(link=>link.flightTickets);

const storageKey='winter-honeymoon-2026-checklists';
let checked={};
try { checked=JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
function checkRow(key,label,initial,update=()=>{}) {
  const labelNode=add('label',null,'check-row');
  const input=add('input');
  input.type='checkbox';
  input.checked=checked[key] ?? initial;
  input.addEventListener('change',()=>{
    checked[key]=input.checked;
    for(const other of document.querySelectorAll('input[data-check-key]')) {
      if(other.dataset.checkKey===key) other.checked=input.checked;
    }
    try { localStorage.setItem(storageKey,JSON.stringify(checked)); } catch {}
    update();
  });
  input.dataset.checkKey=key;
  labelNode.append(input,add('span',label));
  return labelNode;
}
function checklist(title,items,collapse=false,scope=title) {
  const card=add(collapse?'details':'article',null,'card check-card');
  const header=add(collapse?'summary':'div',null,collapse?'':'check-top');
  const count=add('span',null,'progress');
  header.append(collapse?document.createTextNode(title):add('h3',title),count);
  card.append(header);
  const inputs=[];
  const update=()=>{count.textContent=inputs.filter(input=>input.checked).length+' / '+inputs.length;};
  for(const [name,initial] of items) {
    const row=checkRow(scope+'/'+name,name,initial,update);
    inputs.push(row.firstElementChild);
    card.append(row);
  }
  update();
  return card;
}
$('check-cards').append(checklist('出發前清單',trip.prep),checklist('待辦事項',trip.todo));
for(const [title,entries] of Object.entries(trip.packing)) $('packing-cards').append(checklist(title,entries,true));
const departure=new Date(trip.timeline.departure);
const arrival=new Date(trip.timeline.arrival);
// Travel dates follow the itinerary's local calendar, independent of the phone's configured time zone.
const firstTravelDay=new Date(trip.timeline.firstTravelDay);
const firstEuropeDay=new Date(trip.timeline.firstEuropeDay);
const finalTravelDay=new Date(trip.timeline.finalTravelDay);
const afterTrip=new Date(trip.timeline.afterTrip);
function currentTravelDay(now=new Date()) {
  if(now<firstTravelDay || now>=afterTrip) return -1;
  const zone=now>=firstEuropeDay && now<finalTravelDay?trip.timeline.europeZone:'Asia/Taipei';
  const today=when(now,zone);
  return trip.days.findIndex(day=>day.date===today);
}
function countDown() {
  let rem=Math.ceil((departure-new Date())/60000);
  const output=$('countdown');
  output.textContent=rem>0?'距離出發 '+Math.floor(rem/1440)+' 天 '+Math.floor(rem%1440/60)+' 小時 '+rem%60+' 分':(Date.now()<arrival.getTime()?'旅程進行中':'旅程回憶');
  $('start-day').href='#'+trip.days[Math.max(0,currentTravelDay())].date;
}
countDown();
setInterval(countDown,30_000);

function flightTicketLinks() {
  const links=add('div',null,'flight-ticket-links');
  for(const ticket of trip.flightTickets) if(ticket.url) links.append(external(ticket.name+' 電子機票',ticket.url,'車票'));
  return links;
}
function bookingCredentials(){
  const details=add('details',null,'booking-credentials');
  const content=add('div',null,'booking-fields');
  const status=add('p',null,'fine');
  status.setAttribute('role','status');
  function field(label,value){
    const row=add('div',null,'booking-field');
    const text=add('div');
    const code=add('strong',value,'booking-value');
    text.append(add('small',label),code);
    const copy=add('button','複製','file booking-copy');
    copy.type='button';
    copy.setAttribute('aria-label','複製'+label);
    copy.addEventListener('click',async()=>{
      try {
        await navigator.clipboard.writeText(value);
        status.textContent='已複製'+label;
      } catch {
        const selection=window.getSelection();
        const range=document.createRange();
        range.selectNodeContents(code);
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent='已選取'+label+'，請以裝置的複製功能複製。';
      }
    });
    row.append(text,copy);
    return row;
  }
  const codeKey=BOOKING_CODE_KEY;
  const edit=add('form',null,'booking-field');
  const codeLabel=add('label','訂位代號');
  const input=add('input');
  input.type='text';
  input.autocomplete='off';
  input.autocapitalize='characters';
  input.maxLength=6;
  input.pattern='[A-Za-z0-9]{6}';
  input.placeholder='輸入 6 碼';
  codeLabel.append(input);
  const save=add('button','儲存在這支手機','file booking-copy');
  const clear=add('button','清除','file booking-copy');
  clear.type='button';
  clear.addEventListener('click',()=>{
    try { localStorage.removeItem(codeKey); } catch {}
    renderCode();
    status.textContent='已清除訂位代號。';
  });
  edit.append(codeLabel,save,clear);
  const codeDisplay=add('div');
  function renderCode(){
    let saved='';
    try { saved=localStorage.getItem(codeKey)||''; } catch {}
    codeDisplay.replaceChildren();
    if(saved){
      codeDisplay.append(field('訂位代號',saved));
      input.value=saved;
    } else input.value='';
  }
  edit.addEventListener('submit',event=>{
    event.preventDefault();
    const value=input.value.trim().toUpperCase();
    try {
      if(value) localStorage.setItem(codeKey,value);
      else localStorage.removeItem(codeKey);
      renderCode();
      status.textContent=value?'已存到這個瀏覽器。':'已清除訂位代號。';
    } catch {
      status.textContent='這個瀏覽器目前無法保存。';
    }
  });
  renderCode();
  details.addEventListener('toggle',()=>{if(details.open)renderCode()});
  content.append(edit,codeDisplay);
  for(const ticket of trip.flightTickets){
    const person=add('section',null,'booking-person');
    if(!ticket.surname || !ticket.givenName) continue;
    person.append(add('h4',ticket.name),field('英文姓',ticket.surname),field('英文名',ticket.givenName));
    content.append(person);
  }
  details.append(add('summary','訂位代號與英文姓名'),content,status);
  return details;
}
const checkins=trip.checkins.map(item=>({...item, opens:new Date(item.opens), closes:new Date(item.closes)}));
const checkinByFlight=new Map(checkins.map(item=>[item.flight,item]));
function calendarLink(checkin){
  const stamp=date=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const ics=[
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Honeymoon//Trip Check-in//ZH-TW',
    'BEGIN:VEVENT','UID:'+checkin.flight.toLowerCase()+'-checkin-'+stamp(checkin.opens)+'@pm-honeymoon.local',
    'DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(checkin.opens),
    'DTEND:'+stamp(new Date(checkin.opens.getTime()+15*60_000)),
    'SUMMARY:華航 '+checkin.flight+' 網路報到及選位開放',
    'DESCRIPTION:'+checkin.display,
    'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:'+checkin.flight+' 網路報到已開放',
    'END:VALARM','END:VEVENT','END:VCALENDAR',''
  ].join('\r\n');
  const link=anchor('加入行事曆 ↓','data:text/calendar;charset=utf-8,'+encodeURIComponent(ics),'file');
  link.download=checkin.flight+'-check-in.ics';
  return link;
}
function updateCheckinReminder(card,now=new Date()){
  const checkin=checkinByFlight.get(card.dataset.flight);
  const badge=card.querySelector('.checkin-state');
  const state=now>=checkin.closes?'closed':now>=checkin.opens?'open':'upcoming';
  if(card.dataset.state===state) return;
  card.dataset.state=state;
  badge.textContent={
    upcoming:'尚未開放',
    open:'已開放，可以報到與選位',
    closed:'網路報到時段已結束'
  }[state];
}
function checkinReminder(checkin){
  const card=add('aside',null,'card checkin-reminder');
  card.dataset.flight=checkin.flight;
  const badge=add('p',null,'checkin-state');
  badge.setAttribute('role','status');
  const actions=add('div',null,'checkin-actions');
  actions.append(external('華航網路報到',trip.checkinUrl),calendarLink(checkin));
  card.append(add('h3',checkin.flight+' '+checkin.direction+'報到提醒'),add('p',checkin.display.replace(' · ',' 開放 · '),'checkin-time'),badge,actions);
  updateCheckinReminder(card);
  return card;
}
for(const [index,card] of [...$('flights').querySelectorAll('.flight-body')].entries()) {
  const links=flightTicketLinks();
  if(links.childElementCount) card.append(add('p','每份 PDF 包含去回程','fine'),links);
  card.append(bookingCredentials(),checkinReminder(checkins[index]));
}
function updateCheckinReminders(){
  const now=new Date();
  for(const card of document.querySelectorAll('.checkin-reminder')) updateCheckinReminder(card,now);
}
setInterval(updateCheckinReminders,15_000);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden) updateCheckinReminders();
});

// Swipeable cover (CSS scroll-snap, no auto-play): dots under the photo, arrow buttons on computers.
function coupleCarousel(photos) {
  const box=$('cover-photo').parentElement;
  const n=photos.length;
  const label=i => '合照 '+(i+1)+'/'+n;
  const track=add('div',null,'couple-track');
  track.tabIndex=0;
  track.setAttribute('role','region');
  track.setAttribute('aria-roledescription','輪播');
  track.setAttribute('aria-label','我們的合照，左右滑動看 '+n+' 張');
  photos.forEach((photo,i) => {
    const slide=add('div',null,'couple-slide');
    slide.setAttribute('role','group');
    slide.setAttribute('aria-roledescription','照片');
    slide.setAttribute('aria-label',label(i));
    const img=i ? add('img') : $('cover-photo');
    img.src=photo.data;
    img.alt='我們的合照 '+(i+1)+'/'+n;
    img.draggable=false;
    slide.append(img);
    track.append(slide);
  });
  const dots=add('div',null,'couple-dots');
  const buttons=photos.map((_,i) => {
    const dot=add('button',null,'couple-dot');
    dot.type='button';
    dot.setAttribute('aria-label',label(i));
    dot.addEventListener('click',() => go(i));
    dots.append(dot);
    return dot;
  });
  const arrow=(text,step,cls) => {
    const b=add('button',text,'couple-arrow '+cls);
    b.type='button';
    b.setAttribute('aria-label',step<0?'上一張合照':'下一張合照');
    b.addEventListener('click',() => go(current+step));
    return b;
  };
  const prev=arrow('‹',-1,'prev');
  const next=arrow('›',1,'next');
  let current=-1;
  const show=i => {
    if(i===current) return;
    current=i;
    buttons.forEach((dot,j) => dot.setAttribute('aria-current',j===i?'true':'false'));
    prev.disabled=i===0;
    next.disabled=i===n-1;
  };
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function go(i) {
    i=Math.max(0,Math.min(n-1,i));
    track.scrollTo({left:i*track.clientWidth,behavior:reduced.matches?'auto':'smooth'});
    show(i);
  }
  let frame=0;
  track.addEventListener('scroll',() => {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(() => show(Math.max(0,Math.min(n-1,Math.round(track.scrollLeft/(track.clientWidth || 1))))));
  },{passive:true});
  box.prepend(track);
  box.append(prev,next,dots);
  box.classList.add('has-carousel');
  show(0);
}
function photoCredit(photo) {
  const text='照片來源';
  const a=anchor(text,photo.source,'cover-credit',true);
  a.title=[photo.title,photo.credit,photo.license].filter(Boolean).join(' · ');
  a.setAttribute('aria-label',a.title+'；開啟照片來源');
  return a;
}
function photoDetails(photo) {
  const item=add('p',null,'fine');
  item.append(document.createTextNode('照片：'+photo.title+' · '),anchor(photo.credit || 'Wikimedia Commons',photo.source,'',true));
  if (photo.license) {
    item.append(document.createTextNode(' · '),photo.licenseUrl?anchor(photo.license,photo.licenseUrl,'',true):document.createTextNode(photo.license));
  }
  return item;
}
// Their own photos (from Drive, optional) replace the stock cover photo and the cartoon; without them nothing changes.
const ownCovers=(trip.couple?.covers || []).filter(photo => photo.data);
const coverPhoto=ownCovers[0] || trip.coverPhoto || trip.photos[5];
$('cover-photo').src=coverPhoto.data;
$('cover-photo').alt=ownCovers.length ? '我們的合照' : coverPhoto.title;
if(ownCovers.length>1) coupleCarousel(ownCovers);
if(trip.couple?.avatar?.data) {
  const avatar=add('img',null,'couple-avatar');
  avatar.src=trip.couple.avatar.data;
  avatar.alt='我們';
  avatar.width=avatar.height=320;
  $('cover').querySelector('.wedding-art')?.replaceWith(avatar);
}
if(!ownCovers.length && coverPhoto.source) {
  $('cover-credit').replaceWith(photoCredit(coverPhoto));
  const attribution=photoDetails(coverPhoto);
  attribution.classList.add('cover-attribution');
  $('cover').after(attribution);
} else {
  $('cover-credit').remove();
}
for(const day of trip.days){
  const listing=anchor(null,'#'+day.date,'summary-day');
  const description=add('div');
  description.append(add('strong',day.title),add('small',day.city));
  listing.append(add('span',dateLabel(day.date),'stamp'),description,add('span','→','arrow'));
  $('all-grid').append(listing);
}

function block(title,description) {
  const section=add('section');
  const head=add('div',null,'intro');
  head.append(add('h2',title));
  if(description) head.append(add('p',description));
  section.append(head);
  return section;
}
function giftCard(key) {
  const {title,items}=trip.shopping[key];
  const card=add('article',null,'card detail-card');
  const list=add('ul',null,'gift-list');
  card.append(add('h3',title),list);
  for (const [name,initial,source,extra,url] of items) {
    const row=add('li',null,'gift-row');
    const check=checkRow('伴手禮/'+key+'/'+name,name,initial);
    check.lastElementChild.append(add('small',' · '+[source,extra].filter(Boolean).join('・')));
    const reference=shoppingReference(name);
    productReferenceText(check.lastElementChild,reference);
    row.classList.toggle('has-product-photo',Boolean(reference.photo));
    if(reference.photo) row.append(productThumb(reference.photo));
    row.append(check);
    if(url) row.append(anchor('來源 ↗',url,'source',true));
    list.append(row);
  }
  return card;
}
function marketCard(key) {
  const [stores,products,sources]=trip.markets[key];
  const card=add('article',null,'card detail-card');
  const list=add('ul',null,'market-list');
  const links=add('div',null,'links');
  for(const item of products){
    const row=add('li',null,'market-product');
    const reference=shoppingReference(item);
    const name=add('span',item);
    productReferenceText(name,reference);
    if(reference.photo) row.append(productThumb(reference.photo));
    if(/dreher.*soproni/i.test(item) && trip.products.soproni) {
      row.append(productThumb(trip.products.soproni));
      name.append(add('small','另一款實照：'+trip.products.soproni.label,'product-label'));
    }
    row.append(name);
    list.append(row);
  }
  for(const [label,url] of sources) links.append(external(label,url));
  card.append(add('h3',trip.shopping[key].title+'超商必買'),add('p',stores,'fine'),list,links);
  return card;
}
for(const key of Object.keys(trip.shopping)){
  $('gift-grid').append(giftCard(key),marketCard(key));
}
$('all-gifts').append(add('p','酒類、肉品、乳製品與生鮮請先查入境規定；需冷藏的品項可在當地享用。','fine'));

const colors={'飛機':'plane','火車':'rail','巴士':'bus','接駁車':'bus','渡輪':'move','機場快線':'rail','地鐵':'move','電車':'bus','計程車':'plane','步行':'walk'};
function eventRow(event) {
  const row=add('li',null,'event');
  const body=add('div',null,'event-body');
  const tags=add('div',null,'tags');
  if(event.tags.length) for (const label of event.tags) tags.append(add('span',label,'tag '+(colors[label]||'move')));
  else tags.append(add('span',event.kind,'tag '+({'住宿':'sleep','餐廳':'food','甜點咖啡':'food'}[event.kind] || '')));
  if (event.must) tags.append(add('span','必去','tag must'));
  body.append(tags,add('p',event.text));
  if(event.note) body.append(add('p',event.note,'note'));
  if(event.links.length) {
    const links=add('div',null,'attached');
    for(const l of event.links) links.append(external(l.label,l.url,l.kind));
    body.append(links);
  }
  row.append(add('div',event.time,'event-time'),body);
  return row;
}
function staysFor(date) {
  return trip.stays.filter(s=>s.start<=date && date<=s.end);
}
function stayCard(stay,date) {
  const card=add('article',null,'card detail-card');
  const role=date===stay.start?'今日入住':date===stay.end?'今日退房':'今日續住';
  const period=fmt(stay.start)+'–'+fmt(stay.end)+' · '+role;
  const address=add('p',stay.address,'address');
  const times=add('p',null,'stay-times');
  if(date===stay.start || date!==stay.end) times.append(add('span','入住 '+(stay.checkin || '請查訂單')));
  if(date===stay.end) times.append(add('span','退房 '+(stay.checkout || '請查訂單')));
  const links=add('div',null,'links');
  if(stay.url) links.append(external(stay.bookingSource==='filename'?'開啟訂單（依檔名）':'開啟 Booking 訂單',stay.url,'住宿'));
  links.append(external('地圖','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([stay.name,stay.address].filter(Boolean).join(' '))));
  card.append(add('p',period,'stay-date'),add('h3',stay.name),address,times);
  if(stay.fileTitle) card.append(add('p',stay.fileTitle,'fine'));
  if(stay.note)card.append(add('p',stay.note,'fine'));
  card.append(links);
  return card;
}
function menuCard(name,menu) {
  const card=add('article',null,'card detail-card');
  const list=add('ul',null,'dishes');
  card.append(add('h3',name),add('p',menu.time,'menu-meta'),list);
  for(const [mark,zh,en,local,price] of menu.dishes) {
    const item=add('li');
    const descriptions=add('div');
    const title=add('strong');
    title.append(add('span',mark,'dish-mark'),document.createTextNode(zh));
    descriptions.append(title,add('small',en),add('small',local));
    item.append(descriptions,add('span',price,'price'));
    list.append(item);
  }
  if(menu.info) {
    const [fee,note,refs]=menu.info;
    const details=add('details');
    details.append(add('summary',fee||'餐點備註','fine'));
    if(note) details.append(add('p',note,'fine'));
    const links=add('div',null,'links');
    for(const [label,url] of refs) links.append(external(label,url));
    if(links.childElementCount) details.append(links);
    card.append(details);
  }
  return card;
}

const weatherNames={0:'晴朗',1:'大致晴朗',2:'局部多雲',3:'陰天',45:'有霧',48:'凍霧',51:'小毛雨',53:'毛雨',55:'強毛雨',56:'凍毛雨',57:'凍毛雨',61:'小雨',63:'中雨',65:'大雨',66:'凍雨',67:'凍雨',71:'小雪',73:'中雪',75:'大雪',77:'雪粒',80:'陣雨',81:'陣雨',82:'強陣雨',85:'陣雪',86:'強陣雪',95:'雷雨',96:'雷雨伴冰雹',99:'雷雨伴冰雹'};
async function fetchJson(url) {
  const response=await fetch(url,{signal:AbortSignal.timeout(9500)});
  if(!response.ok) throw Error('連線失敗');
  return response.json();
}
function formatWeather(key,date,output,icon) {
  const [name,lat,lon,zone]=trip.locations[key];
  if(date<when(new Date(),zone)){
    output.textContent='此日期已過，預報已結束。';
    return;
  }
  if(!weatherCache.has(key)){
    const params=new URLSearchParams({latitude:lat,longitude:lon,timezone:zone,forecast_days:16,daily:'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max'});
    const promise=fetchJson('https://api.open-meteo.com/v1/forecast?'+params);
    weatherCache.set(key,promise);
    promise.catch(()=>weatherCache.delete(key));
  }
  weatherCache.get(key).then(({daily})=>{
    const i=daily.time.indexOf(date);
    if(i<0 || daily.weather_code[i]==null || daily.temperature_2m_min[i]==null || daily.temperature_2m_max[i]==null){
      output.textContent='尚未進入可預報範圍。';
      return;
    }
    const rain=daily.precipitation_probability_max[i];
    const sky=weatherNames[daily.weather_code[i]] || '查看天氣來源';
    if(icon) {
      const code=daily.weather_code[i];
      icon.textContent=code===0?'☀️':code<45?'☁️':code<51?'🌫️':code>=95?'⛈️':((code>=71 && code<=77)||code===85||code===86)?'❄️':'🌧️';
      icon.setAttribute('aria-hidden','true');
    }
    output.textContent=sky+' '+Math.round(daily.temperature_2m_min[i])+'～'+Math.round(daily.temperature_2m_max[i])+'°C'+(rain==null?'':' · 降水'+rain+'%');
  }).catch(()=>{output.textContent='暫時取不到預報；可開啟天氣來源。';});
}
function bulletNews(items,holder) {
  const list=add('ul');
  for(const item of items){
    const row=add('li');
    const headline=anchor(item.titleZh || item.title,item.url,'',true);
    row.append(headline);
    if(item.titleZh && item.titleZh!==item.title){
      const original=add('details');
      original.append(add('summary','原文'),add('p',item.title));
      row.append(original);
    }
    if(item.time || item.source) row.append(add('time',[item.time?.slice(0,10),item.source].filter(Boolean).join(' · ')));
    list.append(row);
  }
  if(list.childElementCount) holder.append(list);
}
const newsDate=trip.news.observed?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric'}).format(new Date(trip.news.observed)):'';
function liveBlock(index) {
  const day=trip.days[index];
  const [key,route,provider,providerUrl]=trip.plan[index];
  const [name,,,,query,country]=trip.locations[key];
  const section=block('途中資訊','新聞是出發前整理的，標題附中文機器翻譯，可展開看原文。');
  const grid=add('div',null,'live-grid');
  grid.classList.add('plain-live');
  const news=add('article',null,'card live-card');
  const transport=add('article',null,'card live-card');
  const newsUrl='https://news.google.com/search?'+new URLSearchParams({q:query+' transport travel safety',hl:'en',gl:country,ceid:country+':en'});
  const currentNews=add('div');
  news.append(add('h3','當地重要消息'),add('p',name+' · 交通、天氣與安全消息'),currentNews,external('看最新的當地新聞',newsUrl));
  transport.append(add('h3','即將前往的交通'),add('p',route),add('p','停駛、誤點或改道，請點營運方查即時狀態。','fine'),external(provider,providerUrl,'車票'));
  for(const link of dayLinks(day)) if(link.url) transport.append(external(link.label,link.url,link.kind||'車票'));
  const stored=trip.news.cities[key] || [];
  if(stored.length){
    currentNews.append(add('p','出發前整理的新聞'+(newsDate?'（'+newsDate+'）':''),'fine'));
    bulletNews(stored,currentNews);
  }else currentNews.append(add('p','點下方連結看最新消息。','fine'));
  grid.append(news,transport);
  section.append(grid);
  return section;
}

function renderDay(index) {
  const day=trip.days[index];
  const photo=trip.photos[index];
  const screen=$('daily');
  const cover=add('figure',null,'cover daily-cover');
  if(photo?.data) {
    const img=add('img');
    img.src=photo.data;
    img.alt=photo.title;
    cover.append(img,photoCredit(photo));
  }
  cover.append(add('div',null,'cover-shade'));
  const caption=add('figcaption');
  caption.append(add('p',dateLabel(day.date)+'　·　'+day.city,'subdate'),add('h1',day.title,'daily-title'));
  if(photo?.data) caption.append(add('p',photo.title));
  cover.append(caption);
  const controls=add('div',null,'daily-control');
  controls.append(index>0?anchor('← 前一天','#'+trip.days[index-1].date):add('span'),anchor('回到總表','#overview'),index<trip.days.length-1?anchor('後一天 →','#'+trip.days[index+1].date):add('span'));
  const itinerary=block('今日行程');
  if(day.note) itinerary.append(add('p',day.note,'day-note'));
  const quick=add('div',null,'day-tools');
  for(const ev of day.events) for(const link of ev.links) quick.append(external(link.label,link.url,link.kind));
  for(const stay of staysFor(day.date)) if(stay.url) quick.append(external((stay.end===day.date?'退房 · ':'住宿 · ')+stay.name,stay.url,'住宿'));
  if(showsFlights(day)) quick.append(...flightTicketLinks().children);
  const quickCard=add('details',null,'card detail-card quick-card');
  quickCard.append(add('summary','今日票券與訂位 · '+quick.childElementCount+' 份'),quick);
  const timeline=add('ol',null,'timeline');
  for(const event of day.events) timeline.append(eventRow(event));
  itinerary.append(timeline);
  const prep=block('前一晚與今晚的提醒');
  const prepGrid=add('div',null,'detail-grid');
  prepGrid.append(checklist('前一晚準備 · 今日使用',trip.plan[index][4].map(x=>[x,false]),false,'提醒/'+day.date));
  if(index+1<trip.days.length){
    const next=trip.days[index+1];
    prepGrid.append(checklist('今晚準備 · '+fmt(next.date)+' 使用',trip.plan[index+1][4].map(x=>[x,false]),false,'提醒/'+next.date));
  }
  prep.append(prepGrid);
  const staySection=block('當日住宿','住宿日期與入住／退房時間依 Booking 訂單。');
  const stayGrid=add('div',null,'detail-grid');
  for(const s of staysFor(day.date)) stayGrid.append(stayCard(s,day.date));
  if(!stayGrid.childElementCount) {
    const missing=add('article',null,'card detail-card');
    missing.append(add('p','這一天沒有對應的住宿訂單。'));
    if(trip.folders[1]) missing.append(external('查看住宿資料夾',trip.folders[1],'住宿'));
    stayGrid.append(missing);
  }
  staySection.append(stayGrid);
  const food=block('餐廳必點','英文與原文可直接出示給店員。金額依點餐表，節日菜單與服務費請以店家當日資訊為準。');
  const menuGrid=add('div',null,'detail-grid menu-grid');
  for(const [name,menu] of Object.entries(trip.foods[day.date]||{})) menuGrid.append(menuCard(name,menu));
  if(!menuGrid.childElementCount) menuGrid.append(add('p','點餐表這一天沒有指定餐廳。','card detail-card'));
  food.append(menuGrid);
  const gifts=block('今日伴手禮與超商','點商品照片可放大，並核對包裝名稱。');
  const giftsGrid=add('div',null,'detail-grid');
  for(const key of trip.scope[index]) giftsGrid.append(giftCard(key),marketCard(key));
  if(!giftsGrid.childElementCount) giftsGrid.append(add('p','這一天未安排當地採買。','card detail-card'));
  else gifts.append(add('p','生鮮、肉類、酒類與冷藏品購買前可先查入境規定。','fine'));
  gifts.append(giftsGrid);
  itinerary.classList.add('travel-section');
  itinerary.insertBefore(transportDeck(index,day),timeline);
  const folds=add('div',null,'fold-stack');
  const jump=add('button','餐廳・住宿・提醒 ↓','file trip-jump');
  jump.type='button';
  jump.addEventListener('click',()=>folds.scrollIntoView());
  itinerary.firstElementChild.append(jump);
  folds.append(fold('景點與活動票券',citySpots(index)),fold('住宿與訂房',staySection),
    fold('餐廳必點',food),fold('前一晚與今晚提醒',prep),fold('伴手禮與超商',gifts),
    fold('途中資訊・新聞'+(newsDate?'（'+newsDate+' 整理）':'')+'與交通',liveBlock(index)));
  if(showsFlights(day)) folds.append(fold('登機與入境資訊',boardingSection()));
  screen.replaceChildren(cover,controls,weatherStrip(index));
  const dayCheckin=checkins.find(item=>item.day===day.date);
  if(dayCheckin){
    const reminder=checkinReminder(dayCheckin);
    reminder.append(bookingCredentials());
    screen.append(reminder);
  }
  screen.append(itinerary);
  if(quick.childElementCount) screen.append(quickCard);
  screen.append(folds);
  if(photo?.data) screen.append(photoDetails(photo));
}
let view=-2;
function setView(scroll=false){
  const id=location.hash.slice(1);
  const index=trip.days.findIndex(d=>d.date===id);
  if(view===index && !scroll) return;
  view=index;
  $('overview').hidden=index>=0;
  $('daily').hidden=index<0;
  $('overview-link').setAttribute('aria-current',index<0?'page':'false');
  if(index>=0) renderDay(index);
  for(const [dayIndex, links] of dateLinks) {
    for(const link of links) {
      if(dayIndex===index) link.setAttribute('aria-current','date');
      else link.removeAttribute('aria-current');
    }
  }
  if(scroll) {
    if(index>=0) $('daily').scrollIntoView({block:'start',behavior:'instant'});
    else window.scrollTo({top:0,behavior:'instant'});
  }
}
window.addEventListener('hashchange',()=>setView(true));
for(const link of document.querySelectorAll('[data-go]')){
  link.addEventListener('click',event=>{
    event.preventDefault();
    const target=link.dataset.go;
    if(['lists','boarding','spots'].includes(target) && view>=0){
      history.pushState(null,'','#overview');
      setView();
    }
    $(target).scrollIntoView();
  });
}
const dateLinks=new Map();
// Calendar: one cell per day, Monday to Sunday. trip.dateRows ([[city,[day indexes]],…] per group) tells which
// city each day belongs to; a day listed under two cities is a travel day and reads 「甲→乙」.
function citiesOfDay(index){
  const groups=[];
  for(const places of trip.dateRows) for(const [city,indices] of places) if(indices.includes(index)) groups.push([city,indices]);
  const order=([,indices])=>indices.includes(index-1)?0:indices.includes(index+1)?2:1;
  const names=groups.map((group,n)=>[order(group),n,group[0]]).sort((x,y)=>x[0]-y[0]||x[1]-y[1]).map(x=>x[2]);
  const cities=[...new Set(names)];
  return cities.length?cities:[trip.days[index].city];
}
const cityTint=new Map();
const calendarCells=(()=>{
  const dayOf=new Map(trip.days.map((day,i)=>[day.date,i]));
  const monday=date=>(new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
  const step=(date,n)=>new Date(new Date(date+'T12:00:00Z').getTime()+n*864e5).toISOString().slice(0,10);
  const dates=trip.days.map(day=>day.date).sort();
  const first=dates[0], last=dates[dates.length-1];
  const cells=[];
  for(let n=0;n<monday(first);n++) cells.push(null);
  for(let date=first;date<=last;date=step(date,1)) cells.push(dayOf.has(date)?dayOf.get(date):null);
  while(cells.length%7) cells.push(null);
  return cells;
})();
const calendar=$('date-list');
for(const name of '一二三四五六日') calendar.append(add('span',name,'cal-weekday'));
calendar.lastElementChild.classList.add('cal-weekday-end');
calendar.children[5].classList.add('cal-weekday-end');
let previousMonth='';
for(const i of calendarCells){
  if(i===null){
    const blank=add('span',null,'cal-blank');
    blank.setAttribute('aria-hidden','true');
    calendar.append(blank);
    continue;
  }
  const day=trip.days[i];
  const cities=citiesOfDay(i);
  for(const city of cities) if(!cityTint.has(city)) cityTint.set(city,cityTint.size%6);
  const month=day.date.slice(5,7);
  const link=anchor(null,'#'+day.date,'cal-day');
  link.dataset.date=day.date;
  link.setAttribute('aria-label',cities.join('到')+' '+dateLabel(day.date)+' '+day.title);
  link.append(add('strong',month!==previousMonth?fmt(day.date).replace(/(^|\/)0/g,'$1'):String(+day.date.slice(8)),'cal-num'));
  previousMonth=month;
  const place=add('small',null,'cal-city');
  for(const city of cities) place.append(add('span',(place.childElementCount?'→':'')+city));
  link.append(place);
  const tints=cities.map(city=>'var(--tint-'+cityTint.get(city)+')');
  link.style.setProperty('--cell-bg',tints.length>1?'linear-gradient(135deg,'+tints[0]+' 50%,'+tints[tints.length-1]+' 50%)':tints[0]);
  if(cities.length>1) link.classList.add('cal-change');
  calendar.append(link);
  dateLinks.set(i,[link]);
}

// Back-to-top button: shows once the calendar has scrolled away, and sits above the footer instead of over it.
const toTop=$('to-top');
let toTopQueued=false;
function placeToTop(){
  toTopQueued=false;
  const away=$('dates').getBoundingClientRect().bottom<0;
  toTop.hidden=!away;
  const footerTop=document.querySelector('footer').getBoundingClientRect().top;
  toTop.style.setProperty('--lift',Math.max(0,window.innerHeight-footerTop)+'px');
}
const queueToTop=()=>{ if(!toTopQueued){ toTopQueued=true; requestAnimationFrame(placeToTop); } };
window.addEventListener('scroll',queueToTop,{passive:true});
window.addEventListener('resize',queueToTop);
toTop.addEventListener('click',()=>{
  const calm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({top:0,behavior:calm?'instant':'smooth'});
});
placeToTop();

function routeUrl(origin,destination){
  return 'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin,destination,travelmode:'transit'});
}
function weatherStrip(index){
  const strip=add('section',null,'today-weather');
  strip.setAttribute('aria-label','當日與明日天氣');
  for(let step=0;step<2;step++){
    const line=add('div',null,'weather-strip-line');
    const target=index+step;
    const day=trip.days[target];
    line.append(add('span','◈','wx-icon'),add('strong',step===0?'當日 '+fmt(day.date):day?'明日 '+fmt(day.date):'明日'));
    if(day){
      const key=trip.plan[target][0];
      const state=add('span','查詢中…','forecast');
      const icon=line.firstElementChild;
      line.append(add('small',trip.locations[key][0]),state);
      formatWeather(key,day.date,state,icon);
    } else line.append(add('span','旅程已結束。'));
    strip.append(line);
  }
  return strip;
}
function fold(label,section){
  const details=add('details',null,'card fold');
  const summary=add('summary',label);
  details.append(summary,section);
  return details;
}
function transportDeck(index, day){
  const wrap=add('div',null,'transit-deck');
  const tickets=day.events.flatMap(e=>e.links.filter(l=>l.kind==='車票').map(l=>[l,e.time]));
  if(tickets.length){
    const card=add('article',null,'card ticket-strip');
    const links=add('div',null,'links');
    const lead=add('strong','已購車票');
    for(const [l,time] of tickets) {
      const specific= l.detail ? l.detail : l.label.includes('WESTbahn') ? '10:37–12:22' : l.label.includes('ÖBB') ? 'Hallstatt → Attnang-Puchheim' : time;
      links.append(external(l.label+' · '+specific,l.url,'車票'));
    }
    card.append(lead,links);
    wrap.append(card);
  }
  const transfer=add('details',null,'card transit-routes');
  transfer.append(add('summary','點對點交通 · '+trip.routes[index].length+' 段'));
  for(const [time,origin,destination,directions] of trip.routes[index]){
    const row=add('article',null,'ride');
    row.append(add('span',time,'route-time'),add('h3',origin+' → '+destination),add('p',directions),external('開啟即時路線',routeUrl(origin,destination),'車票'));
    transfer.append(row);
  }
  wrap.append(transfer);
  if(trip.passRegions[index].length){
    const pass=add('details',null,'card transit-pass');
    pass.append(add('summary','市區交通券 · 三日券／兩日票種'));
    for(const key of trip.passRegions[index]){
      const [name,brief,source]=trip.passes[key];
      const section=add('article',null,'ride');
      section.append(add('h3',name),add('p',brief),external('官方票種',source,'車票'));
      pass.append(section);
    }
    wrap.append(pass);
  }
  return wrap;
}
function citySpots(index){
  const section=block('景點索引','時間以行程及票面為準。');
  const grid=add('div',null,'detail-grid');
  for(const [i,time,name,local,status,note,place,site,keyword] of trip.attractions){
    if(index!==null && i!==index) continue;
    const card=add('article',null,'card detail-card spot-card');
    const linked=keyword ? trip.days[i].events.flatMap(e=>e.links.filter(l=>l.kind!=='車票' && l.label.includes(keyword))) : [];
    card.append(add('p',dateLabel(trip.days[i].date)+' · '+time,'spot-date'),add('h3',name),add('p',local,'fine'),add('p',status,'status'),add('p',note));
    const links=add('div',null,'links');
    if(index===null) links.append(anchor('當日行程 →','#'+trip.days[i].date,'file'));
    links.append(external('景點資訊',site),external('地圖','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place)));
    for(const link of linked) links.append(external(link.label,link.url,link.kind));
    card.append(links);
    grid.append(card);
  }
  if(!grid.childElementCount) grid.append(add('p','這一天沒有另列預約景點。','fine'));
  section.append(grid);
  return section;
}
function boardingSection(){
  const section=block('登機與入境','航空公司、個人行李額度與班機時間請以電子機票為準。');
  const grid=add('div',null,'detail-grid');
  for(const [label,notes,sources] of trip.boarding){
    const card=add('article',null,'card detail-card');
    const list=add('ul',null,'crew-list');
    for(const note of notes) list.append(add('li',note));
    const links=add('div',null,'links');
    for(const [text,url] of sources) links.append(external(text,url));
    card.append(add('h3',label),list,links);
    grid.append(card);
  }
  section.append(grid);
  return section;
}
$('spots').replaceChildren(...citySpots(null).childNodes);
$('boarding').replaceChildren(...boardingSection().childNodes);

if(!location.hash) {
  const today=currentTravelDay();
  if(today>=0) history.replaceState(null,'','#'+trip.days[today].date);
}
setView(Boolean(location.hash && location.hash!=='#overview'));
