// 點對點一日總覽 (prototype). One vertical, navigation-style timeline for a day: every stop in order (transport, sights,
// meals, tonight's hotel) with a connector between two stops that shows how you move (步行／地鐵／電車…), the line and the time.
// Everything is derived from data that is already loaded (events, routes, stays); a missing value shows 「待補」, nothing is guessed.
// Only the pilot days below get the 點對點 switch for now (?p2p=all turns it on for every day).
const P2P_PILOT=new Set(['2026-12-18','2026-12-21','2026-12-23']);
const P2P_ICON={電車:'🚋',地鐵:'🚇',巴士:'🚌',火車:'🚆',渡輪:'⛴️',專車:'🚐',計程車:'🚕',步行:'🚶'};
const P2P_MODES=[
  ['電車',/電車|tram/i],
  ['地鐵',/地鐵|\bU\d{1,2}\b|\b[A-C]\s*線/],
  ['巴士',/巴士|公車|\bbus\b|RegioJet|FlixBus/i],
  ['火車',/火車|ÖBB|WESTbahn|\bREX\b|\bRJX?\b|Railjet|\btrain\b/i],
  ['渡輪',/渡輪|ferry/i],
  ['專車',/專車|接駁|shuttle/i],
  ['計程車',/計程車|\bUber\b|\bBolt\b|taxi/i],
  ['步行',/步行|走(?=[ 向到往])|\bwalk/i],
];
const P2P_TODO='待補';
const p2pNorm=text=>String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const p2pClockOf=text=>[...String(text).matchAll(/(\d{1,2}):(\d{2})/g)].map(m=>Number(m[1])*60+Number(m[2]));
function p2pRange(time){
  const found=p2pClockOf(time);
  return found.length?{start:found[0],end:found.length>1?found[1]:null}:null;
}
const p2pHM=minutes=>String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
// Short display name of a stop: drops a 【中餐】 tag and a trailing street address ("…, Latrán 12, 381 01 …").
function p2pName(text){
  let name=String(text).replace(/^【([^】]*)】[:：]?\s*/,'$1：').trim();
  const comma=/^(.*?),\s*(?=[^,]*\d)/.exec(name);
  if(comma && comma[1].length>1) name=comma[1];
  return name.replace(/\s*[（(]未定位[^）)]*[）)]/,'').trim();
}
// Movement modes named in a piece of directions text, in the order they appear, with the line when the text has one.
function p2pModes(text){
  const out=[];
  const push=(mode,line)=>{
    const last=out[out.length-1];
    if(last && last.mode===mode){ if(line && !last.lines.includes(line)) last.lines.push(line); return; }
    out.push({mode,icon:P2P_ICON[mode],lines:line?[line]:[]});
  };
  for(const clause of String(text).split(/→|，|。|；|;/)){
    const hits=[];
    for(const [mode,pattern] of P2P_MODES){
      const m=pattern.exec(clause);
      if(m) hits.push({at:m.index,mode});
    }
    hits.sort((a,b)=>a.at-b.at);
    for(const {mode} of hits){
      let line='';
      if(mode==='電車'){ const m=/(\d{1,3})\s*(?:號)?\s*(?:無軌)?電車/.exec(clause); if(m) line=m[1]; }
      else if(mode==='巴士'){ const m=/(\d{1,3})\s*號\s*(?:公車|巴士)/.exec(clause)||/(RegioJet|FlixBus)/i.exec(clause); if(m) line=m[1]; }
      else if(mode==='地鐵'){ const m=/\b(U\d{1,2})\b/.exec(clause)||/\b([A-C])\s*線/.exec(clause); if(m) line=/^U/.test(m[1])?m[1]:m[1]+' 線'; }
      else if(mode==='火車'){
        const op=/(ÖBB|WESTbahn|RegioJet)/.exec(clause);
        const no=/\b(WB|REX|RJX?|IC|EC)\s?(\d+)/.exec(clause);
        line=[op&&op[1],no&&no[1]+' '+no[2]].filter(Boolean).join(' ');
      }
      push(mode,line);
    }
  }
  return out;
}
function p2pChip(mode){
  const text=mode.lines.length?mode.mode+' '+mode.lines.join('→'):mode.mode;
  const chip=add('span',mode.icon+' '+text,'p2p-chip');
  if(mode.mode==='火車' && !/\d/.test(mode.lines.join(' '))) chip.append(add('span','車次'+P2P_TODO,'p2p-todo'));
  return chip;
}
const P2P_TOKEN=/\d{1,3}(?=\s*(?:號|無軌|電車|公車|巴士))|\b[A-C]\s*線|\bU\d{1,2}\b|\bWB\s?\d+|\bREX\b|ÖBB|WESTbahn|渡輪/g;
const p2pTokens=text=>new Set((String(text).match(P2P_TOKEN)||[]).map(t=>t.replace(/\s/g,'')));
const p2pCore=place=>String(place).split(',')[0];
// every word of the place name also appears in the text (accents and case ignored)
function p2pPlaceIn(place,words){
  const need=[...tpWords(p2pCore(place))];
  return need.length>0 && need.every(w=>words.has(w));
}
// One route (行程.json routes row) becomes one or more legs; a ride written as "ÖBB 至 X → 換 WESTbahn …" becomes two.
function p2pRouteLegs(route){
  const [label,origin,destination,directions]=route;
  const parts=String(directions).split(/\s*→\s*(?=換)/);
  const legs=[];
  let from=origin;
  parts.forEach((part,i)=>{
    const last=i===parts.length-1;
    let to=destination;
    if(!last){ const m=/至\s*([A-Za-zÀ-ž][A-Za-zÀ-ž\- ]*[A-Za-zÀ-ž])/.exec(part); to=m?m[1]:''; }
    const dep=/(\d{1,2}:\d{2})\s*開/.exec(part)||(i===0?/(\d{1,2}:\d{2})/.exec(label):null);
    const arr=/(\d{1,2}:\d{2})\s*抵/.exec(part);
    legs.push({from,to,modes:p2pModes(part),dep:dep?dep[1]:'',arr:arr?arr[1]:'',label});
    from=to;
  });
  return legs;
}
function p2pLegTime(leg){
  if(leg.dep && leg.arr) return leg.dep+' → '+leg.arr;
  if(leg.dep) return leg.dep+' 出發 → 抵達'+P2P_TODO;
  if(leg.arr) return '出發'+P2P_TODO+' → '+leg.arr;
  return '時間'+P2P_TODO;
}
// A transport event without routes of its own gets one leg from its own text ("Prague, Na Knížecí → Český Krumlov, Špičák").
function p2pEventLeg(ev){
  const arrow=/([^。→]+?)\s*→\s*([^。→]+)/.exec(ev.text);
  const range=p2pRange(ev.time);
  let modes=p2pModes(ev.text);
  if(!modes.length) modes=ev.tags.filter(tag=>P2P_ICON[tag]).map(tag=>({mode:tag,icon:P2P_ICON[tag],lines:[]}));
  const place=text=>String(text).replace(/^.*[。：:]\s*/,'').trim();
  return {from:arrow?place(arrow[1]):'',to:arrow?arrow[2].trim():'',modes,dep:range?p2pHM(range.start):'',arr:range&&range.end!==null?p2pHM(range.end):''};
}
function p2pLegNode(leg){
  const row=add('div',null,'p2p-leg');
  const chips=add('div',null,'p2p-chips');
  if(leg.modes.length) for(const mode of leg.modes) chips.append(p2pChip(mode));
  else chips.append(add('span','交通方式'+P2P_TODO,'p2p-chip p2p-todo'));
  row.append(chips);
  row.append(add('p',(leg.from||'起點'+P2P_TODO)+' → '+(leg.to||'終點'+P2P_TODO),'p2p-ft'));
  const time=p2pLegTime(leg);
  row.append(add('p','🕒 '+time,'p2p-time'+(/待補/.test(time)?' is-todo':'')));
  return row;
}
function p2pBuild(index){
  const day=trip.days[index];
  const date=day.date;
  const stays=staysFor(date);
  const outgoing=stays.filter(s=>s.end===date);
  const incoming=stays.find(s=>s.start===date)||stays.find(s=>s.end!==date)||null;
  const nodes=[];
  const moves=[];
  const stayWords=incoming?tpWords(incoming.name):new Set();
  for(const stay of outgoing) nodes.push({kind:'stay-out',icon:'🧳',time:'',name:'退房：'+stay.name,stay});
  const lastIndex=day.events.length-1;
  day.events.forEach((ev,i)=>{
    const type=tpType(ev);
    if(type==='stay' && i===lastIndex) return;
    if(type==='prep' && /^前往/.test(ev.text)){ moves.push({after:nodes[nodes.length-1],ev}); return; }
    nodes.push({kind:type==='transport'?'ride':type==='prep'?'prep':'stop',type,ev,icon:type==='prep'?'📝':tpIcon({type,ev}),time:ev.time,name:type==='transport'?'交通：'+(ev.tags.join('＋')||'移動'):p2pName(ev.text),legs:[],must:ev.must});
  });
  const finalEvent=day.events[lastIndex]&&tpType(day.events[lastIndex])==='stay'?day.events[lastIndex]:null;
  if(incoming) nodes.push({kind:'stay-in',icon:'🏨',time:finalEvent?finalEvent.time:'',name:'今晚住宿：'+incoming.name,stay:incoming,arrive:incoming.start===date,note:finalEvent?finalEvent.text:''});
  const gap=new Map();
  const gapOf=node=>{ if(!gap.has(node)) gap.set(node,{routes:[],moves:[]}); return gap.get(node); };
  for(const move of moves) if(move.after) gapOf(move.after).moves.push(move.ev);
  const rides=nodes.filter(n=>n.kind==='ride');
  const unplaced=[];
  const after=(node,route)=>{
    // dest is not tonight's hotel: skip hotel stops that follow (drop luggage first), otherwise the route starts right after the ride
    let at=node;
    const destWords=tpWords(route[2]);
    const toStay=incoming && p2pPlaceIn(route[2],stayWords);
    if(!toStay){
      let next=nodes[nodes.indexOf(at)+1];
      while(next && next.kind==='stop' && next.type==='stay'){ at=next; next=nodes[nodes.indexOf(at)+1]; }
    } else if(!nodes.slice(nodes.indexOf(node)+1).some(n=>n.type==='stay') && /寄放/.test(node.ev.text) && !node.dropped){
      node.dropped=true;
      const drop={kind:'stop',type:'stay',icon:'🧳',time:'',name:incoming.name+'：寄放行李',legs:[],synthetic:true};
      nodes.splice(nodes.indexOf(node)+1,0,drop);
    }
    gapOf(at).routes.push(route);
  };
  for(const route of trip.routes[index]||[]){
    const tokens=p2pTokens(route[3]);
    let placed=false;
    for(const ride of rides){
      const words=tpWords(ride.ev.text);
      const rideTokens=p2pTokens(ride.ev.text+' '+ride.ev.tags.join(' '));
      const shared=[...tokens].some(t=>rideTokens.has(t));
      const originIn=p2pPlaceIn(route[1],words), destIn=p2pPlaceIn(route[2],words);
      let where=null;
      if(originIn && destIn) where='inside';
      else if(originIn) where='after';
      else if(destIn) where=shared?'inside':'before';
      else if(shared) where='inside';
      if(!where) continue;
      if(where==='inside') ride.legs.push(...p2pRouteLegs(route));
      else if(where==='after') after(ride,route);
      else { const before=nodes[nodes.indexOf(ride)-1]; if(before) gapOf(before).routes.push(route); else continue; }
      placed=true;
      break;
    }
    if(placed) continue;
    const originWords=[...tpWords(p2pCore(route[1]))];
    const host=originWords.length?nodes.find(n=>n.ev && n.kind!=='ride' && originWords.every(w=>tpWords(n.ev.text).has(w))):null;
    if(host) gapOf(host).routes.push(route); else unplaced.push(route);
  }
  for(const ride of rides) if(!ride.legs.length) ride.legs.push(p2pEventLeg(ride.ev));
  return {nodes,gap,unplaced};
}
function p2pConnector(a,b,info){
  const wrap=add('li',null,'p2p-link');
  const body=add('div',null,'p2p-link-body');
  const routes=info?info.routes:[];
  const moves=info?info.moves:[];
  for(const route of routes){
    const part=add('div',null,'p2p-leg');
    const chips=add('div',null,'p2p-chips');
    const modes=p2pModes(route[3]);
    if(modes.length) for(const mode of modes) chips.append(p2pChip(mode)); else chips.append(add('span','交通方式'+P2P_TODO,'p2p-chip p2p-todo'));
    part.append(chips,add('p',p2pCore(route[1])+' → '+p2pCore(route[2]),'p2p-ft'));
    const clock=/(\d{1,2}:\d{2})\s*起/.exec(route[0]);
    const time=clock?clock[1]+' 起，行車時間'+P2P_TODO:'行車時間'+P2P_TODO;
    part.append(add('p','🕒 '+time,'p2p-time is-todo'));
    if(route[3]) part.append(add('p',route[3],'p2p-how'));
    body.append(part);
  }
  for(const ev of moves){
    const part=add('div',null,'p2p-leg');
    part.append(add('p','🕒 '+ev.time+'　'+p2pName(ev.text),'p2p-time'));
    if(!routes.length){ const chips=add('div',null,'p2p-chips'); chips.append(add('span','交通方式'+P2P_TODO,'p2p-chip p2p-todo')); part.prepend(chips); }
    body.append(part);
  }
  if(!routes.length && !moves.length){
    const part=add('div',null,'p2p-leg p2p-leg-bare');
    const chips=add('div',null,'p2p-chips');
    chips.append(add('span','交通方式'+P2P_TODO,'p2p-chip p2p-todo'),add('span','時間'+P2P_TODO,'p2p-chip p2p-todo'));
    part.append(chips);
    const ra=a.ev&&p2pRange(a.ev.time), rb=b.ev&&p2pRange(b.ev.time);
    if(ra && ra.end!==null && rb){ const gapMin=rb.start-ra.end; part.append(add('p',gapMin>0?'前後行程相隔 '+gapMin+' 分鐘':gapMin===0?'前後行程時間剛好銜接':'前後行程時間重疊 '+(-gapMin)+' 分鐘','p2p-gapnote')); }
    body.append(part);
  }
  wrap.append(body);
  return wrap;
}
function p2pStayLine(label,value){
  return add('span',label+' '+(value||P2P_TODO),'p2p-chip p2p-stay-chip'+(value?'':' p2p-todo'));
}
function p2pNode(node){
  const li=add('li',null,'p2p-node');
  li.dataset.kind=node.kind;
  if(node.type) li.dataset.type=node.type;
  const dot=add('span',node.icon,'p2p-dot');
  dot.setAttribute('aria-hidden','true');
  const card=add('div',null,'p2p-card');
  const head=add('div',null,'p2p-head');
  if(node.time) head.append(add('span',node.time,'p2p-when'));
  if(node.must) head.append(add('span','必去','p2p-must'));
  card.append(head,add('strong',node.name,'p2p-name'));
  if(node.ev && node.ev.toilet_note) card.append(add('p','🚻 '+node.ev.toilet_note,'p2p-sub p2p-toilet'));
  if(node.kind==='ride'){ for(const leg of node.legs) card.append(p2pLegNode(leg)); card.append(add('p',node.ev.text,'p2p-sub p2p-src')); }
  if(node.stay){
    const chips=add('div',null,'p2p-chips');
    if(node.kind==='stay-out') chips.append(p2pStayLine('退房',node.stay.checkout));
    else {
      chips.append(node.arrive?p2pStayLine('入住',node.stay.checkin):add('span','續住中','p2p-chip p2p-stay-chip'),p2pStayLine('退房',node.stay.checkout));
    }
    card.append(chips);
    if(node.kind==='stay-in') card.append(add('p',fmt(node.stay.start)+' 入住 → '+fmt(node.stay.end)+' 退房','p2p-sub'));
    if(node.note) card.append(add('p','行程備註：'+node.note,'p2p-sub'));
  }
  if(node.ev && node.ev.note) card.append(add('p',node.ev.note,'p2p-sub'));
  li.append(dot,card);
  return li;
}
function p2pView(index){
  const {nodes,gap,unplaced}=p2pBuild(index);
  const view=add('section',null,'p2p');
  view.setAttribute('aria-label','點對點一日總覽');
  const list=add('ol',null,'p2p-list');
  nodes.forEach((node,i)=>{
    list.append(p2pNode(node));
    const next=nodes[i+1];
    if(!next) return;
    const info=gap.get(node);
    const quiet=node.kind==='stay-out' || node.kind==='prep' || next.kind==='prep';
    if(quiet && !(info && (info.routes.length||info.moves.length))) return;
    list.append(p2pConnector(node,next,info));
  });
  view.append(list);
  if(unplaced.length){
    const more=add('div',null,'p2p-extra');
    more.append(add('strong','還沒對到站點的路線'));
    for(const route of unplaced) more.append(add('p',p2pCore(route[1])+' → '+p2pCore(route[2])+'：'+route[3],'p2p-sub'));
    view.append(more);
  }
  return view;
}
function p2pSwitch(panel,list,view){
  const bar=add('div',null,'p2p-switch');
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','今日行程顯示方式');
  const make=(label,key)=>{
    const button=add('button',label,'p2p-tab');
    button.type='button';
    button.dataset.view=key;
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>set(key));
    return button;
  };
  const tabs=[make('📋 清單','list'),make('🧭 點對點','p2p')];
  const set=key=>{
    panel.dataset.view=key;
    for(const tab of tabs) tab.setAttribute('aria-pressed',String(tab.dataset.view===key));
  };
  bar.append(...tabs);
  set(new URLSearchParams(location.search).get('view')==='p2p'?'p2p':'list');
  return bar;
}
