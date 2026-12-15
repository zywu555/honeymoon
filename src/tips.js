// 出發前必讀 (#tips): the cards are static markup from src/tips.html; this opens one from the nav or from a day's "這段怎麼搭" link.
const tipsForDay={'2026-12-18':['tips-prague','布拉格機場進市區、PID 車票'],'2026-12-21':['leg-1221','RegioJet 巴士到 CK 小鎮'],
  '2026-12-22':['leg-1222','CK Shuttle 到哈修塔特'],'2026-12-23':['leg-1223','渡輪、ÖBB、WESTbahn 到維也納'],
  '2026-12-26':['leg-1226','RegioJet 火車到布達佩斯（商店全關）'],'2026-12-27':['tips-siklo','Sikló 纜車與上城堡巴士'],
  '2026-12-28':['tips-siklo','Sikló 今天停駛，改搭巴士'],'2026-12-31':['leg-1231','RegioJet 火車回維也納、跨年交通'],
  '2027-01-01':['tips-airport','去機場：CAT 或計程車']};
function openTips(id){
  if(view>=0){ history.pushState(null,'','#overview'); setView(); }
  const target=document.getElementById(id);
  if(!target) return;
  for(let node=target;node;node=node.parentElement) if(node.tagName==='DETAILS') node.open=true;
  target.scrollIntoView({block:'start'});
}
for(const link of document.querySelectorAll('[data-tips-go]')){
  link.addEventListener('click',event=>{ event.preventDefault(); openTips(link.dataset.tipsGo); });
}
function addDayTipsLink(){
  const daily=$('daily');
  const tip=tipsForDay[location.hash.slice(1)];
  if(daily.hidden || !tip || daily.querySelector('.tips-daylink')) return;
  const box=add('p',null,'tips-daylink');
  const link=anchor('🚆 這段怎麼搭：'+tip[1]+' →','#tips');
  link.addEventListener('click',event=>{ event.preventDefault(); openTips(tip[0]); });
  box.append(link);
  daily.querySelector('.daily-control')?.after(box);
}
window.addEventListener('hashchange',addDayTipsLink);
addDayTipsLink();
