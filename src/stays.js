// 住宿清單 (#tips-stays, first card of 必讀): one card per place to sleep, built from trip.stays after sign-in.
// Addresses and phone numbers come from 私人資料.json (merged into trip.stays by loader.js), so nothing about the hotels is in this repo.
const stayCountry={'布拉格':'捷克','契斯基庫倫洛夫':'捷克','哈修塔特':'奧地利','維也納':'奧地利','布達佩斯':'匈牙利'};
const stayMapUrl=stay=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([stay.name,stay.address].filter(Boolean).join(' '));
const stayTimes=stay=>[stay.checkin&&'入住 '+stay.checkin,stay.checkout&&'退房 '+stay.checkout].filter(Boolean).join('　');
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
  if(!stay.address){
    card.append(add('p','請先登入 Google，才看得到地址。','stay-addr stay-need'));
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
      if(stay.phone) name.append(add('br'),document.createTextNode('☎ '+stay.phone));
      line.append(add('td',row.date+'（'+row.nights+' 晚）'),place,name,add('td',stay.address||'（未登入）'),add('td',stayTimes(stay).replace('　',' ／ ')));
    }
    table.tBodies[0].append(line);
  }
  return table;
}
(function renderStays(){
  const card=$('tips-stays'), box=$('stays-list');
  if(!card || !box) return;
  const rows=stayRows();
  if(!rows.length) return;
  const places=rows.filter(row=>!row.plane).length;
  const nights=rows.reduce((sum,row)=>sum+row.nights,0);
  const bar=add('div',null,'stay-bar');
  const print=add('button','🖨 列印／存 PDF','stay-btn stay-print-btn');
  print.type='button';
  print.addEventListener('click',()=>{
    card.open=true;
    document.body.classList.add('print-stays');
    window.print();
  });
  bar.append(add('span','共 '+nights+' 晚（含 12/17 夜宿飛機）・'+places+' 個住處','stay-count'),print);
  const title=add('h3','住宿清單','stay-print-title');
  const sub=add('p','中歐蜜月行程　列印日期：'+when(new Date(),'Asia/Taipei'),'stay-print-sub');
  box.replaceChildren(bar,title,sub,add('div',null,'stay-cards'),stayTable(rows));
  box.querySelector('.stay-cards').append(...rows.map(stayCard));
  card.querySelector('.tips-title small').textContent='每晚住哪・地址可複製・可列印／存 PDF';
  window.addEventListener('afterprint',()=>document.body.classList.remove('print-stays'));
  const openFromHash=()=>{ if(location.hash==='#stays') openTips('tips-stays'); };
  window.addEventListener('hashchange',openFromHash);
  openFromHash();
})();
