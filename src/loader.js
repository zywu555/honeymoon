'use strict';
// After an allow-listed Google sign-in, loads the trip from Google Drive ("蜜月" folder) and starts the site.
// The published page contains no itinerary, names, flights or Drive links.
async function loadTripFromDrive() {
  const config = window.SITE_CONFIG;
  GDrive.setStatus('正在尋找雲端硬碟資料夾…');
  const folder = await GDrive.resolveFolder([config.driveRoot, config.driveFolder]);
  const children = await GDrive.listChildren(folder.id);
  const child = (name) => children.find((file) => file.name === name);
  const tripFile = child(config.tripFile);
  if (!tripFile) throw new Error('雲端硬碟「' + config.driveFolder + '」裡找不到「' + config.tripFile + '」。');
  GDrive.setStatus('正在讀取行程資料…');
  const [trip, privateData, news] = await Promise.all([
    GDrive.downloadJson(tripFile.id),
    child(config.privateFile) ? GDrive.downloadJson(child(config.privateFile).id) : null,
    child(config.newsFile) ? GDrive.downloadJson(child(config.newsFile).id) : { observed: '', cities: {} },
  ]);
  const photosFolder = child(config.photosFolder);
  const photoFiles = new Map((photosFolder ? await GDrive.listChildren(photosFolder.id) : []).map((file) => [file.name, file.id]));

  // Downloads photos a few at a time and turns each "asset" file name into a local image URL.
  const queue = [];
  let running = 0;
  const limit = (task) => new Promise((resolve, reject) => {
    const run = () => { running++; task().then(resolve, reject).finally(() => { running--; queue.shift()?.(); }); };
    if (running < 6) run(); else queue.push(run);
  });
  // A photo that cannot be loaded is skipped (and counted); it never blocks the itinerary.
  const missing = [];
  let loaded = 0;
  const total = (trip.photos?.length || 0) + Object.keys(trip.products || {}).length + (trip.coverPhoto ? 1 : 0);
  async function embedImage(entry) {
    const { asset, ...metadata } = entry;
    const id = photoFiles.get(asset);
    let data = '';
    if (!id) missing.push(asset + '（雲端硬碟「' + config.photosFolder + '」裡沒有這個檔案）');
    else {
      try { data = URL.createObjectURL(await limit(() => GDrive.downloadBlob(id))); }
      catch (error) { missing.push(asset + '（' + error.message + '）'); }
    }
    GDrive.setStatus('正在載入照片 ' + ++loaded + ' / ' + total + '…');
    return { ...metadata, data };
  }
  trip.photos = await Promise.all((trip.photos || []).map(embedImage));
  trip.products = Object.fromEntries(await Promise.all(Object.entries(trip.products || {}).map(async ([key, value]) => [key, await embedImage(value)])));
  if (trip.coverPhoto) trip.coverPhoto = await embedImage(trip.coverPhoto);

  // Same merge the old build did with data/private.local.json.
  trip.flightTickets ??= [];
  trip.folders = privateData?.folders || [];
  trip.refs = privateData?.refs || [];
  if (privateData) {
    if (privateData.flightTickets?.length) trip.flightTickets = privateData.flightTickets;
    for (const day of trip.days) for (const event of day.events) {
      if (privateData.eventLinks?.[event.id]) event.links.push(...privateData.eventLinks[event.id]);
    }
    for (const stay of trip.stays) Object.assign(stay, privateData.stays?.[stay.start]);
  }
  trip.news = news;
  if (!trip.days?.length) throw new Error('「' + config.tripFile + '」裡沒有 days（逐日行程）。');
  if (missing.length) console.warn('Photos not loaded:', missing);
  return { trip, missing };
}

function renderSiteText(trip) {
  const site = trip.site || {};
  if (site.documentTitle) document.title = site.documentTitle;
  for (const element of document.querySelectorAll('[data-site]')) element.textContent = site[element.dataset.site] ?? element.textContent;
  if (site.coverLabel) document.getElementById('cover').setAttribute('aria-label', site.coverLabel);
  const section = document.getElementById('flights');
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const head = element('div', 'section-head');
  head.innerHTML = '<span class="section-icon"><svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><use href="#i-plane"/></svg></span>';
  head.append(element('h2', null, '往返航班'));
  const grid = element('div', 'flight-grid');
  for (const flight of trip.flights || []) {
    const card = element('article', 'card flight');
    const top = element('div', 'flight-top');
    const time = element('time', null, flight.dateLabel);
    time.dateTime = flight.date;
    top.append(element('strong', null, flight.label), time);
    const city = (end) => {
      const box = element('div');
      const line = element('p', null, end.city + ' ');
      line.append(element('span', 'flight-time', end.time));
      box.append(element('p', 'code', end.code), line);
      return box;
    };
    const cities = element('div', 'flight-cities');
    const arrow = element('span', 'arrow', '⟶');
    arrow.setAttribute('aria-hidden', 'true');
    cities.append(city(flight.from), arrow, city(flight.to));
    const body = element('div', 'flight-body');
    body.append(cities, element('p', 'flight-note', flight.note));
    card.append(top, body);
    grid.append(card);
  }
  section.replaceChildren(head, grid);
}

GDrive.start('蜜月旅行', async () => {
  const { trip, missing } = await loadTripFromDrive();
  GDrive.setStatus('正在顯示行程…');
  renderSiteText(trip);
  startTrip(trip);
  if (missing.length) {
    const note = document.createElement('p');
    note.className = 'fine';
    note.setAttribute('role', 'status');
    note.textContent = '有 ' + missing.length + ' 張照片沒有載入成功，其他內容不受影響。詳情請看瀏覽器主控台。';
    document.getElementById('main').prepend(note);
  }
});
