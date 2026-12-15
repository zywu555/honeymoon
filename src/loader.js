'use strict';
// After an allow-listed Google sign-in, loads the trip from Google Drive ("蜜月" folder) and starts the site.
// The published page contains no itinerary, names, flights or Drive links.
// Each successful load is saved on this device (TripCache), so the next visit can open offline or without signing in.
async function fetchTripFromDrive() {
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
  if (!trip.days?.length) throw new Error('「' + config.tripFile + '」裡沒有 days（逐日行程）。');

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

  // Downloads the photos a few at a time. A photo that cannot be loaded is skipped (and listed); it never blocks the itinerary.
  const photosFolder = child(config.photosFolder);
  const photoFiles = new Map((photosFolder ? await GDrive.listChildren(photosFolder.id) : []).map((file) => [file.name, file.id]));
  // The couple's own photos (cover carousel + round avatar) are optional: found by file name in the photos folder, no 行程.json entry needed.
  const couple = {};
  const covers = (config.coupleCovers || []).filter((name) => photoFiles.has(name)).map((asset) => ({ asset, title: '我們的合照' }));
  if (covers.length) couple.covers = covers;
  if (photoFiles.has(config.coupleAvatar)) couple.avatar = { asset: config.coupleAvatar, title: '我們' };
  if (photoFiles.has(config.heroPhoto)) couple.hero = { asset: config.heroPhoto, title: '我們的合照' };
  if (Object.keys(couple).length) trip.couple = couple;
  const assets = [...new Set([...(trip.photos || []), ...Object.values(trip.products || {}), trip.coverPhoto, ...covers, couple.avatar, couple.hero].filter(Boolean).map((entry) => entry.asset))];
  const photos = {};
  const missing = [];
  let loaded = 0;
  let next = 0;
  async function worker() {
    while (next < assets.length) {
      const asset = assets[next++];
      const id = photoFiles.get(asset);
      if (!id) missing.push(asset + '（雲端硬碟「' + config.photosFolder + '」裡沒有這個檔案）');
      else {
        try {
          const blob = await GDrive.downloadBlob(id);
          photos[asset] = { type: blob.type, bytes: await blob.arrayBuffer() };
        } catch (error) {
          missing.push(asset + '（' + error.message + '）');
        }
      }
      GDrive.setStatus('正在載入照片 ' + ++loaded + ' / ' + assets.length + '…');
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  if (missing.length) console.warn('Photos not loaded:', missing);
  return { savedAt: new Date().toISOString(), trip, news, photos };
}

// Turns a saved entry (from Drive or from this device) into the trip the page renders: each "asset" becomes a local image URL.
function prepareTrip(entry) {
  const trip = structuredClone(entry.trip);
  let missing = 0;
  const image = ({ asset, ...metadata }) => {
    const photo = entry.photos[asset];
    if (!photo) missing++;
    return { ...metadata, data: photo ? URL.createObjectURL(new Blob([photo.bytes], { type: photo.type })) : '' };
  };
  trip.photos = (trip.photos || []).map(image);
  trip.products = Object.fromEntries(Object.entries(trip.products || {}).map(([key, value]) => [key, image(value)]));
  if (trip.coverPhoto) trip.coverPhoto = image(trip.coverPhoto);
  if (trip.couple) {
    trip.couple = { ...trip.couple };
    if (trip.couple.covers) trip.couple.covers = trip.couple.covers.map(image);
    if (trip.couple.avatar) trip.couple.avatar = image(trip.couple.avatar);
    if (trip.couple.hero) trip.couple.hero = image(trip.couple.hero);
  }
  trip.news = entry.news || { observed: '', cities: {} };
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

function notice(className, text, buttonLabel, onClick) {
  const box = document.createElement('div');
  box.className = 'site-notice ' + className;
  box.setAttribute('role', 'status');
  const message = document.createElement('p');
  message.textContent = text;
  box.append(message);
  if (buttonLabel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'file';
    button.textContent = buttonLabel;
    button.addEventListener('click', onClick);
    box.append(button);
  }
  document.getElementById('main').prepend(box);
}

const savedTime = (iso) => new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

let tripShown = false;
// offline: undefined = fresh from Drive; null = saved copy because nobody is signed in; an Error = saved copy because Drive could not be reached.
function showTrip(entry, offline) {
  tripShown = true;
  const { trip, missing } = prepareTrip(entry);
  renderSiteText(trip);
  startTrip(trip);
  if (missing) notice('fine', '有 ' + missing + ' 張照片沒載入，重新整理試試。');
  if (offline !== undefined) {
    const why = !offline ? '這支手機還沒登入' : offline.offline ? '現在沒有網路' : offline.slow ? '網路太慢' : '現在連不到雲端硬碟';
    notice('offline-note', why + '，先顯示 ' + savedTime(entry.savedAt) + ' 存在這支手機的行程。', '登入更新', () => GDrive.showSignIn());
  }
}

(async () => {
  const saved = await TripCache.load();
  GDrive.start('蜜月旅行', async () => {
    const download = fetchTripFromDrive();
    let entry;
    if (saved) {
      // With a saved copy, a slow network does not keep the trip from opening: after 15 seconds the saved copy is shown,
      // and the download keeps going in the background so the next visit is up to date.
      let timer;
      const slow = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('slow network'), { slow: true })), 15000); });
      try {
        entry = await Promise.race([download, slow]);
      } catch (error) {
        if (error.slow) download.then((late) => TripCache.save(late)).catch(() => {});
        throw error;
      } finally {
        clearTimeout(timer);
      }
    } else entry = await download;
    GDrive.setStatus('正在顯示行程…');
    let stored = true;
    try { await TripCache.save(entry); } catch (error) { stored = false; console.warn('Offline copy not saved:', error); }
    showTrip(entry);
    if (!stored) notice('fine', '這個瀏覽器沒辦法把行程存在手機裡，沒有網路時會打不開。');
  }, {
    fallback: saved ? async (problem) => {
      if (tripShown) return false;
      showTrip(saved, problem);
      return true;
    } : null,
  });
})();

// 「登出／清除資料」 in the footer: forgets the sign-in, the saved trip and photos, and the saved booking code.
async function signOutAndClear() {
  if (!confirm('要登出，並清除這支手機裡的行程、照片和訂位代號嗎？')) return;
  GDrive.signOut();
  await TripCache.clear();
  try { localStorage.removeItem(BOOKING_CODE_KEY); } catch { /* storage unavailable */ }
  location.replace(location.pathname);
}
