// 今日行程 panel on the day page. Everything the day page used to scatter over 今日票券與訂位, 已購車票, 點對點交通,
// 景點與活動票券, 住宿與訂房 and 登機 now hangs off one timeline item per event. It is derived from the data already
// loaded (events, links, stays, routes, attractions, flight tickets), so 行程.json needs no new fields.
// Pilot distance/time labels live here until they move into the itinerary data.
const TP_ESTIMATES=[
  {date:'2026-12-24',from:'Schönbrunn',label:'到晚餐 Plachutta Wollzeile',text:'約 6.6 公里 / 30 分鐘',how:'U4 直達'},
];
const TP_MOVE={'飛機':'✈️','火車':'🚆','機場快線':'🚆','地鐵':'🚇','巴士':'🚌','接駁車':'🚌','電車':'🚋','渡輪':'⛴️','計程車':'🚕','步行':'🚶'};
const tpEstimate=(date,origin)=>TP_ESTIMATES.find(e=>e.date===date && origin.includes(e.from));
function tpClock(time){
  const found=[...String(time).matchAll(/(\d{1,2}):(\d{2})/g)].map(m=>Number(m[1])*60+Number(m[2]));
  if(found.length){
    const start=found[0];
    let end=found.length>1?found[1]:start+45;
    if(end<start) end+=1440;
    return {start,end};
  }
  const loose=/早上|上午|早餐/.test(time)?480:/下午|午後/.test(time)?840:/晚上/.test(time)?1200:null;
  return loose===null?null:{start:loose,end:loose+60};
}
function tpWindow(time){
  if(/\d{1,2}:\d{2}/.test(time)){ const c=tpClock(time); return [c.start-120,c.start+240]; }
  if(/早上|上午|早餐後/.test(time)) return [0,720];
  if(/午後|下午|午餐後|中午/.test(time)) return [720,1080];
  if(/晚上/.test(time)) return [1080,1440];
  return null;
}
const tpWords=text=>new Set((String(text).match(/[A-Za-z]\d+|[A-Za-zÀ-ž]{3,}/g)||[]).map(w=>w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')));
const tpShort=text=>text.length>20?text.slice(0,20)+'…':text;
function tpType(ev){
  if(ev.kind==='住宿') return 'stay';
  if(ev.kind==='交通') return 'transport';
  if(ev.kind==='餐廳' || ev.kind==='甜點咖啡' || /【(早|午|晚)餐】/.test(ev.text)) return 'meal';
  if(ev.kind==='準備') return 'prep';
  return 'sight';
}
function tpIcon(item){
  if(item.flight) return '✈️';
  if(item.type==='transport'){
    for(const tag of item.ev.tags) if(TP_MOVE[tag]) return TP_MOVE[tag];
    return '🧭';
  }
  return {stay:'🏨',meal:item.ev&&item.ev.kind==='甜點咖啡'?'☕':'🍽️',sight:'📍',prep:'📝',route:'🧭',pass:'🎫'}[item.type]||'📍';
}
function tpLink(label,url,kind){
  const node=anchor(label+' ↗',url,'tp-btn',true);
  if(kind) node.dataset.kind=kind;
  return node;
}
// 今日票券與訂位 is split into three groups by the same ticket kind that colours the 開啟 button:
// 車票 (blue: trains, flights, ferries) → 交通, 住宿 (green: check-in / check-out) → 住宿, everything else
// (餐廳 pink, 活動／景點 yellow) → 景點・餐廳.
const TP_TICKET_GROUPS=[
  {key:'transport',title:'交通',short:'交通',icon:'🚆'},
  {key:'sight',title:'景點・餐廳',short:'景點餐廳',icon:'🎟️'},
  {key:'stay',title:'住宿',short:'住宿',icon:'🏨'},
];
// 本日貨幣 line on the day page, derived from the day's cities (citiesOfDay in app.js, the calendar's 甲→乙 order).
// Taiwan-side legs (出發 / 返台) are left out on purpose; any other unknown city shows nothing and warns once.
const TP_CURRENCY={CZK:'克朗 CZK',EUR:'歐元 EUR',HUF:'福林 HUF'};
const TP_CITY_CURRENCY={
  '布拉格':'CZK','波傑布拉迪':'CZK','Poděbrady':'CZK','CK 小鎮':'CZK','CK小鎮':'CZK','庫倫洛夫':'CZK','克倫洛夫':'CZK',
  '哈修塔特':'EUR','哈修斯塔特':'EUR','哈爾施塔特':'EUR','維也納':'EUR','薩爾斯堡':'EUR','林茲':'EUR',
  '布達佩斯':'HUF',
};
const TP_NO_CURRENCY=new Set(['出發','返台','台灣','台北','桃園']);
const tpCurrencyWarned=new Set();
function tpDayCurrency(index){
  const codes=[];
  for(const city of citiesOfDay(index)){
    const code=TP_CITY_CURRENCY[city];
    if(!code){
      if(!TP_NO_CURRENCY.has(city) && !tpCurrencyWarned.has(city)){ tpCurrencyWarned.add(city); console.warn('本日貨幣：找不到城市「'+city+'」的貨幣，先不顯示'); }
      continue;
    }
    if(codes[codes.length-1]!==code) codes.push(code);
  }
  return codes.length?'本日貨幣：'+codes.map(code=>TP_CURRENCY[code]).join(' → '):'';
}
const tpTicketGroup=ticket=>ticket.kind==='車票'?'transport':ticket.kind==='住宿'?'stay':'sight';
// Phone layout of the three groups. 'stack' (A, default): groups one under another; 'cols' (B): three narrow
// columns on phones too. Desktop (900px and up) always shows three columns. ?tickets=cols or ?tickets=stack overrides.
const TP_TICKET_LAYOUT='cols';
// B on phones: each column gets a share of the width by how long its labels are, so long hotel or show names get more room.
const tpTextWidth=text=>[...String(text)].reduce((sum,ch)=>sum+(/[\u2e80-\uffff]/.test(ch)?1:.56),0);
function tpColumnWeight(members){
  const average=members.reduce((sum,t)=>sum+tpTextWidth(tpTicketName(t))+tpTextWidth(t.leg)*.35,0)/members.length;
  return Math.min(Math.max(average,8),20).toFixed(1);
}
// B on phones: cards in all columns share the height of the tallest one, re-measured when the width changes.
function tpEqualizeCards(groups){
  let lastWidth=-1;
  const run=()=>{
    const rows=[...groups.querySelectorAll('.tp-strip-row')];
    for(const row of rows) row.style.minHeight='';
    if(groups.dataset.layout!=='cols' || innerWidth>=900) return;
    const tallest=Math.max(...rows.map(row=>row.getBoundingClientRect().height));
    if(tallest>0) for(const row of rows) row.style.minHeight=tallest+'px';
  };
  new ResizeObserver(entries=>{
    const width=Math.round(entries[0].contentRect.width);
    if(width===lastWidth) return;
    lastWidth=width;
    requestAnimationFrame(run);
  }).observe(groups);
}
function tpTicketLayout(){
  const wanted=new URLSearchParams(location.search).get('tickets');
  return wanted==='cols' || wanted==='stack'?wanted:TP_TICKET_LAYOUT;
}
// Ticket panel names: drop the 「住宿・」「退房・」 prefix and trim long stay names. Display only; the full name stays in the title attribute.
function tpTicketName(ticket){
  let name=ticket.label.replace(/^(住宿|退房)\s*[・·]\s*/,'');
  if(ticket.kind==='住宿') name=name.split(/\s+[-–—]\s+|[,，(（]/)[0].replace(/\s+(B&B|Urban Stay)$/i,'').trim()||name;
  return name;
}
function tpTicket(ticket){
  const node=anchor('',ticket.url,'tp-ticket',true);
  if(ticket.kind) node.dataset.kind=ticket.kind;
  const text=add('span',null,'tp-ticket-text');
  const title=add('strong',tpTicketName(ticket));
  title.title=ticket.label;
  text.append(title);
  if(ticket.detail) text.append(add('span',ticket.detail,'tp-sub'));
  text.append(add('span','對應：'+ticket.leg,'tp-sub tp-leg'));
  node.append(text,add('span','↗','tp-go'));
  return node;
}
function tpRoute(date,route){
  const [time,origin,destination,directions]=route;
  const card=add('div',null,'tp-route');
  card.append(add('span',time,'tp-sub'),add('strong',origin+' → '+destination,'tp-route-title'),add('p',directions));
  const estimate=tpEstimate(date,origin);
  if(estimate){
    const box=add('div',null,'tp-est');
    box.append(add('strong','⏱ '+estimate.label),add('span',estimate.text+' · '+estimate.how));
    card.append(box);
  }
  card.append(tpLink('開啟即時路線',routeUrl(origin,destination),'車票'));
  return card;
}
function tpStay(stay,date){
  const role=date===stay.start?'今日入住':date===stay.end?'今日退房':'今日續住';
  const card=add('div',null,'tp-stay');
  card.append(add('span',fmt(stay.start)+'–'+fmt(stay.end)+' · '+role,'tp-sub'),add('strong',stay.name,'tp-route-title'));
  if(stay.address) card.append(add('p',stay.address));
  const times=add('p',null,'tp-times');
  if(date===stay.start || date!==stay.end) times.append(add('span','入住 '+(stay.checkin || '請查訂單')));
  if(date===stay.end) times.append(add('span','退房 '+(stay.checkout || '請查訂單')));
  card.append(times);
  if(stay.fileTitle) card.append(add('p',stay.fileTitle,'tp-sub'));
  if(stay.note) card.append(add('p',stay.note,'tp-sub'));
  const actions=add('div',null,'tp-actions');
  actions.append(tpLink('地圖','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([stay.name,stay.address].filter(Boolean).join(' '))));
  card.append(actions);
  return card;
}
function tpSpot(attraction){
  const [,time,name,local,status,note,place,site]=attraction;
  const card=add('div',null,'tp-spot');
  card.append(add('span',time,'tp-sub'),add('strong',name,'tp-route-title'));
  if(local) card.append(add('p',local,'tp-sub'));
  card.append(add('p',status,'tp-status'),add('p',note));
  const actions=add('div',null,'tp-actions');
  actions.append(tpLink('景點資訊',site),tpLink('地圖','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place)));
  card.append(actions);
  return card;
}
function tpBoarding(){
  const more=add('details',null,'tp-more');
  more.append(add('summary','登機與入境資訊'));
  for(const [label,notes,sources] of trip.boarding){
    const part=add('div',null,'tp-boarding');
    const list=add('ul');
    for(const note of notes) list.append(add('li',note));
    const actions=add('div',null,'tp-actions');
    for(const [text,url] of sources) actions.append(tpLink(text,url));
    part.append(add('strong',label),list,actions);
    more.append(part);
  }
  return more;
}
function tpBuild(index){
  const day=trip.days[index];
  const date=day.date;
  const items=day.events.map((ev,i)=>({ev,i,type:tpType(ev),tickets:[],routes:[],stays:[],spots:[],flight:false,missingStay:false,clock:tpClock(ev.time)}));
  const leg=item=>(item.ev?item.ev.time+'　'+tpShort(item.ev.text):item.title);
  const ticket=(item,label,url,kind,detail)=>{ const t={label,url,kind,detail,leg:leg(item),item}; item.tickets.push(t); return t; };
  for(const item of items) for(const link of item.ev.links){
    const detail=link.detail?link.detail:link.label.includes('WESTbahn')?'10:37–12:22':link.label.includes('ÖBB')?'Hallstatt → Attnang-Puchheim':(link.kind==='車票'?item.ev.time:'');
    ticket(item,link.label,link.url,link.kind,detail);
  }
  const stays=staysFor(date);
  const stayEvents=items.filter(item=>item.type==='stay');
  const extras=[];
  const hostFor=stay=>{
    if(!stayEvents.length) return null;
    return date===stay.end && stayEvents.length>1?stayEvents[0]:stayEvents[stayEvents.length-1];
  };
  for(const stay of stays){
    let host=hostFor(stay);
    if(!host){ host={type:'stay',title:'住宿：'+stay.name,tickets:[],routes:[],stays:[],spots:[],synthetic:true,time:''}; extras.push(host); }
    host.stays.push(stay);
    if(stay.url) ticket(host,(stay.end===date?'退房 · ':'住宿 · ')+stay.name,stay.url,'住宿',stay.bookingSource==='filename'?'訂單（依檔名）':'Booking 訂單');
  }
  if(!stays.length && stayEvents.length) stayEvents[stayEvents.length-1].missingStay=true;
  else if(!stays.length && !stayEvents.length && trip.folders[1]) extras.push({type:'stay',title:'住宿：這一天沒有對應的住宿訂單',time:'',tickets:[],routes:[],stays:[],spots:[],missingStay:true,synthetic:true});
  if(showsFlights(day)){
    const flightEvents=items.filter(item=>item.ev.tags.includes('飛機'));
    const host=flightEvents.find(item=>/航空|班機/.test(item.ev.text)) || flightEvents.find(item=>/機場|抵達/.test(item.ev.text)) || items.find(item=>item.type==='transport');
    const target=host || {type:'transport',title:'登機與入境',tickets:[],routes:[],stays:[],spots:[],synthetic:true,time:'',ev:null};
    if(!host) extras.unshift(target);
    target.flight=true;
    target.boarding=true;
    for(const flightTicket of trip.flightTickets) if(flightTicket.url) ticket(target,flightTicket.name+' 電子機票',flightTicket.url,'車票','每份 PDF 包含去回程');
  }
  const dayCheckin=checkins.find(entry=>entry.day===date)||null;
  const flightHost=[...items,...extras].find(item=>item.flight);
  if(dayCheckin && flightHost) flightHost.checkin=dayCheckin;
  else if(dayCheckin) extras.unshift({type:'transport',title:dayCheckin.flight+' '+dayCheckin.direction+'報到提醒',time:'',tickets:[],routes:[],stays:[],spots:[],flight:true,boarding:false,checkin:dayCheckin,synthetic:true});
  const matched=new Set();
  for(const attraction of trip.attractions){
    if(attraction[0]!==index) continue;
    const [,time,name,,,,,,keyword]=attraction;
    const start=String(time).slice(0,5);
    const found=items.find(item=>item.type==='sight' && (
      (keyword && (item.ev.text.includes(keyword) || item.ev.links.some(l=>l.label.includes(keyword)))) ||
      item.ev.text.includes(name) || (name.length>3 && item.ev.text.includes(name.slice(0,4))) ||
      (/^\d/.test(start) && item.ev.time.startsWith(start) && item.ev.kind==='景點')));
    if(found){ found.spots.push(attraction); matched.add(attraction); }
  }
  const loose=trip.attractions.filter(a=>a[0]===index && !matched.has(a));
  const orphanRoutes=[];
  const wordsOf=item=>{ const set=tpWords(item.ev.text); for(const l of item.ev.links) for(const w of tpWords(l.label)) set.add(w); return set; };
  const transport=items.filter(item=>item.type==='transport');
  for(const route of trip.routes[index]){
    const words=tpWords(route[3]+' '+route[1]+' '+route[2]);
    const window=tpWindow(route[0]);
    let best=null,bestScore=0;
    for(const item of transport){
      if(window && item.clock && (item.clock.start<window[0] || item.clock.start>=window[1])) continue;
      let score=0;
      for(const w of wordsOf(item)) if(words.has(w)) score+=2;
      for(const tag of item.ev.tags) if(route[3].includes(tag)) score+=1;
      if(score>bestScore){ best=item; bestScore=score; }
    }
    if(best && bestScore>=2) best.routes.push(route); else orphanRoutes.push(route);
  }
  const groups=[...extras];
  if(orphanRoutes.length) groups.push({type:'route',title:'點對點路線 · '+orphanRoutes.length+' 段',time:'',tickets:[],routes:orphanRoutes,stays:[],spots:[]});
  if(loose.length) groups.push({type:'sight',title:'景點與活動票券',time:'',tickets:[],routes:[],stays:[],spots:loose});
  if(trip.passRegions[index].length) groups.push({type:'pass',title:'市區交通券 · 三日券／兩日票種',time:'',tickets:[],routes:[],stays:[],spots:[],passes:trip.passRegions[index]});
  return [...items,...groups];
}
function tpExpandable(item){
  return Boolean(item.tickets.length || item.routes.length || item.stays.length || item.spots.length || item.flight || item.missingStay || item.passes || (item.ev && item.ev.note));
}
function tpBody(item,date){
  const pad=add('div',null,'tp-pad');
  if(item.ev && item.ev.note) pad.append(add('p',item.ev.note,'tp-note'));
  for(const stay of item.stays) pad.append(tpStay(stay,date));
  if(item.missingStay){
    const miss=add('div',null,'tp-stay');
    miss.append(add('p','這一天沒有對應的住宿訂單。'));
    if(trip.folders[1]) miss.append(tpLink('查看住宿資料夾',trip.folders[1],'住宿'));
    pad.append(miss);
  }
  for(const attraction of item.spots) pad.append(tpSpot(attraction));
  for(const route of item.routes) pad.append(tpRoute(date,route));
  for(const key of item.passes||[]){
    const [name,brief,source]=trip.passes[key];
    const card=add('div',null,'tp-route');
    card.append(add('strong',name,'tp-route-title'),add('p',brief),tpLink('官方票種',source,'車票'));
    pad.append(card);
  }
  if(item.tickets.length){
    const list=add('div',null,'tp-ticket-list');
    list.append(add('span','票券與訂位','tp-label'));
    for(const t of item.tickets) list.append(tpTicket(t));
    pad.append(list);
  }
  if(item.flight){
    if(item.checkin) pad.append(checkinReminder(item.checkin));
    pad.append(bookingCredentials());
    if(item.boarding) pad.append(tpBoarding());
  }
  return pad;
}
function tpMeta(item,date){
  const meta=add('span',null,'tp-meta');
  const chip=(text,cls)=>meta.append(add('span',text,'tp-chip'+(cls?' '+cls:'')));
  for(const route of item.routes){
    const estimate=tpEstimate(date,route[1]);
    if(estimate) chip('⏱ '+estimate.label.replace('Plachutta Wollzeile','Plachutta')+'：'+estimate.text,'tp-chip-est');
  }
  if(item.tickets.length) chip('🎫 '+item.tickets.length+' 份票券');
  if(item.routes.length && !item.routes.some(r=>tpEstimate(date,r[1]))) chip('🧭 '+item.routes.length+' 段路線');
  for(const stay of item.stays){
    if(date===stay.start || date!==stay.end) chip('入住 '+(stay.checkin||'請查訂單'));
    if(date===stay.end) chip('退房 '+(stay.checkout||'請查訂單'));
  }
  if(item.spots.length) chip('📍 '+item.spots[0][4]);
  if(item.checkin) chip('報到提醒');
  return meta;
}
function tpShell(list,id,type,icon,time,name,meta,pad){
  const node=add('li',null,'tp-item');
  node.dataset.type=type;
  const ico=add('span',icon,'tp-ico');
  ico.setAttribute('aria-hidden','true');
  const main=add('span',null,'tp-main');
  if(time) main.append(add('span',time,'tp-time'));
  main.append(add('span',name,'tp-name'),meta);
  if(!pad){
    const head=add('div',null,'tp-head tp-static');
    head.append(ico,main);
    node.append(head);
    return node;
  }
  const head=add('button',null,'tp-head');
  head.type='button';
  head.setAttribute('aria-expanded','false');
  head.setAttribute('aria-controls',id);
  head.append(ico,main,add('span',null,'tp-chev'));
  const body=add('div',null,'tp-body');
  body.id=id;
  body.setAttribute('inert','');
  const inner=add('div',null,'tp-inner');
  inner.append(pad);
  body.append(inner);
  node.append(head,body);
  head.addEventListener('click',()=>tpOpen(list,node,head.getAttribute('aria-expanded')!=='true'));
  return node;
}
function renderTodayPanel(index){
  const day=trip.days[index];
  const date=day.date;
  const items=tpBuild(index);
  const panel=add('section',null,'tp');
  const banner=ttBanner(date);
  if(banner) panel.append(banner);
  const head=add('div',null,'tp-header');
  head.append(add('h2','今日行程'));
  const jump=add('button','餐廳必點・提醒 ↓','tp-btn tp-jump');
  jump.type='button';
  head.append(jump);
  panel.append(head);
  const p2pOn=P2P_PILOT.has(date) || new URLSearchParams(location.search).get('p2p')==='all';
  const currency=tpDayCurrency(index);
  if(currency) panel.append(add('p',currency,'tp-currency'));
  const transit=ttBlock(index);
  if(transit) panel.append(transit);
  if(day.note) panel.append(add('p',day.note,'tp-daynote'));
  const list=add('ol',null,'tp-list');
  const p2p=p2pOn?p2pView(index):null;
  if(p2p) panel.append(p2pSwitch(panel,list,p2p));
  const nodes=[];
  let cursor=0;
  let now=null;
  const live=currentTravelDay()===index;
  if(live){
    const zone=new Date()>=firstEuropeDay && new Date()<finalTravelDay?trip.timeline.europeZone:'Asia/Taipei';
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
    now=Number(parts.find(p=>p.type==='hour').value)%24*60+Number(parts.find(p=>p.type==='minute').value);
  }
  let nextNode=null;
  items.forEach((item,position)=>{
    item.expandable=tpExpandable(item);
    if(item.clock) cursor=item.clock.end; else if(item.clock===undefined) item.clock=null;
    item.done=item.ev && now!==null && cursor<now;
    const node=tpShell(list,'tp-'+index+'-'+position,item.type,tpIcon(item),item.ev?item.ev.time:item.time,item.ev?item.ev.text:item.title,tpMeta(item,date),item.expandable?tpBody(item,date):null);
    item.node=node;
    // Below the head, not inside it: the head is a <button> on expandable items and a link can't sit in a button.
    if(item.ev && item.ev.toilet_note) node.querySelector('.tp-head').after(toiletLine(item.ev,'p','tp-toilet'));
    if(item.done) node.classList.add('is-done');
    if(!nextNode && now!==null && item.ev && item.expandable && cursor>=now) nextNode=node;
    nodes.push(node);
  });
  list.append(...nodes);
  if(nextNode){
    nextNode.dataset.next='true';
    const badge=add('span','下一個','tp-chip tp-chip-next');
    nextNode.querySelector('.tp-meta').prepend(badge);
    tpOpen(list,nextNode,true,false);
  }
  const tickets=items.flatMap(item=>item.tickets);
  if(tickets.length){
    const pad=add('div',null,'tp-pad');
    const groups=add('div',null,'tp-groups');
    groups.dataset.layout=tpTicketLayout();
    const weights=[];
    for(const group of TP_TICKET_GROUPS){
      const members=tickets.filter(t=>tpTicketGroup(t)===group.key);
      if(!members.length) continue;
      const section=add('section',null,'tp-group');
      section.dataset.group=group.key;
      const title=add('h3',null,'tp-group-title');
      title.append(add('span',group.icon,'tp-group-icon'),add('span',group.title,'tp-group-name'),add('span',group.short,'tp-group-short'),add('span',String(members.length),'tp-group-count'));
      title.setAttribute('aria-label',group.title+' '+members.length+' 份');
      section.append(title);
      for(const t of members){
        const row=add('div',null,'tp-strip-row');
        const jumpButton=add('button',null,'tp-strip-jump');
        jumpButton.type='button';
        const legLine=add('span',null,'tp-sub');
        legLine.append(add('span','對應：','tp-leg-prefix'),t.leg);
        const strong=add('strong',tpTicketName(t));
        strong.title=t.label;
        jumpButton.append(strong,legLine);
        jumpButton.addEventListener('click',()=>tpOpen(list,t.item.node,true,true));
        const open=anchor('',t.url,'tp-btn tp-strip-open',true);
        open.append(add('span','開啟','tp-open-word'),add('span','↗','tp-open-icon'));
        open.setAttribute('aria-label','開啟 '+t.label);
        if(t.kind) open.dataset.kind=t.kind;
        row.append(jumpButton,open);
        section.append(row);
      }
      weights.push(tpColumnWeight(members));
      groups.append(section);
    }
    groups.style.setProperty('--tp-cols',weights.map(w=>'minmax(0,'+w+'fr)').join(' '));
    tpEqualizeCards(groups);
    pad.append(groups);
    const strip=tpShell(list,'tp-'+index+'-tickets','ticket','🎫','','今日票券與訂位 · '+tickets.length+' 份',add('span',null,'tp-meta'),pad);
    strip.classList.add('tp-strip');
    strip.dataset.layout=groups.dataset.layout;
    list.prepend(strip);
  }
  panel.append(list);
  if(p2p) panel.append(p2p);
  panel.jump=jump;
  return panel;
}
function tpOpen(list,node,open,scroll=false){
  for(const other of list.querySelectorAll('.tp-item.is-open')){
    if(other===node && open) continue;
    other.classList.remove('is-open');
    const button=other.querySelector('.tp-head');
    button.setAttribute('aria-expanded','false');
    other.querySelector('.tp-body').setAttribute('inert','');
  }
  const button=node.querySelector('.tp-head');
  const body=node.querySelector('.tp-body');
  if(!body) return;
  node.classList.toggle('is-open',open);
  button.setAttribute('aria-expanded',String(open));
  if(open) body.removeAttribute('inert'); else body.setAttribute('inert','');
  if(open && scroll) node.scrollIntoView({block:'start',behavior:'smooth'});
}

// 🚇 今日交通時間 block and the 最晚出門 countdown. Data comes from 行程.json "transit" when it is there; until then the
// copy bundled at build time (src/transit-fallback.json, public timetable facts only) is used and the block says so.
const TT_FALLBACK=/*TRANSIT_FALLBACK*/null;
const TT_ZONE='Europe/Vienna'; // Prague, Vienna and Budapest are all CET (UTC+1) in winter.
const ttData=()=>trip.transit||TT_FALLBACK;
const ttFromDrive=()=>Boolean(trip.transit);
const ttToday=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:TT_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const TT_ICON={metro:'🚇',tram:'🚋',bus:'🚌',night:'🌙',ferry:'⛴️',train:'🚆'};
function ttTarget(date,dep){ return Date.parse(date+'T'+dep.leaveBy+':00+01:00'); }
function ttCountdownText(node,now=Date.now()){
  const left=Math.ceil((Number(node.dataset.target)-now)/60000);
  const state=left<=0?'past':left<=15?'red':left<=60?'amber':'ok';
  node.dataset.state=state;
  const main=node.querySelector('.tt-count-main');
  if(left<=0) main.textContent='已過最晚出門時間';
  else main.textContent='距離最晚出門還有 '+(left>=60?Math.floor(left/60)+' 小時 ':'')+(left%60)+' 分';
  const later=node.querySelector('.tt-count-backup');
  if(later) later.hidden=state!=='past';
}
function ttTick(){ for(const node of document.querySelectorAll('.tt-count')) ttCountdownText(node); }
if(!window.ttTimer) window.ttTimer=setInterval(ttTick,20_000);
function ttBanner(date){
  const data=ttData();
  const dep=data?.days?.[date]?.departure;
  if(!dep || ttToday()!==date) return null;
  const node=add('div',null,'tt-count');
  node.setAttribute('role','status');
  node.dataset.target=String(ttTarget(date,dep));
  node.append(add('strong',null,'tt-count-main'),
    add('span',dep.label+' '+dep.time+' · '+dep.station+' · 最晚 '+dep.leaveBy+' 出門（當地時間）','tt-count-sub'));
  // Only a day with its own timetable (1/1 CAT) offers later departures; other days show no missed-train option.
  const later=(dep.timetable||[]).filter(t=>t.time>dep.time).map(t=>t.time);
  if(later.length) node.append(add('span','之後的班次：'+later.join('・'),'tt-count-backup'));
  ttCountdownText(node);
  return node;
}
function ttHome(){
  const actions=document.querySelector('#cover .cover-actions');
  if(!actions) return;
  document.querySelector('#cover .tt-count')?.remove();
  const banner=ttBanner(ttToday());
  if(banner) actions.after(banner);
}
function ttLine(line){
  const row=add('li',null,'tt-line'+(line.unconfirmed?' is-unconfirmed':''));
  const name=add('span',null,'tt-line-name');
  name.append(add('strong',(TT_ICON[line.mode]||'🚏')+' '+line.line),add('span',line.station,'tt-sub'));
  const times=add('span',null,'tt-line-times');
  times.append(add('span','首 '+line.first),add('b','末 '+line.last));
  row.append(name,times);
  if(line.note) row.append(add('span',line.note,'tt-sub tt-line-note'));
  return row;
}
function ttBlock(index){
  const data=ttData();
  const date=trip.days[index].date;
  const day=data?.days?.[date];
  if(!day) return null;
  const box=add('section',null,'tt');
  box.setAttribute('aria-label','今日交通時間');
  const head=add('div',null,'tt-head');
  head.append(add('h3','🚇 今日交通時間'),add('span','查核 '+data.checked.slice(5).replace('-','/'),'tt-sub'));
  box.append(head);
  const dep=day.departure;
  if(dep){
    const card=add('div',null,'tt-dep');
    card.append(add('strong','⚠️ 今天要搭 '+dep.label+' '+dep.time,'tt-dep-title'),add('span',dep.station,'tt-sub'));
    const leave=add('p',null,'tt-leave');
    leave.append(add('span','最晚出門'),add('b',dep.leaveBy),add('span','當地時間','tt-sub'));
    card.append(leave);
    if(dep.chain) { const ol=add('ol',null,'tt-chain'); for(const step of dep.chain) ol.append(add('li',step)); card.append(ol); }
    const facts=add('dl',null,'tt-facts');
    facts.append(add('dt','出示'),add('dd',dep.ticket));
    card.append(facts);
    if(dep.timetable?.length){
      const tt=add('div',null,'tt-timetable');
      tt.append(add('span',dep.timetableLabel||'發車時刻','tt-label'));
      const ul=add('ul');
      for(const t of dep.timetable) ul.append(add('li',t.time+(t.booked?'（預定）':''),t.booked?'is-booked':undefined));
      tt.append(ul);
      card.append(tt);
    }
    box.append(card);
  }
  if(day.tonight){
    const last=add('p',null,'tt-last');
    last.append(add('span','今晚末班','tt-last-k'),add('strong',day.tonight));
    box.append(last);
  }
  if(day.notes?.length){ const ul=add('ul',null,'tt-notes'); for(const n of day.notes) ul.append(add('li',n)); box.append(ul); }
  for(const key of day.cities||[]){
    const city=data.cities[key];
    if(!city) continue;
    const more=add('details',null,'tt-more');
    more.append(add('summary',city.name+(city.lines.length?' · 各線首末班':' · 交通')));
    if(city.notApplicable) more.append(add('p',city.notApplicable,'tt-sub tt-na'));
    if(city.lines.length){ const ul=add('ul',null,'tt-lines'); for(const line of city.lines) ul.append(ttLine(line)); more.append(ul); }
    const srcs=[...new Set(city.lines.map(l=>l.source).filter(Boolean))];
    if(srcs.length){ const p=add('p',null,'tt-sources'); p.append(add('span','來源：','tt-sub')); srcs.forEach((u,i)=>p.append(anchor('官方 '+(i+1)+' ↗',u,'tt-src-link',true))); more.append(p); }
    box.append(more);
  }
  box.append(add('p',(ttFromDrive()?'':'預覽資料：網站內建，還沒寫進雲端行程。')+'「未確認」的請以站牌為準。','tt-foot'));
  return box;
}
addEventListener('beforeprint',()=>{ for(const d of document.querySelectorAll('.tt-more')) d.open=true; });
