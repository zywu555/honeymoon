// 住宿清單 (#tips-stays, first card of 必讀): one card per place to sleep, built from trip.stays after sign-in.
// Addresses and phone numbers come from 私人資料.json (merged into trip.stays by loader.js), so nothing about the hotels is in this repo.
const stayCountry={'布拉格':'捷克','契斯基庫倫洛夫':'捷克','哈修塔特':'奧地利','維也納':'奧地利','布達佩斯':'匈牙利'};
const stayMapUrl=stay=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([stay.name,stay.address].filter(Boolean).join(' '));
const stayTimes=stay=>[stay.checkin&&'入住 '+stay.checkin,stay.checkout&&'退房 '+stay.checkout].filter(Boolean).join('　');
// 設備與備品: roomType and amenities come from 行程.json stays[] (Drive), never from this repo.
// amenities[key] = {status:'有'|'沒有'|'要問', source, scope?:'property', note?}. Anything not 有/沒有 is shown as 要問, so nothing is ever guessed.
const AMEN_ITEMS=[['fridge','冰箱'],['microwave','微波爐'],['washer','洗衣機'],['luggage','寄放行李','入住前、退房後'],['cooking','自己煮'],['toothbrush','牙膏牙刷'],['bodywash','沐浴乳'],['shampoo','洗髮乳'],['hairdryer','吹風機'],['slippers','拖鞋'],['heating','暖氣']];
const AMEN_STATUS={'有':['yes','✓'],'沒有':['no','✕'],'要問':['ask','？']};
const amenStatus=(stay,key)=>{ const status=stay.amenities?.[key]?.status; return AMEN_STATUS[status]?status:'要問'; };
const amenKey=(stay,key)=>'amen|'+stay.start+'|'+key;
const hasAmen=stay=>!!stay.amenities && typeof stay.amenities==='object';
const askLeft=stay=>AMEN_ITEMS.filter(([key])=>amenStatus(stay,key)==='要問' && !checked[amenKey(stay,key)]);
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
function roomBlock(stay){
  const room=stay.roomType;
  if(!room || !room.zh) return null;
  const box=add('div',null,'stay-room');
  box.append(add('span','房型','stay-room-tag'),add('b',room.zh));
  const sub=[room.en,room.bed,room.meal].filter(Boolean).join('・');
  if(sub) box.append(add('span',sub,'stay-room-sub'));
  if(room.note) box.append(add('span',room.note,'stay-room-note'));
  return box;
}
function amenRow(stay,key,label,hint,update){
  const info=stay.amenities[key]||{};
  const status=amenStatus(stay,key);
  const [cls,icon]=AMEN_STATUS[status];
  const row=add('li',null,'amen-row amen-'+cls);
  const top=add('div',null,'amen-top');
  const chip=add('span',null,'amen-chip amen-'+cls);
  chip.append(add('span',icon,'amen-icon'),document.createTextNode(status));
  chip.setAttribute('aria-label',label+'：'+status);
  const name=add('span',null,'amen-name');
  name.append(label);
  if(hint) name.append(add('small',hint));
  const check=checkRow(amenKey(stay,key),'已確認',false,update);
  check.classList.add('amen-check');
  top.append(chip,name,check);
  const src=add('p',null,'amen-src');
  src.append('來源：'+(info.source||'沒有資料'));
  if(info.scope==='property') src.append(add('span','整間住宿','amen-scope'));
  if(info.note) src.append(add('span',info.note,'amen-note'));
  row.append(top,src);
  return row;
}
function amenBlock(stay){
  const box=add('details',null,'amen');
  const summary=add('summary',null,'amen-summary');
  const title=add('span','設備與備品','amen-title');
  const badge=add('span',null,'amen-badge');
  summary.append(title,badge);
  const list=add('ul',null,'amen-list');
  const update=()=>{
    const left=askLeft(stay).length;
    badge.textContent=left?'要問 '+left+' 項':'都已確認';
    badge.className='amen-badge'+(left?' amen-badge-ask':' amen-badge-done');
    const ask=document.getElementById('stays-ask');
    if(ask) fillAsk(ask);
  };
  for(const [key,label,hint] of AMEN_ITEMS){
    list.append(amenRow(stay,key,label,hint,update));
  }
  box.append(summary,list);
  update();
  return box;
}
function fillAsk(box){
  box.replaceChildren();
  const rows=[...trip.stays].sort((a,b)=>a.start.localeCompare(b.start)).filter(hasAmen)
    .map(stay=>({stay,items:askLeft(stay)})).filter(item=>item.items.length);
  if(!rows.length) return;
  box.append(add('h4','要問飯店的清單（入住前先問）','stay-ask-title'));
  for(const {stay,items} of rows){
    const block=add('div',null,'stay-ask-block');
    block.append(add('b',dateLabel(stay.start)+' '+stay.name+(roomLabel(stay)?'（'+roomLabel(stay)+'）':'')));
    block.append(add('p',items.map(([key,label])=>'☐ '+label).join('　'),'stay-ask-items'));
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
  const room=roomBlock(stay);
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
      line.append(add('td',row.date+'（'+row.nights+' 晚）'),place,name,add('td',stay.address||'（未登入）'),add('td',stayTimes(stay).replace('　',' ／ ')));
    }
    table.tBodies[0].append(line);
  }
  return table;
}
function amenLegend(){
  const box=add('details',null,'amen-legend');
  box.open=true;
  box.append(add('summary','圖例：顏色和符號代表什麼','amen-legend-title'));
  const list=add('ul',null,'amen-legend-list');
  for(const [cls,icon,status,text] of [
    ['yes','✓','有','確認單、Booking 頁或官網有寫（綠色）'],
    ['no','✕','沒有','資料明寫沒有（灰色）'],
    ['ask','？','要問','資料沒寫，我們不猜，入住前問飯店（橘黃色）']]){
    const item=add('li',null,'amen-legend-item');
    const chip=add('span',null,'amen-chip amen-'+cls);
    chip.append(add('span',icon,'amen-icon'),document.createTextNode(status));
    item.append(chip,add('span',text));
    list.append(item);
  }
  const tick=add('li',null,'amen-legend-item');
  const box2=add('span',null,'amen-chip amen-tick');
  box2.append(add('span','☑','amen-icon'),document.createTextNode('已確認'));
  tick.append(box2,add('span','到現場或問過飯店後，自己在每項旁邊打勾；只存在這支手機'));
  const scope=add('li',null,'amen-legend-item');
  scope.append(add('span','整間住宿','amen-scope'),add('span','只有整間住宿寫有，房型沒另外寫，要再確認'));
  list.append(tick,scope);
  box.append(list);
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
