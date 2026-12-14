'use strict';
// Google sign-in (Google Identity Services token flow) and a small Drive / Sheets client.
// Works on any static host: the page talks to Google directly with the signed-in user's token.
// Privacy comes from Drive sharing; the e-mail allowlist below is an extra check in the UI.
(() => {
  const config = window.SITE_CONFIG;
  const FOLDER = 'application/vnd.google-apps.folder';
  let token = null;
  let tokenExpiry = 0;
  let email = '';
  let tokenClient = null;
  let gate = null;

  const authError = (message) => Object.assign(new Error(message), { status: 401, auth: true });

  function loadGoogleScript() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('無法載入 Google 登入，請檢查網路後重試。'));
      document.head.append(script);
    });
  }

  function requestToken() {
    return new Promise((resolve, reject) => {
      tokenClient.callback = (response) => (response.error ? reject(new Error(response.error_description || response.error)) : resolve(response));
      tokenClient.error_callback = (error) => reject(new Error(error?.type === 'popup_closed' ? '登入視窗已關閉。' : '登入失敗，請再試一次。'));
      tokenClient.requestAccessToken({ prompt: '', login_hint: email || undefined });
    });
  }

  async function sha256(text) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function signIn() {
    if (!config.clientId || config.clientId.startsWith('REPLACE_')) throw new Error('還沒設定 Google OAuth 用戶端 ID（config.js 的 clientId）。');
    await loadGoogleScript();
    tokenClient ??= google.accounts.oauth2.initTokenClient({ client_id: config.clientId, scope: config.scopes.join(' '), callback: () => {} });
    const response = await requestToken();
    const driveScopes = config.scopes.filter((scope) => scope.startsWith('https://'));
    if (!google.accounts.oauth2.hasGrantedAllScopes(response, ...driveScopes)) {
      throw new Error('請勾選允許存取 Google 雲端硬碟，網站才能讀取資料。');
    }
    token = response.access_token;
    tokenExpiry = Date.now() + (Number(response.expires_in) - 60) * 1000;
    const info = await api('https://www.googleapis.com/oauth2/v3/userinfo');
    const signedIn = String(info.email || '').toLowerCase();
    if (!info.email_verified || !config.allowedEmailHashes.includes(await sha256(signedIn))) {
      google.accounts.oauth2.revoke(token, () => {});
      token = null;
      throw Object.assign(new Error((signedIn || '這個帳號') + ' 不在受邀名單裡。'), { status: 403 });
    }
    email = signedIn;
    return email;
  }

  async function api(url, options = {}, raw = false) {
    if (!token || Date.now() > tokenExpiry) {
      showGate(true);
      throw authError('登入已過期，請按「重新登入」。');
    }
    const response = await fetch(url, { ...options, headers: { ...(options.headers || {}), Authorization: 'Bearer ' + token } });
    if (response.status === 401) {
      token = null;
      showGate(true);
      throw authError('登入已過期，請按「重新登入」。');
    }
    if (!response.ok) {
      let detail = '';
      try { detail = (await response.json()).error?.message || ''; } catch { /* not JSON */ }
      throw Object.assign(new Error(detail || 'Google 服務回應錯誤（' + response.status + '）。'), { status: response.status, google: true });
    }
    if (raw) return response;
    return response.status === 204 ? null : response.json();
  }

  const quote = (value) => "'" + String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

  async function listFiles(query, fields = 'files(id,name,mimeType)') {
    const params = new URLSearchParams({ q: query, fields: 'nextPageToken,' + fields, pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' });
    const files = [];
    let pageToken = '';
    do {
      if (pageToken) params.set('pageToken', pageToken);
      const page = await api('https://www.googleapis.com/drive/v3/files?' + params);
      files.push(...page.files);
      pageToken = page.nextPageToken || '';
    } while (pageToken);
    return files;
  }

  async function findChild(parentId, name, mimeType) {
    const query = quote(parentId) + ' in parents and name = ' + quote(name) + ' and trashed = false' + (mimeType ? ' and mimeType = ' + quote(mimeType) : '');
    const [file] = await listFiles(query);
    if (!file) throw Object.assign(new Error('雲端硬碟找不到「' + name + '」，或這個帳號沒有權限。'), { status: 404 });
    return file;
  }

  // Finds a folder by its path of names, starting from a top folder name the user can see.
  async function resolveFolder(names) {
    const [top, ...rest] = names;
    const [root] = await listFiles('name = ' + quote(top) + ' and mimeType = ' + quote(FOLDER) + ' and trashed = false');
    if (!root) throw Object.assign(new Error('雲端硬碟找不到「' + top + '」資料夾，或這個帳號還沒被分享。'), { status: 404 });
    let folder = root;
    for (const name of rest) folder = await findChild(folder.id, name, FOLDER);
    return folder;
  }

  const listChildren = (folderId) => listFiles(quote(folderId) + ' in parents and trashed = false', 'files(id,name,mimeType,size)');

  async function downloadJson(fileId) {
    return (await api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true', {}, true)).json();
  }

  async function downloadBlob(fileId) {
    return (await api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true', {}, true)).blob();
  }

  async function uploadFile(folderId, name, blob) {
    const boundary = 'b' + crypto.randomUUID();
    const metadata = JSON.stringify({ name, parents: [folderId], mimeType: blob.type || 'application/octet-stream' });
    const body = new Blob([
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metadata + '\r\n',
      '--' + boundary + '\r\nContent-Type: ' + (blob.type || 'application/octet-stream') + '\r\n\r\n', blob, '\r\n--' + boundary + '--',
    ]);
    return api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name', {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body,
    });
  }

  async function trashFile(fileId) {
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?supportsAllDrives=true', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }),
    });
  }

  // Sign-in screen. First sign-in loads the site (onReady); later ones just renew the token.
  function buildGate(title, onReady) {
    const overlay = document.createElement('div');
    overlay.className = 'google-gate';
    overlay.innerHTML = '<div class="google-gate-card"><h1></h1><p class="google-gate-text">請用受邀的 Google 帳號登入。</p>' +
      '<button type="button" class="google-gate-button">使用 Google 帳號登入</button><p class="google-gate-error" role="alert" hidden></p></div>';
    overlay.querySelector('h1').textContent = title;
    const style = document.createElement('style');
    style.textContent = '.google-gate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(250,249,245,.97);font-family:system-ui,sans-serif;padding:24px}' +
      '.google-gate[hidden]{display:none}.google-gate-card{max-width:360px;text-align:center;color:#222}.google-gate-card h1{font-size:1.4rem;margin:0 0 .5rem}' +
      '.google-gate-button{margin-top:1rem;padding:.75rem 1.25rem;border-radius:999px;border:1px solid #888;background:#fff;font-size:1rem;cursor:pointer}' +
      '.google-gate-error{color:#b00020;margin-top:1rem}';
    document.head.append(style);
    document.body.append(overlay);
    const button = overlay.querySelector('button');
    const error = overlay.querySelector('.google-gate-error');
    let started = false;
    button.addEventListener('click', async () => {
      button.disabled = true;
      error.hidden = true;
      try {
        await signIn();
        overlay.hidden = true;
        if (!started) {
          await onReady(email);
          started = true;
        }
      } catch (problem) {
        overlay.hidden = false;
        error.textContent = problem.message || '登入失敗。';
        error.hidden = false;
      } finally {
        button.disabled = false;
      }
    });
    return { overlay, button };
  }

  function showGate(renew) {
    if (!gate) return;
    gate.button.textContent = renew ? '重新登入' : '使用 Google 帳號登入';
    gate.overlay.hidden = false;
  }

  window.GDrive = {
    start(title, onReady) { gate = buildGate(title, onReady); },
    get email() { return email; },
    api, listFiles, findChild, resolveFolder, listChildren, downloadJson, downloadBlob, uploadFile, trashFile, FOLDER,
  };
})();
