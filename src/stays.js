// 住宿清單 (#tips-stays, first card of 必讀): one card per place to sleep, built from trip.stays after sign-in.
// Addresses and phone numbers come from 私人資料.json (merged into trip.stays by loader.js), so nothing about the hotels is in this repo.
const stayCountry={'布拉格':'捷克','契斯基庫倫洛夫':'捷克','哈修塔特':'奧地利','維也納':'奧地利','布達佩斯':'匈牙利'};
const stayMapUrl=stay=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([stay.name,stay.address].filter(Boolean).join(' '));
const stayTimes=stay=>[stay.checkin&&'入住 '+stay.checkin,stay.checkout&&'退房 '+stay.checkout].filter(Boolean).join('　');
// 設備與備品: roomType and amenities come from 行程.json stays[] (Drive), never from this repo.
// amenities[key] = {status:'有'|'沒有'|'要問', short?}. 沒有 also covers "not listed" (bring your own). Anything else is 要問, so nothing is guessed.
// Two compact layouts for review: ?amen=a (default, three text lines) and ?amen=b (one icon row).
const AMEN_ITEMS=[['fridge','冰箱'],['microwave','微波爐'],['washer','洗衣機'],['luggage','寄放行李'],['cooking','自己煮'],['bath','沐浴洗髮'],['hairdryer','吹風機'],['slippers','拖鞋'],['toothbrush','牙刷牙膏'],['heating','暖氣']];
const AMEN_STATUS={'有':['yes','✓'],'沒有':['no','✗'],'要問':['ask','?']};
const AMEN_LAYOUT=new URLSearchParams(location.search).get('amen')==='b'?'b':'a';
const amenInfo=(stay,key)=>{
  const list=stay.amenities||{};
  if(key==='bath' && !list.bath && (list.bodywash||list.shampoo)){
    const parts=[amenInfo(stay,'bodywash'),amenInfo(stay,'shampoo')];
    return {status:parts.some(p=>p.status==='要問')?'要問':parts.every(p=>p.status==='有')?'有':'沒有'};
  }
  const info=list[key]||{};
  return {...info,status:AMEN_STATUS[info.status]?info.status:'要問'};
};
const hasAmen=stay=>!!stay.amenities && typeof stay.amenities==='object';
const amenGroups=stay=>{
  const out={'有':[],'沒有':[],'要問':[]};
  for(const [key,label] of AMEN_ITEMS){ const info=amenInfo(stay,key); out[info.status].push(info.short?label+'（'+info.short+'）':label); }
  return out;
};
const roomLabel=stay=>stay.roomType?.zh||'';
function stayRows(){
  const stays=[...trip.stays].sort((a,b)=>a.start.localeCompare(b.start));
  const rows=stays.map(stay=>({
    date:dateLabel(stay.start)+' → '+dateLabel(stay.end),
    nights:Math.round((Date.parse(stay.end)-Date.parse(stay.start))/864e5),
    place:[stay.city,stayCountry[stay.city]].filter(Boolean).join('・'),
    stay,
  }));
  const out=trip.flights?.[0];
  if(out && stays.length && out.date<stays[0].start){
    const number=(out.label.match(/[A-Z0-9]{2}\d{2,4}/)||[''])[0];
    rows.unshift({date:dateLabel(out.date),nights:1,place:'夜宿飛機上'+(number?' '+number:''),
      plane:out.from.city+' '+out.from.time+' → '+out.to.city+' '+out.to.time+'（'+fmt(stays[0].start)+' 抵達）'});
  }
  return rows;
}
async function copyText(text){
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const box=add('textarea');
  box.value=text; box.setAttribute('readonly',''); box.style.cssText='position:fixed;top:0;left:0;opacity:0';
  document.body.append(box); box.select(); box.setSelectionRange(0,text.length);
  let done=false;
  try { done=document.execCommand('copy'); } catch {}
  box.remove();
  return done;
}
function roomLine(stay){
  const room=stay.roomType;
  if(!room || !room.zh) return null;
  const line=add('p',null,'stay-room');
  line.append(add('span','房型','stay-room-tag'),document.createTextNode(room.zh+(room.note?'・'+room.note:'')));
  return line;
}
function amenLines(stay){
  const groups=amenGroups(stay);
  const box=add('dl',null,'amen-a');
  for(const [status,label,cls] of [['有','有','yes'],['沒有','自己帶','no'],['要問','要問','ask']]){
    const items=groups[status];
    if(!items.length) continue;
    const dd=add('dd');
    if(status==='要問') dd.append(...items.map(item=>add('span',item,'amen-tag')));
    else dd.textContent=items.join('、');
    box.append(add('dt',label,'amen-k amen-'+cls),dd);
  }
  return box;
}
function amenIcons(stay){
  const list=add('ul',null,'amen-b');
  for(const [key,label] of AMEN_ITEMS){
    const {status}=amenInfo(stay,key);
    const [cls,icon]=AMEN_STATUS[status];
    const item=add('li',null,'amen-i amen-'+cls);
    item.setAttribute('aria-label',label+'：'+status);
    item.append(add('span',label,'amen-l'),add('b',icon,'amen-s'));
    list.append(item);
  }
  return list;
}
const amenBlock=stay=>AMEN_LAYOUT==='b'?amenIcons(stay):amenLines(stay);
function fillAsk(box){
  box.replaceChildren();
  const rows=[...trip.stays].sort((a,b)=>a.start.localeCompare(b.start)).filter(hasAmen)
    .map(stay=>({stay,items:amenGroups(stay)['要問']})).filter(item=>item.items.length);
  if(!rows.length) return;
  box.append(add('h4','要問飯店的清單（入住前先問）','stay-ask-title'));
  for(const {stay,items} of rows){
    const block=add('div',null,'stay-ask-block');
    block.append(add('b',dateLabel(stay.start)+' '+stay.name+(roomLabel(stay)?'（'+roomLabel(stay)+'）':'')));
    block.append(add('p',items.map(label=>'☐ '+label).join('　'),'stay-ask-items'));
    box.append(block);
  }
}
function stayCard(row){
  const card=add('article',null,'stay-card'+(row.plane?' stay-plane':''));
  const head=add('div',null,'stay-head');
  head.append(add('span',row.date,'stay-date'),add('span',row.nights+' 晚','stay-nights'));
  card.append(head);
  if(row.plane){
    card.append(add('strong',row.place,'stay-name'),add('p',row.plane,'stay-meta'));
    return card;
  }
  const {stay}=row;
  card.append(add('p',row.place,'stay-place'),add('strong',stay.name,'stay-name'));
  const room=roomLine(stay);
  if(!stay.address){
    card.append(add('p','請先登入 Google，才看得到地址。','stay-addr stay-need'));
    if(room) card.append(room);
    if(hasAmen(stay)) card.append(amenBlock(stay));
    return card;
  }
  card.append(add('p',stay.address,'stay-addr'));
  const meta=add('p',stayTimes(stay),'stay-meta');
  if(stay.phone){
    if(meta.textContent) meta.append(add('br'));
    meta.append(document.createTextNode('☎ '),anchor(stay.phone,'tel:'+stay.phone.replace(/[^+\d]/g,'')));
  }
  card.append(meta);
  if(stay.note) card.append(add('p',stay.note,'stay-note'));
  if(room) card.append(room);
  if(hasAmen(stay)) card.append(amenBlock(stay));
  const actions=add('div',null,'stay-actions');
  const copy=add('button','複製地址','stay-btn');
  copy.type='button';
  copy.addEventListener('click',async()=>{
    copy.textContent=(await copyText(stay.address))?'已複製 ✓':'請長按地址複製';
    setTimeout(()=>{ copy.textContent='複製地址'; },1800);
  });
  actions.append(copy,anchor('開地圖',stayMapUrl(stay),'stay-btn',true));
  card.append(actions);
  return card;
}
function stayTable(rows){
  const table=add('table',null,'stay-print');
  const head=add('tr');
  for(const label of ['日期（晚）','城市','住宿','地址','入住／退房']) head.append(add('th',label));
  table.append(add('thead'),add('tbody'));
  table.tHead.append(head);
  for(const row of rows){
    const line=add('tr');
    const place=add('td');
    place.append(...(row.plane?['—']:row.place.split('・')).flatMap((part,index)=>index?[add('br'),part]:[part]));
    if(row.plane){
      line.append(add('td',row.date+'（'+row.nights+' 晚）'),place,add('td',row.place),add('td',row.plane),add('td','—'));
    } else {
      const {stay}=row;
      const name=add('td');
      name.append(add('b',stay.name));
      if(roomLabel(stay)) name.append(add('br'),document.createTextNode('房型：'+roomLabel(stay)+(stay.roomType.en?'（'+stay.roomType.en+'）':'')));
      if(stay.phone) name.append(add('br'),document.createTextNode('☎ '+stay.phone));
      if(hasAmen(stay)){
        const groups=amenGroups(stay);
        for(const [status,label] of [['有','有'],['沒有','自己帶'],['要問','要問']]) if(groups[status].length) name.append(add('br'),add('small',label+'：'+groups[status].join('、'),'stay-print-amen'));
      }
      line.append(add('td',row.date+'（'+row.nights+' 晚）'),place,name,add('td',stay.address||'（未登入）'),add('td',stayTimes(stay).replace('　',' ／ ')));
    }
    table.tBodies[0].append(line);
  }
  return table;
}
function amenLegend(){
  const box=add('p',null,'amen-legend');
  if(AMEN_LAYOUT==='b'){
    box.append(add('b','✓','amen-yes'),' 有　',add('b','✗','amen-no'),' 沒寫，自己帶　',add('b','?','amen-ask'),' 要問飯店');
  } else {
    box.append('設備依 Booking 訂單與房型頁；',add('span','要問','amen-tag'),' 是沒寫的，入住前問飯店。');
  }
  return box;
}
(function renderStays(){
  const card=$('tips-stays'), box=$('stays-list');
  if(!card || !box) return;
  const rows=stayRows();
  if(!rows.length) return;
  const places=rows.filter(row=>!row.plane).length;
  const nights=rows.reduce((sum,row)=>sum+row.nights,0);
  const bar=add('div',null,'stay-bar');
  const ask=add('div',null,'stay-ask');
  ask.id='stays-ask';
  const print=add('button','🖨 列印／存 PDF','stay-btn stay-print-btn');
  print.type='button';
  print.addEventListener('click',()=>{
    card.open=true;
    fillAsk(ask);
    document.body.classList.add('print-stays');
    window.print();
  });
  bar.append(add('span','共 '+nights+' 晚（含 12/17 夜宿飛機）・'+places+' 個住處','stay-count'),print);
  const title=add('h3','住宿清單','stay-print-title');
  const sub=add('p','中歐蜜月行程　列印日期：'+when(new Date(),'Asia/Taipei'),'stay-print-sub');
  box.replaceChildren(bar,...(rows.some(row=>row.stay&&hasAmen(row.stay))?[amenLegend()]:[]),title,sub,add('div',null,'stay-cards'),stayTable(rows),ask);
  box.querySelector('.stay-cards').append(...rows.map(stayCard));
  fillAsk(ask);
  card.querySelector('.tips-title small').textContent='每晚住哪・地址可複製・可列印／存 PDF';
  window.addEventListener('afterprint',()=>document.body.classList.remove('print-stays'));
  const openFromHash=()=>{ if(location.hash==='#stays') openTips('tips-stays'); };
  window.addEventListener('hashchange',openFromHash);
  openFromHash();
})();
