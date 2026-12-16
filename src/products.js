const shoppingMatches=[
  [/馬蓮卡|marlenka|蜂蜜蛋糕/i,'marlenka','Medový dort · 蜂蜜蛋糕'],
  [/溫泉威化|oplatky/i,'oplatky','Lázeňské oplatky · 溫泉威化餅'],
  [/草莓/,'strawberries','Jahody · 新鮮草莓'],
  [/煙燻乳酪|uzený sýr/i,'cheese','Uzený sýr · 煙燻乳酪'],
  [/kofola/i,'kofola','Kofola Original · 原味'],
  [/manner/i,'manner','Original Neapolitaner Schnitten · 榛果威化餅'],
  [/almdudler/i,'almdudler','Almdudler Original · 原味草本汽水'],
  [/蘋果西打|apfel cider/i,'cider','Apfel Cider · 含酒精蘋果西打'],
  [/蘋果汁|apfelsaft/i,'juice','Apfelsaft · 蘋果汁'],
  [/南瓜籽油|kürbiskernöl/i,'oil','Steirisches Kürbiskernöl · 施蒂利亞南瓜籽油'],
  [/túró rudi|乳酪棒/i,'rudi','Natúr · 原味，冷藏櫃找紅圓點白包裝'],
  [/pick|臘腸|szalámi|沙拉米/i,'pick','PICK Téliszalámi · 冬季沙拉米'],
  [/紅椒粉|paprika/i,'paprika','Édes · 甜口；Csípős · 辣口（圖為甜口）'],
  [/dreher/i,'dreher','圖為 Dreher Gold；Soproni 請認瓶罐上的 SOPRONI 字樣。'],
  [/鹽礦|鹽品|salzwelten/i,'salt','Bad Ischler · 天然岩鹽；圖為 120 g 研磨罐'],
  [/菠丹妮|botanicus/i,'botanicus','認 Botanicus 店名；圖為 Máta 薄荷液體皂範例。'],
  [/tokaji|貴腐酒/i,'tokaji','找 Tokaji Aszú；看清 Aszú，Furmint 可能是乾白酒。'],
  [/bikavér|公牛血/i,'bikaver','看標籤 Egri Bikavér（埃格爾公牛血），各酒莊瓶標不同。'],
  [/soproni/i,'soproni','看瓶罐上的 SOPRONI；酒款如 Klasszikus。'],
  [/小鼴鼠|krtek/i,'krtek','找 Krtek／Krteček，捷克小鼴鼠角色。'],
  [/天文鐘/,'clock','Pražský orloj · 布拉格天文鐘；找冰箱貼 Magnetka。'],
  [/搓刀/,'nail','Skleněný pilník · 玻璃指甲銼。'],
  [/施華洛世奇/,'swarovski','找 SWAROVSKI 品牌標誌，依款號核對。'],
  [/捷克隕石/,'stone','找 Vltavín／Moldavite；可詢問產地及證明。'],
  [/木偶(?!車)/,'puppet','Loutka · 木偶；店家有不同款式。'],
  [/馬克杯/,'mug','Hrnek · 馬克杯；可找印有 Český Krumlov 的款式。'],
  [/明信片/,'postcard','Pohlednice · 明信片；可認 Český Krumlov 字樣。'],
  [/玻璃小飾品/,'glass','Bohemia／České sklo · 捷克玻璃。'],
  [/lángos|炸餅/i,'langos','Lángos · 炸餅；可在市場熟食攤找。'],
  [/gulyás|牛肉湯/i,'soup','Gulyásleves · 匈牙利牛肉湯。'],
  [/pečivo|麵包/i,'bread','Pečivo · 麵包或糕點區。'],
  [/保健食品/,'supplements','Doplňky stravy · 保健食品，依需要看成分及劑量。'],
  [/百水/,'hundertwasser','Hundertwasser Village · 百水藝術村紀念品。'],
  [/primark/i,'primark','認 PRIMARK 店名，再依款號、尺寸選購。'],
  [/哈維爾市集/,'market','Havelské tržiště · 哈維爾市集；商品依攤位。']
];

function shoppingReference(name,photoKey){
  const match=shoppingMatches.find(([pattern])=>pattern.test(name));
  return {
    // An item can name its photo (a key of 行程.json products) as its 6th field; otherwise a Drive photo wins over the stock Commons photo bundled with the site (souvenir-photos.json).
    photo:(photoKey && trip.products[photoKey]) || (match ? (trip.products[match[1]] || souvenirPhotos[match[1]]) : undefined),
    note:match?.[2] || ''
  };
}
function productPhotoCard(photo){
  const dialog=add('dialog',null,'product-dialog');
  const bar=add('header',null,'product-dialog-header');
  const title=add('h3');
  title.id='product-photo-title';
  dialog.setAttribute('aria-labelledby',title.id);
  const form=add('form');
  form.method='dialog';
  const close=add('button','關閉','file');
  form.append(close);
  bar.append(title,form);
  const image=add('img');
  const source=external('來源商品頁',photo.source);
  dialog.append(bar,image,source);
  let preview=$('product-photo-dialog');
  if(!preview){
    dialog.id='product-photo-dialog';
    document.body.append(dialog);
    preview=dialog;
  }
  preview.querySelector('h3').textContent=photo.label;
  const currentImage=preview.querySelector('img');
  currentImage.src=photo.data;
  currentImage.alt=photo.label+'實際商品外觀';
  // Commons photos carry an author and licence; shop photos just link to the product page.
  const link=preview.querySelector('a');
  link.href=photo.source;
  link.textContent=photo.credit ? '照片：'+photo.credit+' · '+photo.license+' · Wikimedia Commons' : '來源商品頁';
  if(!preview.open) preview.showModal();
}
function productThumb(photo){
  const button=add('button',null,'product-photo-button');
  button.type='button';
  button.setAttribute('aria-label','放大 '+photo.label+' 商品實照');
  const thumb=add('img',null,'product-thumb');
  thumb.src=photo.data;
  thumb.alt='';
  thumb.loading='lazy';
  thumb.width=52;
  thumb.height=52;
  button.append(thumb);
  button.addEventListener('click',()=>productPhotoCard(photo));
  return button;
}
function productReferenceText(container,reference){
  if(reference.photo) container.append(add('small','圖片款式：'+reference.photo.label,'product-label'));
  if(reference.note) container.append(add('small',reference.note,'product-note'));
}
