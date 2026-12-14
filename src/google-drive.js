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
  // The token is kept on this device until it expires (about an hour), so reloading the page does not ask to sign in again.
  const SESSION_KEY = config.sessionKey || 'gdrive-session';

  function saveSession() {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ token, tokenExpiry, email })); } catch { /* storage unavailable */ }
  }
  function clearSession() {
    token = null;
    tokenExpiry = 0;
    try { localStorage.removeItem(SESSION_KEY); } catch { /* storage unavailable */ }
  }
  function restoreSession() {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (saved?.token && Date.now() < saved.tokenExpiry) {
        token = saved.token;
        tokenExpiry = saved.tokenExpiry;
        email = saved.email || '';
        return true;
      }
    } catch { /* unreadable: sign in again */ }
    clearSession();
    return false;
  }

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

  function requestToken(prompt) {
    return new Promise((resolve, reject) => {
      tokenClient.callback = (response) => (response.error ? reject(new Error(response.error_description || response.error)) : resolve(response));
      tokenClient.error_callback = (error) => reject(new Error(error?.type === 'popup_closed' ? '登入視窗已關閉。' : error?.type === 'popup_failed_to_open' ? '瀏覽器擋住了登入視窗，請允許彈出視窗後再試。' : '登入失敗，請再試一次。'));
      tokenClient.requestAccessToken({ prompt, login_hint: prompt === 'select_account' ? undefined : email || undefined });
    });
  }

  // Google's granular consent lets the user approve only some scopes, so check what was really granted.
  function grantedAll(response) {
    const needed = config.scopes.filter((scope) => scope.startsWith('https://'));
    const granted = String(response.scope || '').split(/\s+/);
    if (needed.every((scope) => granted.includes(scope))) return true;
    try { return google.accounts.oauth2.hasGrantedAllScopes(response, ...needed); } catch { return false; }
  }

  async function sha256(text) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  // selectAccount: always show Google's account chooser (used by 「換帳號登入」).
  async function signIn(selectAccount = false) {
    if (!config.clientId || config.clientId.startsWith('REPLACE_')) throw new Error('還沒設定 Google OAuth 用戶端 ID（config.js 的 clientId）。');
    await loadGoogleScript();
    tokenClient ??= google.accounts.oauth2.initTokenClient({ client_id: config.clientId, scope: config.scopes.join(' '), callback: () => {} });
    // First try silently; if Drive access was not granted, ask again with the full consent screen.
    let response = await requestToken(selectAccount ? 'select_account' : '');
    if (!grantedAll(response)) response = await requestToken('consent');
    if (!grantedAll(response)) {
      throw new Error('Google 沒有授予雲端硬碟存取權。請按「使用 Google 帳號登入」再試一次，並在授權畫面同意存取 Google 雲端硬碟（若畫面列出權限，請全部允許）。');
    }
    token = response.access_token;
    tokenExpiry = Date.now() + (Number(response.expires_in) - 60) * 1000;
    const info = await api('https://www.googleapis.com/oauth2/v3/userinfo');
    const signedIn = String(info.email || '').toLowerCase();
    if (!info.email_verified || !config.allowedEmailHashes.includes(await sha256(signedIn))) {
      google.accounts.oauth2.revoke(token, () => {});
      clearSession();
      email = '';
      throw Object.assign(new Error((signedIn || '這個帳號') + ' 不是受邀的帳號。\n請改用受邀的 Google 帳號，按下方「換帳號登入」選別的帳號。'), { status: 403, wrongAccount: true });
    }
    email = signedIn;
    saveSession();
    return email;
  }

  async function api(url, options = {}, raw = false) {
    if (!token || Date.now() > tokenExpiry) {
      clearSession();
      showGate(true);
      throw authError('登入已過期，請按「重新登入」。');
    }
    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(60000), ...options, headers: { ...(options.headers || {}), Authorization: 'Bearer ' + token } });
    } catch (error) {
      throw Object.assign(new Error(error?.name === 'TimeoutError' ? '連線 Google 逾時，請檢查網路後重試。' : '無法連線到 Google（' + (error?.message || '網路錯誤') + '）。'), { google: true });
    }
    if (response.status === 401) {
      clearSession();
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
    const files = await listFiles(query);
    if (!files.length) throw Object.assign(new Error('雲端硬碟找不到「' + name + '」，或這個帳號沒有權限。'), { status: 404 });
    if (files.length > 1) throw Object.assign(new Error('同一個資料夾裡有 ' + files.length + ' 個「' + name + '」，請只保留一個（其他移到垃圾桶），避免用錯檔案。'), { status: 409 });
    return files[0];
  }

  // Finds a folder by its path of names. If several top folders share the name, uses the one that contains the whole path.
  async function resolveFolder(names) {
    const [top, ...rest] = names;
    const roots = await listFiles('name = ' + quote(top) + ' and mimeType = ' + quote(FOLDER) + ' and trashed = false');
    if (!roots.length) throw Object.assign(new Error('雲端硬碟找不到「' + top + '」資料夾，或這個帳號還沒被分享。'), { status: 404 });
    let firstError = null;
    const found = [];
    for (const root of roots) {
      try {
        let folder = root;
        for (const name of rest) folder = await findChild(folder.id, name, FOLDER);
        found.push(folder);
      } catch (error) {
        firstError ??= error;
      }
    }
    if (found.length > 1) throw Object.assign(new Error('雲端硬碟有 ' + found.length + ' 個「' + names.join('/') + '」，請只保留一個。'), { status: 409 });
    if (!found.length) throw firstError;
    return found[0];
  }

  const listChildren = (folderId) => listFiles(quote(folderId) + ' in parents and trashed = false', 'files(id,name,mimeType,size)');

  async function downloadJson(fileId) {
    return (await api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true', {}, true)).json();
  }

  async function downloadBlob(fileId) {
    return (await api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true', {}, true)).blob();
  }

  // Sign-in screen. The first successful sign-in loads the site (onReady); later ones just renew the token.
  // If a token from an earlier visit is still valid, the site loads right away without the sign-in button.
  // fallback(problem) may show a copy saved on this device instead (problem is null when simply not signed in);
  // it returns true when it did. The screen shows any error in full, so a failure is never silent.
  function buildGate(title, onReady, fallback) {
    const overlay = document.createElement('div');
    overlay.className = 'google-gate';
    overlay.innerHTML = '<div class="google-gate-card"><h1></h1><p class="google-gate-text">請用受邀的 Google 帳號登入。</p>' +
      '<button type="button" class="google-gate-button">使用 Google 帳號登入</button>' +
      '<button type="button" class="google-gate-button google-gate-switch" hidden>換帳號登入</button>' +
      '<button type="button" class="google-gate-link" hidden>先看手機裡存的行程</button>' +
      '<p class="google-gate-status" role="status" hidden></p><p class="google-gate-error" role="alert" hidden></p></div>';
    overlay.querySelector('h1').textContent = title;
    const style = document.createElement('style');
    style.textContent = '.google-gate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(250,249,245,.97);font-family:system-ui,sans-serif;padding:24px}' +
      '.google-gate[hidden]{display:none}.google-gate-card{max-width:420px;text-align:center;color:#222;display:flex;flex-direction:column;align-items:center}.google-gate-card h1{font-size:1.4rem;margin:0 0 .5rem}' +
      '.google-gate-button{margin-top:1rem;min-height:48px;padding:.75rem 1.25rem;border-radius:999px;border:1px solid #888;background:#fff;font-size:1rem;cursor:pointer}' +
      '.google-gate-link{margin-top:.75rem;min-height:44px;padding:.5rem 1rem;border:0;background:none;color:#444;font-size:.95rem;text-decoration:underline;cursor:pointer}' +
      '.google-gate [hidden]{display:none}.google-gate-button:disabled{opacity:.5;cursor:default}.google-gate-status{color:#555;margin-top:1rem}.google-gate-error{color:#b00020;margin-top:1rem;white-space:pre-wrap}';
    document.head.append(style);
    document.body.append(overlay);
    const [button, switchButton, offlineButton] = overlay.querySelectorAll('button');
    const error = overlay.querySelector('.google-gate-error');
    const status = overlay.querySelector('.google-gate-status');
    const setStatus = (text) => { status.textContent = text || ''; status.hidden = !text; };
    const setBusy = (busy) => { for (const node of [button, switchButton, offlineButton]) node.disabled = busy; };
    const showError = (problem) => {
      if (problem?.wrongAccount || problem?.auth) console.warn(problem.message);
      else console.error(problem);
      setStatus('');
      error.textContent = (problem && problem.message) || '登入失敗。';
      error.hidden = false;
      if (problem?.wrongAccount) switchButton.hidden = false;
      overlay.hidden = false;
    };
    let started = false;
    let fromCache = false;
    gate = { overlay, button, switchButton, offlineButton, setStatus, get fromCache() { return fromCache; } };

    async function load() {
      setStatus('已登入 ' + email + '，正在從雲端硬碟載入資料…');
      await onReady(email);
      started = true;
    }
    async function useFallback(problem) {
      if (!fallback || started || !(await fallback(problem))) return false;
      started = true;
      fromCache = true;
      offlineButton.hidden = false;
      return true;
    }
    async function attempt(selectAccount) {
      setBusy(true);
      error.hidden = true;
      try {
        setStatus('登入中…');
        await signIn(selectAccount);
        // The page is showing the saved copy: reload so it starts fresh from Google Drive with the new sign-in.
        if (fromCache) {
          setStatus('已登入，正在更新行程…');
          location.reload();
          return;
        }
        if (!started) await load();
        setStatus('');
        overlay.hidden = true;
      } catch (problem) {
        showError(problem);
      } finally {
        setBusy(false);
      }
    }
    button.addEventListener('click', () => attempt(false));
    switchButton.addEventListener('click', () => attempt(true));
    offlineButton.addEventListener('click', () => { overlay.hidden = true; });

    (async () => {
      const restored = restoreSession();
      // No network at all: go straight to the copy saved on this device, if there is one.
      if (navigator.onLine === false && (await useFallback(Object.assign(new Error('offline'), { offline: true })))) {
        overlay.hidden = true;
      } else if (restored) {
        setBusy(true);
        try {
          await load();
          setStatus('');
          overlay.hidden = true;
        } catch (problem) {
          if (await useFallback(problem)) { setStatus(''); overlay.hidden = true; console.warn(problem); }
          else showError(problem);
        } finally {
          setBusy(false);
        }
      } else if (await useFallback(null)) {
        overlay.hidden = true;
      }
    })().catch(showError);
    return gate;
  }

  function showGate(renew) {
    if (!gate) return;
    gate.button.textContent = renew ? '重新登入' : '使用 Google 帳號登入';
    if (renew) gate.switchButton.hidden = false;
    gate.offlineButton.hidden = !gate.fromCache;
    gate.overlay.hidden = false;
  }

  // Forgets the sign-in on this device and asks Google to revoke the token.
  function signOut() {
    const old = token;
    clearSession();
    email = '';
    if (old) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(old), { method: 'POST', mode: 'no-cors' }).catch(() => {});
  }

  window.GDrive = {
    start(title, onReady, { fallback } = {}) { buildGate(title, onReady, fallback); },
    showSignIn() { showGate(false); },
    signOut,
    setStatus(text) { gate?.setStatus(text); },
    get email() { return email; },
    api, listFiles, findChild, resolveFolder, listChildren, downloadJson, downloadBlob, FOLDER,
  };
})();
