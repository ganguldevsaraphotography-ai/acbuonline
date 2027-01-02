/* ACBU website: vanilla JavaScript single-page app.
   Content is shared through Firebase (see firebase-config.js); without it the site falls back to
   this browser (localStorage). Member details and compere requests are
   encrypted (AES-GCM + RSA-OAEP); only the admin password can unlock them. */
(() => {
  'use strict';

  /* ---------- Constants & helpers ---------- */
  const KEY = 'acbu_db_v2';
  const SESSION_KEY = 'acbu_member_session';
  const DEFAULT_ADMIN_PASSWORD = 'admin@acbu'; // change under Admin > Settings straight away
  const ITER = 150000;
  const TAGLINE = 'The Broadcasting Unit of Ananda College';
  const DEFAULT_VISION = 'To be the leading school-based media unit in Sri Lanka, inspiring young voices to inform, entertain and lead with integrity.';
  const DEFAULT_MISSION = 'To train Anandians in broadcasting, announcing and media production, and to serve the school and the wider community through quality, ethical and creative programming.';
  const LB_MEDIA = [['si', 'Sinhala medium'], ['en', 'English medium']];
  const LB_DIVS = [['senior', 'Senior'], ['intermediate', 'Intermediate'], ['junior', 'Junior']];
  const lbLists = () => { const o = {}; LB_MEDIA.forEach(([m]) => LB_DIVS.forEach(([d]) => { o[m + '_' + d] = []; })); return o; };
  const themeBlank = () => ({ heading: '', text: '', banner: '', menu: '', panel: '', accent: '', pagebg: '' });
  // Words on each tab. Anything an admin changes in Admin > Page texts overrides these originals.
  const TEXT_DEFAULTS = {
    nav_about: 'Home', nav_news: 'News', nav_projects: 'Projects', nav_sports: 'ACBU Sports', nav_archives: 'Archives', nav_resources: 'ACBU Online Resources', nav_leaderboard: 'CDP Leaderboard', nav_compere: 'Request Comperes',
    news_title: 'News', news_sub: 'Our newest posts from social media, in one place.',
    projects_title: 'Projects', projects_sub: 'Our ongoing, upcoming and completed projects.',
    sports_title: 'ACBU Sports', sports_sub: 'Your one stop for all Ananda sports',
    archives_title: 'Archives', archives_sub: 'Videos, photos and memories from our past years.',
    resources_title: 'ACBU Online Resources', resources_sub: 'Learning material and tools for members.',
    leaderboard_title: 'CDP Leaderboard', leaderboard_sub: 'See how members rank.',
    compere_title: 'Request Comperes', compere_sub: 'Tell us about your event and the language you need. We will get back to you.',
    member_title: 'Member Login', member_sub: 'New accounts are reviewed and approved by an admin before they can log in.',
    about_introEyebrow: 'What is ACBU', about_visionLabel: 'Our vision', about_missionLabel: 'Our mission',
    about_histEyebrow: 'History', about_histTitle: 'How we got here', about_mastersEyebrow: 'Guidance', about_mastersTitle: 'Masters in charge',
    about_offEyebrow: 'Leadership', about_offTitle: 'Board of officials', about_execTitle: 'Executive Committee', about_nonExecTitle: 'Non-Executive Committee',
    footer_initiative: 'An initiative by the 54th board of officials', footer_credit: 'Website designed and developed by Gangul Devsara'
  };
  const tx = k => { const v = db && db.texts && db.texts[k]; return (typeof v === 'string' && v.trim()) ? v : TEXT_DEFAULTS[k]; };
  const TEXT_GROUPS = [
    ['Menu names (the tab names at the top)', [['nav_about', 'About'], ['nav_news', 'News'], ['nav_projects', 'Projects'], ['nav_sports', 'ACBU Sports'], ['nav_archives', 'Archives'], ['nav_resources', 'ACBU Online Resources'], ['nav_leaderboard', 'CDP Leaderboard'], ['nav_compere', 'Request Comperes']]],
    ['News tab', [['news_title', 'Heading'], ['news_sub', 'Line under the heading']]],
    ['Projects tab', [['projects_title', 'Heading'], ['projects_sub', 'Line under the heading']]],
    ['ACBU Sports tab', [['sports_title', 'Heading'], ['sports_sub', 'Line under the heading']]],
    ['Archives tab', [['archives_title', 'Heading'], ['archives_sub', 'Line under the heading']]],
    ['ACBU Online Resources tab', [['resources_title', 'Heading'], ['resources_sub', 'Line under the heading']]],
    ['CDP Leaderboard tab', [['leaderboard_title', 'Heading'], ['leaderboard_sub', 'Line under the heading']]],
    ['Request Comperes tab', [['compere_title', 'Heading'], ['compere_sub', 'Line under the heading']]],
    ['Member login page', [['member_title', 'Heading'], ['member_sub', 'Line under the heading']]],
    ['About tab', [['about_introEyebrow', 'Small title above the introduction'], ['about_visionLabel', 'Vision box title'], ['about_missionLabel', 'Mission box title'], ['about_histEyebrow', 'History: small title'], ['about_histTitle', 'History: heading'], ['about_mastersEyebrow', 'Masters: small title'], ['about_mastersTitle', 'Masters: heading'], ['about_offEyebrow', 'Officials: small title'], ['about_offTitle', 'Officials: heading'], ['about_execTitle', 'Sub heading for the first group of officials'], ['about_nonExecTitle', 'Sub heading for the other officials']]],
    ['Footer (bottom of every page)', [['footer_initiative', 'Initiative line'], ['footer_credit', 'Credit line']]]
  ];
  const ARCH_TYPES = ['Video', 'Photo', 'Document', 'Audio', 'Other'];
  const INTERNAL_LINK = /^\/?(isac|about|news|projects|sports|archives|compere)\/?$/i;
  const lbBoards = () => [1, 2, 3, 4, 5].map(n => ({ title: 'Leaderboard ' + n, lists: lbLists() }));

  const $ = (s, r = document) => r.querySelector(s);
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const today = () => new Date().toISOString().slice(0, 10);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => { try { const x = new URL(String(u || ''), location.href); return ['http:', 'https:', 'mailto:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } };
  const safeImg = u => (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(u || '') || /^https?:\/\//.test(u || '')) ? u : '';
  const cssUrl = u => safeImg(u).replace(/["'()\\\s<>]/g, c => encodeURIComponent(c));
  const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const fmtDate = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
  const get = p => p.split('.').reduce((o, k) => o[k], db);
  const setPath = (p, v) => { const parts = p.split('.'); const last = parts.pop(); parts.reduce((o, k) => o[k], db)[last] = v; };

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3000);
  }

  function fileToDataUrl(file, max = 1200, png = false) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          const ctx = c.getContext('2d');
          if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = reject; img.src = r.result;
      };
      r.onerror = reject; r.readAsDataURL(file);
    });
  }

  /* ---------- Cryptography ---------- */
  const enc = new TextEncoder(), dec = new TextDecoder();
  const HAS_CRYPTO = !!(window.crypto && crypto.subtle);
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
  const rand = n => crypto.getRandomValues(new Uint8Array(n));

  async function pwKey(pw, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function pwVerifier(pw, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, 256));
  }
  async function aesSeal(key, obj) {
    const iv = rand(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function aesOpen(key, box) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
    return JSON.parse(dec.decode(pt));
  }
  const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  let pubKeyCache = null;
  async function pubKey() {
    if (!pubKeyCache) pubKeyCache = await crypto.subtle.importKey('jwk', db.crypto.pub, RSA, false, ['encrypt']);
    return pubKeyCache;
  }
  async function hybridSeal(obj) {
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const box = await aesSeal(k, obj);
    const wrapped = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, await pubKey(), await crypto.subtle.exportKey('raw', k));
    return { ...box, k: b64(wrapped) };
  }
  async function hybridOpen(priv, rec) {
    const raw = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, priv, unb64(rec.k));
    const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    return aesOpen(k, rec);
  }
  async function setupCrypto(adminPassword) {
    const kp = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
    const privJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const salt = rand(16);
    db.crypto = {
      v: 1, pub: await crypto.subtle.exportKey('jwk', kp.publicKey),
      salt: b64(salt), wrapped: await aesSeal(await pwKey(adminPassword, salt), privJwk),
      emailSalt: b64(rand(16)), defaultPw: adminPassword === DEFAULT_ADMIN_PASSWORD
    };
    pubKeyCache = null;
  }
  async function unlockAdmin(password) {
    try {
      const jwk = await aesOpen(await pwKey(password, unb64(db.crypto.salt)), db.crypto.wrapped);
      adminPriv = await crypto.subtle.importKey('jwk', jwk, RSA, false, ['decrypt']);
      return true;
    } catch { return false; }
  }
  async function emailId(email) {
    return hex(await crypto.subtle.digest('SHA-256', enc.encode(db.crypto.emailSalt + '::' + String(email).trim().toLowerCase())));
  }

/* ---------- Firebase (shared online storage) ---------- */
  const FB_CFG = window.ACBU_FIREBASE || {};
  const FB_ON = !!(FB_CFG.apiKey && FB_CFG.projectId);
  const FB_VER = '10.12.2';
  const PREVIEW = /[?&]preview=1/.test(location.search);   // the admin's draft preview opens the site with ?preview=1
  const Q = PREVIEW ? '?preview=1' : '';
  let fb = null, remoteOk = false, lastStamp = 0;
  async function fbInit() {
    if (fb || !FB_ON) return fb;
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    const [appM, authM, fsM] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    const app = appM.initializeApp(FB_CFG);
    fb = { a: authM, f: fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
    return fb;
  }
  const fdoc = (c, id) => fb.f.doc(fb.db, c, id);

  // small image cache so repeat visitors do not re-download photos
  const idb = (() => {
    let p;
    const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('acbu_cache', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    return {
      async get(k) { try { const d = await open(); return await new Promise(res => { const q = d.transaction('img').objectStore('img').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch { return undefined; } },
      async set(k, v) { try { const d = await open(); d.transaction('img', 'readwrite').objectStore('img').put(v, k); } catch { /* cache only */ } }
    };
  })();

  async function walk(o, fn) {
    const keys = Array.isArray(o) ? o.map((_, i) => i) : Object.keys(o);
    for (const k of keys) {
      const v = o[k];
      if (typeof v === 'string') o[k] = await fn(v);
      else if (v && typeof v === 'object') await walk(v, fn);
    }
  }
  const imgHash = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s))).slice(0, 40);
  const IMG_REF = /^img:[0-9a-f]{40}$/;
  const publicCopy = () => { const { members, requests, crypto: _c, archives, ...pub } = db; return JSON.parse(JSON.stringify(pub)); };

  // Photos are stored one per document and the page text points to them by hash (Firestore documents max out at 1 MB).
  async function imageToRef(s) {
    if (!/^data:image\//.test(s)) return s;
    if (s.length > 950000) throw new Error('One of the photos is too large. Please upload a smaller one.');
    const h = await imgHash(s);
    if ((await idb.get(h)) === undefined) { await fb.f.setDoc(fdoc('images', h), { d: s }); idb.set(h, s); }
    return 'img:' + h;
  }
  async function buildPublicJson() { const pub = publicCopy(); await walk(pub, imageToRef); return JSON.stringify(pub); }
  let lastJson = '';
  // Edits are saved as a private draft; "Publish changes" copies the draft to the live site.
  async function pushPublic(goLive) {
    if (!FB_ON || !fb || !isAdmin()) return false;
    if (!remoteOk) throw new Error('Site content did not load from the server. Refresh the page and try again.');
    const json = await buildPublicJson();
    if (!goLive && json === lastJson) return false;
    const stamp = Date.now();
    await fb.f.setDoc(fdoc('private', 'draft'), { json, updated: stamp });
    if (goLive) { await fb.f.setDoc(fdoc('site', 'content'), { json, updated: stamp }); lastStamp = stamp; }
    lastJson = json;
    return true;
  }
  let pushT = null, pushBusy = false, pushAgain = false, pubState = 'live';
  const pubBarInner = () => {
    const label = { live: 'Everything is published.', draft: 'Changes saved as a draft. Visitors cannot see them until you publish.', saving: 'Publishing…', error: 'Could not save. Check your connection.' }[pubState];
    return `<span class="pubdot ${pubState}"></span><span class="pubtext">${label}</span>
      <button class="btn small ghost" data-action="preview">Preview site</button>
      <button class="btn small maroon" data-action="publish" ${pubState === 'live' || pubState === 'saving' ? 'disabled' : ''}>Publish changes</button>`;
  };
  function setPubState(s) { pubState = s; const el = document.getElementById('pubBar'); if (el) el.innerHTML = pubBarInner(); }
  function schedulePush() { if (FB_ON && isAdmin()) { clearTimeout(pushT); pushT = setTimeout(runPush, 1200); } }
  async function runPush() {
    pushT = null;
    if (pushBusy) { pushAgain = true; return; }
    pushBusy = true;
    try { const changed = await pushPublic(false); if (changed) setPubState('draft'); }
    catch (err) { console.error(err); setPubState('error'); toast('Could not save online: ' + (err.message || err.code)); }
    pushBusy = false;
    if (pushAgain) { pushAgain = false; schedulePush(); }
  }
  async function flushDraft() {
    if (pushT) { clearTimeout(pushT); await runPush(); }
    while (pushBusy || pushT) await new Promise(r => setTimeout(r, 150));
  }
  async function publishNow() {
    await flushDraft();
    setPubState('saving');
    try { await pushPublic(true); setPubState('live'); toast('Published. Visitors can see your changes now.'); }
    catch (err) { console.error(err); setPubState('draft'); toast('Could not publish: ' + (err.message || err.code)); }
  }
  async function resolveRefs(obj) {
    const refs = new Set();
    await walk(obj, async s => { if (IMG_REF.test(s)) refs.add(s.slice(4)); return s; });
    if (!refs.size) return;
    const imgs = {};
    await Promise.all([...refs].map(async h => {
      let d = await idb.get(h);
      if (d === undefined) {
        try { const s = await fb.f.getDoc(fdoc('images', h)); d = s.exists() ? s.data().d : ''; if (d) idb.set(h, d); } catch { d = ''; }
      }
      imgs[h] = d || '';
    }));
    await walk(obj, async s => IMG_REF.test(s) ? imgs[s.slice(4)] : s);
  }
  async function applyContent(json) {
    const pub = JSON.parse(json);
    const lazy = pub.isac; delete pub.isac;          // the ISAC page photos load only when that page is opened
    await resolveRefs(pub);
    const keep = { members: db.members || [], requests: db.requests || [], crypto: db.crypto || null, archives: db.archives || [] };
    db = Object.assign(defaults(), pub, keep);
    if (lazy) db.isac = lazy;
    state.isacReady = false;
    migrate();
  }
  async function ensureIsac() {
    if (!FB_ON || state.isacReady) return;
    try { await resolveRefs(db.isac); } catch (err) { console.error(err); }
    state.isacReady = true;
  }

  /* ---------- Archives: their own Firestore collection, edited in Admin > Archives ---------- */
  let archLoaded = false, archFull = false, archBusy = false, archSnap = {}, archT = null;
  async function loadArchives(full) {
    if (!FB_ON) { archLoaded = true; archFull = true; return; }
    if (!archLoaded) {
      try {
        const snap = await fb.f.getDocs(fb.f.collection(fb.db, 'archives'));
        db.archives = snap.docs.map(x => ({ ...x.data(), id: x.id }));
      } catch (err) { console.error(err); state.archError = true; db.archives = db.archives || []; }
      archLoaded = true;
    }
    if (full && !archFull && !state.archError) {
      await resolveRefs(db.archives);
      archFull = true; archSnap = {};
      db.archives.forEach(x => { archSnap[x.id] = JSON.stringify(x); });
    }
  }
  function scheduleArchiveSync() { if (FB_ON && isAdmin() && archFull) { clearTimeout(archT); archT = setTimeout(syncArchives, 1200); } }
  async function syncArchives() {
    if (archBusy) { scheduleArchiveSync(); return; }
    archBusy = true;
    try {
      const cur = new Map(db.archives.map(x => [x.id, x]));
      for (const id of Object.keys(archSnap)) if (!cur.has(id)) { await fb.f.deleteDoc(fdoc('archives', id)); delete archSnap[id]; }
      let n = 0;
      for (const [id, item] of cur) {
        const s = JSON.stringify(item);
        if (archSnap[id] === s) continue;
        const d = JSON.parse(s); delete d.id;
        await walk(d, imageToRef);
        await fb.f.setDoc(fdoc('archives', id), d);
        archSnap[id] = s; n++;
      }
      if (n) toast('Archive saved');
    } catch (err) { console.error(err); toast('Could not save the archive: ' + (err.message || err.code)); }
    archBusy = false;
  }
  async function publishCrypto() {
    const c = db.crypto;
    await fb.f.setDoc(fdoc('site', 'crypto'), { v: c.v, pub: c.pub, emailSalt: c.emailSalt });
    await fb.f.setDoc(fdoc('private', 'crypto'), { salt: c.salt, wrapped: c.wrapped });
  }
  async function loadAdminData() {
    const { getDocs, collection } = fb.f;
    const [ms, rs] = await Promise.all([getDocs(collection(fb.db, 'members')), getDocs(collection(fb.db, 'requests'))]);
    db.members = ms.docs.map(x => ({ ...x.data(), id: x.id }));
    db.requests = rs.docs.map(x => ({ ...x.data(), id: x.id }));
  }
  async function remote(op, col, id, data) {
    if (!FB_ON) return true;
    try { const r = fdoc(col, id); if (op === 'update') await fb.f.updateDoc(r, data); else await fb.f.deleteDoc(r); return true; }
    catch (err) { console.error(err); toast('Could not save online. Unlock the admin panel again and retry.'); return false; }
  }
  async function initRemote() {
    db = defaults(); db.members = []; db.requests = []; db.crypto = null;
    try {
      await Promise.race([(async () => {
        await fbInit();
        if (PREVIEW) await new Promise(res => { let un; un = fb.a.onAuthStateChanged(fb.auth, () => { if (un) un(); res(); }); });
        const [cs0, ks] = await Promise.all([fb.f.getDoc(fdoc('site', 'content')), fb.f.getDoc(fdoc('site', 'crypto'))]);
        let cs = cs0;
        if (PREVIEW && fb.auth.currentUser && fb.auth.currentUser.email === FB_CFG.adminEmail) { const ds = await fb.f.getDoc(fdoc('private', 'draft')); if (ds.exists()) cs = ds; }
        if (ks.exists()) db.crypto = Object.assign({ defaultPw: false }, ks.data());
        if (cs.exists()) { lastStamp = cs0.exists() ? (cs0.data().updated || 0) : 0; await applyContent(cs.data().json); } else migrate();
        remoteOk = true;
      })(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 9000))]);
      if (!PREVIEW) startLive();
    } catch (err) { console.error(err); migrate(); toast('Could not reach the server. Showing the default content.'); }
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY));
      if (s && remoteOk && !PREVIEW) { const snap = await fb.f.getDoc(fdoc('members', s.id)); if (!snap.exists() || snap.data().status !== 'approved') sessionStorage.removeItem(SESSION_KEY); }
    } catch { sessionStorage.removeItem(SESSION_KEY); }
  }
  // visitors see new scores and posts within seconds, without refreshing
  function startLive() {
    fb.f.onSnapshot(fdoc('site', 'content'), async snap => {
      if (!snap.exists() || snap.metadata.hasPendingWrites || isAdmin()) return;
      const st = snap.data().updated || 0;
      if (st === lastStamp) return;
      lastStamp = st;
      try { await applyContent(snap.data().json); } catch (err) { return console.error(err); }
      const ae = document.activeElement;
      if (ae && app.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      rerender();
    }, err => console.error(err));
  }

  // WhatsApp alert (CallMeBot). It only says that a request arrived: the details stay encrypted.
  function notifyWhatsApp(text) {
    const n = window.ACBU_NOTIFY || {};
    if (!n.whatsappPhone || !n.whatsappApiKey) return;
    try {
      const url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(n.whatsappPhone) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(n.whatsappApiKey);
      fetch(url, { mode: 'no-cors', keepalive: true }).catch(() => {});
    } catch { /* an alert must never break the form */ }
  }

  /* ---------- Data ---------- */
  function defaults() {
    return {
      site: { name: 'ACBU', tagline: 'The Broadcasting Unit of Ananda College', contactEmail: '', facebook: '', instagram: '' },
      hero: [
        { eyebrow: '', title: TAGLINE, text: '', image: '' },
        { eyebrow: '', title: TAGLINE, text: '', image: '' }
      ],
      about: {
        introTitle: 'Our story',
        vision: DEFAULT_VISION,
        mission: DEFAULT_MISSION,
        intro: 'This is sample text. Replace it from the admin panel with your introduction to ACBU: who you are, what you stand for and what members can expect.',
        quote: '“Replace this with the ACBU motto or a favourite line.”',
        photo1: '', photo2: '', photo3: '', photo4: '',
        historyText: 'Replace this with the story of how ACBU began and how it has grown over the years. Write it as ordinary paragraphs. No bullets or timeline needed.',
        stats: [
          { value: '00', label: 'Edit in admin' }, { value: '00', label: 'Edit in admin' }, { value: '00', label: 'Edit in admin' }, { value: '00', label: 'Edit in admin' }
        ],
        masters: [{ name: 'Sample Master', role: 'Master in Charge', bio: 'Short bio goes here.', photo: '' }],
        officials: [
          { name: 'Sample President', role: 'President', photo: '' },
          { name: 'Sample Secretary', role: 'Secretary', photo: '' },
          { name: 'Sample Treasurer', role: 'Treasurer', photo: '' }
        ]
      },
      banners: { news: '', projects: '', sports: '', resources: '', leaderboard: '', compere: '', member: '' },
      sports: {
        scores: [{ id: uid(), sport: 'Cricket', status: 'Upcoming', home: 'Ananda College', away: 'Opponent', homeLogo: '', awayLogo: '', homeScore: '', awayScore: '', winner: 'None', result: '', date: today(), time: '', venue: 'Venue', note: '', recap: '' }],
        posts: [{ id: uid(), sport: 'Rugby', title: 'Sample sports headline', caption: '', image: '', link: '', date: today() }]
      },
      news: [{ id: uid(), caption: 'Sample post. Add your latest social media posts from the admin panel.', image: '', link: '', platform: 'Instagram', date: today() }],
      projects: [{ id: uid(), title: 'Sample Project', status: 'Ongoing', description: 'Describe the project, its goals and how members can get involved.', image: '', link: '' }],
      resources: [{ id: uid(), title: 'Sample Resource', category: 'General', description: 'Add links to documents, recordings, guides and more.', link: '' }],
      leaderboard: [],
      archives: [],
      texts: {},
      bannerHide: {},
      bannerPos: {},
      hiddenTabs: {},
      isac: { title: 'ISAC', tagline: 'Organised by the Broadcasting Unit of Ananda College', about: '', siteUrl: 'https://isac.acbuonline.lk', history: [], winners: [], gallery: [] },
      theme: themeBlank(),
      leaderboards: lbBoards(),
      requests: [],
      members: []
    };
  }

  let db, adminPriv = null;
  const adminCache = { members: [], requests: [] };

  // Font colours chosen in Admin > Font colours. Empty = the original colour.
  const VOICE_FONT = 'Voice of Ananda (bold italic)';      // Admin > Title font
  function applyTheme() {
    document.documentElement.classList.toggle('voice-font', !!(db && db.site && db.site.headFont === VOICE_FONT));
    const t = (db && db.theme) || {};
    const ok = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '';
    const root = document.documentElement.style;
    root.setProperty('--heading', ok(t.heading));
    root.setProperty('--body-text', ok(t.text));
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const mixc = (h, to, p) => '#' + rgb(h).map((v, i) => Math.round(v + (to[i] - v) * p).toString(16).padStart(2, '0')).join('');
    const pc = ok(t.panel);
    root.setProperty('--maroon', pc);
    root.setProperty('--maroon-d', pc ? mixc(pc, [0, 0, 0], .3) : '');
    root.setProperty('--maroon-l', pc ? mixc(pc, [255, 255, 255], .16) : '');
    root.setProperty('--gold', ok(t.accent));
    root.setProperty('--gold-d', ok(t.accent) ? mixc(ok(t.accent), [0, 0, 0], .15) : '');
    root.setProperty('--bg', ok(t.pagebg));
    let css = '';
    if (ok(t.banner)) css += `.page-banner h1, .page-banner .banner-title, .banner-sub { color: ${ok(t.banner)} !important; }`;
    if (ok(t.menu)) css += `.nav a, .nav a:hover, .nav a.active, .act-link, .brand-text strong, .brand-text small, .nav-toggle { color: ${ok(t.menu)} !important; } .nav a:hover, .nav a.active { border-bottom-color: ${ok(t.menu)} !important; }`;
    let el = document.getElementById('themeStyle');
    if (!el) { el = document.createElement('style'); el.id = 'themeStyle'; document.head.appendChild(el); }
    el.textContent = css;
  }

  function save() {
    applyTheme();
    if (FB_ON) { schedulePush(); scheduleArchiveSync(); return true; }
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
    catch { toast('Storage is full. Remove some images or export a backup.'); return false; }
  }
  function migrate() {
    if (db.site && /^welcome to our community$/i.test(db.site.tagline || '')) db.site.tagline = TAGLINE;
    if (!db.sports) db.sports = defaults().sports;
    db.theme = Object.assign(themeBlank(), db.theme || {});
    if (!db.texts || typeof db.texts !== 'object') db.texts = {};
    if (!db.bannerHide || typeof db.bannerHide !== 'object') db.bannerHide = {};
    if (!db.bannerPos || typeof db.bannerPos !== 'object') db.bannerPos = {};
    if (!db.hiddenTabs || typeof db.hiddenTabs !== 'object') db.hiddenTabs = {};
    if (db.about.execCount === undefined) db.about.execCount = 8;
    db.isac = Object.assign(defaults().isac, db.isac || {});
    ['history', 'winners', 'gallery'].forEach(k => { if (!Array.isArray(db.isac[k])) db.isac[k] = []; });
    if (!Array.isArray(db.archives)) db.archives = [];
    if (!db.isacProjectAdded) {
      db.isacProjectAdded = true;
      if (!db.projects.some(p => /isac/i.test(p.title))) db.projects.push({ id: uid(), title: 'ISAC', status: 'Ongoing', description: 'The story of ISAC: its history, past winners and results, and the photo gallery.', image: '', link: '/isac' });
    }
    if (!Array.isArray(db.leaderboards)) db.leaderboards = lbBoards();
    while (db.leaderboards.length < 5) db.leaderboards.push(lbBoards()[db.leaderboards.length]);
    db.leaderboards.forEach((b, i) => { b.title = b.title || 'Leaderboard ' + (i + 1); b.lists = Object.assign(lbLists(), b.lists || {}); });
    delete db.sports.videos;
    (db.sports.scores || []).forEach(s => { if (/^Sample fixture\./.test(s.note || '')) s.note = ''; });
    (db.sports.posts || []).forEach(p => { if (/^Sample sports post\./.test(p.caption || '')) p.caption = ''; });
    db.banners = Object.assign(defaults().banners, db.banners || {});
    (db.hero || []).forEach(sl => {
      if (/^(welcome|latest)$/i.test(sl.eyebrow || '')) sl.eyebrow = '';
      if (['ACBU', 'Your latest highlight'].includes(sl.title)) sl.title = TAGLINE;
      if (/^(Sample banner text|Add as many banner slides)/.test(sl.text || '')) sl.text = '';
    });
    const a = db.about || (db.about = defaults().about);
    if (a.historyText === undefined) {
      const h = Array.isArray(a.history) ? a.history : [];
      const sample = !h.length || h.every(x => x.year === '0000');
      a.historyText = sample ? defaults().about.historyText : h.map(x => {
        const head = [x.year, x.title].filter(Boolean).join(' – ');
        return head && x.text ? head + ': ' + x.text : (head || x.text || '');
      }).filter(Boolean).join('\n\n');
    }
    delete a.history;
    if (a.photo1 === undefined) a.photo1 = a.introImage || '';
    if (a.photo2 === undefined) a.photo2 = '';
    if (a.photo3 === undefined) a.photo3 = '';
    if (a.photo4 === undefined) a.photo4 = '';
    delete a.introImage;
    if (a.vision === undefined) a.vision = DEFAULT_VISION;
    if (a.mission === undefined) a.mission = DEFAULT_MISSION;
  }
  async function init() {
    if (FB_ON) return initRemote();
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
    if (!db || !db.crypto) {
      db = Object.assign(defaults(), db && db.about ? db : {});
      if (HAS_CRYPTO) await setupCrypto(DEFAULT_ADMIN_PASSWORD);
    }
    if (db.site && /^welcome to our community$/i.test(db.site.tagline || '')) db.site.tagline = 'The Broadcasting Unit of Ananda College';
    if (!db.sports) db.sports = defaults().sports;
    migrate();
    save();
  }

  /* ---------- Sessions ---------- */
  function member() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY));
      const m = FB_ON ? (s && s.id ? { id: s.id } : null) : s && db.members.find(x => x.id === s.id && x.status === 'approved');
      return m ? { id: m.id, name: s.name } : null;
    } catch { return null; }
  }
  const isAdmin = () => !!adminPriv;

  async function loadAdminCache() {
    if (FB_ON && ['members', 'requests'].includes(state.adminTab)) { try { await loadAdminData(); } catch (err) { console.error(err); } }
    const open = async rec => { try { return await hybridOpen(adminPriv, rec); } catch { return null; } };
    adminCache.members = await Promise.all(db.members.map(async m => ({ m, p: await open(m.profile) })));
    adminCache.requests = await Promise.all(db.requests.map(async r => ({ r, p: await open(r.enc) })));
  }

  /* ---------- Routing ---------- */
  const app = $('#app');
  const state = { adminTab: 'hero', memberFocus: '', adminLb: 0, archQ: '', archType: 'All', archYear: '', archShown: 24 };
  let heroTimer = null;

  const routes = {
    about: { label: 'Home', render: viewAbout },
    news: { label: 'News', render: viewNews },
    projects: { label: 'Projects', render: viewProjects },
    sports: { label: 'ACBU Sports', render: viewSports },
    archives: { label: 'Archives', render: viewArchives },
    isac: { render: viewIsac },
    resources: { label: 'ACBU Online Resources', auth: true, render: viewResources },
    leaderboard: { label: 'CDP Leaderboard', auth: true, render: viewLeaderboard },
    compere: { label: 'Request Comperes', render: viewCompere },
    member: { render: viewMember },
    admin: { render: viewAdmin }
  };

  const ICON_FB = '<svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v8h4v-8h3l1-4h-4V8z"/></svg>';
  const ICON_IG = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/></svg>';

  /* ---------- Hidden tabs (switched on/off in the admin panel). About is the home page, so it stays. ---------- */
  const tabHidden = name => name !== 'about' && !!(db.hiddenTabs && db.hiddenTabs[name]);
  // Visitors (and the draft preview) do not get hidden tabs. A logged-in admin can still open them.
  const hiddenFor = name => tabHidden(name) && (PREVIEW || !isAdmin());
  // Buttons and links inside the page that lead to a hidden tab go away with it.
  function hideTabLinks() {
    document.querySelectorAll('#app a[href]').forEach(a => {
      const n = a.getAttribute('href').split('?')[0].replace(/^#/, '').replace(/\/$/, '').split('/').pop();
      if (routes[n] && hiddenFor(n) && a.origin === location.origin) a.style.display = 'none';
    });
  }

  function buildNav(active) {
    const m = member();
    const items = Object.entries(routes).filter(([k, r]) => r.label && (!r.auth || m) && !hiddenFor(k));
    $('#nav').classList.toggle('dense', items.length > 5);
    $('#nav').innerHTML = items.map(([k, r]) => `<a href="#${k}" class="${k === active ? 'active' : ''}">${esc(tx('nav_' + k) || r.label)}${tabHidden(k) ? ' (hidden)' : ''}</a>`).join('');
    const social = [['facebook', ICON_FB, 'Facebook'], ['instagram', ICON_IG, 'Instagram']]
      .filter(([k]) => db.site[k]).map(([k, svg, n]) => `<a class="social" href="${esc(safeUrl(db.site[k]))}" target="_blank" rel="noopener" aria-label="${n}">${svg}</a>`).join('');
    const acct = m
      ? `<a class="act-link ${active === 'member' ? 'active' : ''}" href="#member">${esc(m.name.split(' ')[0])}</a><a class="act-link" href="#member" data-action="logout">Log out</a>`
      : `<a class="act-link" href="#member" data-action="goLogin">Login</a><a class="btn sm" href="#member" data-action="goRegister">Register</a>`;
    $('#navActions').innerHTML = social + (isAdmin() ? `<a class="act-link ${active === 'admin' ? 'active' : ''}" href="#admin">Admin</a>` : '') + acct;
    $('#navWrap').classList.remove('open');
    $('#navToggle').setAttribute('aria-expanded', 'false');
    fitHeader();
  }
  function fitHeader() {
    const h = $('.site-header'), inner = $('.header-inner');
    h.classList.remove('collapsed');
    if (inner.scrollWidth > inner.clientWidth + 1) h.classList.add('collapsed');
    document.documentElement.style.setProperty('--hdr', h.offsetHeight + 'px');   // the About banner fills the rest of the screen
  }

  function updateBrand() {
    $('#brandName').textContent = db.site.name;
    $('#brandTag').textContent = db.site.tagline || '';
    $('#footName').textContent = db.site.name;
    $('#footContact').innerHTML = db.site.contactEmail ? `Contact: <a href="mailto:${esc(db.site.contactEmail)}">${esc(db.site.contactEmail)}</a>` : '';
    $('#footYear').textContent = new Date().getFullYear();
    $('#footInitiative').textContent = tx('footer_initiative');
    $('#footCredit').textContent = tx('footer_credit');
    document.title = db.site.name;
  }

  // Clean addresses: acbuonline.lk/about, /news, /sports ... (the page's <base> tag sets the folder)
  const BASE = new URL(document.baseURI).pathname.replace(/[^/]*$/, '');
  const currentRoute = () => {
    const seg = decodeURIComponent(location.pathname.slice(BASE.length)).replace(/\.html$/, '').split('/')[0];
    if (routes[seg]) return seg;
    const h = location.hash.slice(1);       // old-style links such as /#news still work
    return routes[h] ? h : 'about';
  };
  function go(name) { history.pushState(null, '', BASE + name + Q); render(); }
  function fixLinks() {
    document.querySelectorAll('a[href^="#"]:not([data-action])').forEach(a => { const n = a.getAttribute('href').slice(1); if (routes[n]) a.setAttribute('href', BASE + n + Q); });
  }

  /* ---------- Coming soon (switched on/off in the admin panel) ---------- */
  const soonOn = () => db.site.comingSoon !== false;          // on until an admin switches it off
  const soonFor = name => soonOn() && !isAdmin() && !PREVIEW && name !== 'admin';
  function viewSoon() {
    const links = [['facebook', 'Facebook'], ['instagram', 'Instagram']].filter(([k]) => db.site[k])
      .map(([k, n]) => `<a href="${esc(safeUrl(db.site[k]))}" target="_blank" rel="noopener">${n}</a>`);
    if (db.site.contactEmail) links.push(`<a href="mailto:${esc(db.site.contactEmail)}">Email us</a>`);
    return `<section class="soon"><img src="acbu-logo.png" alt="ACBU logo">
      <h1>Coming soon</h1><p>${esc(db.site.soonText || 'Our new website is on its way.')}</p>
      <p class="soon-tag">${esc(db.site.tagline || '')}</p><div class="soon-links">${links.join('')}</div></section>`;
  }

  async function rerender() {
    let name = routes[currentRoute()] ? currentRoute() : 'about';
    if (db.site && hiddenFor(name)) { name = 'about'; history.replaceState(null, '', BASE + name + Q); }
    clearInterval(heroTimer);
    applyTheme();
    if (name === 'admin' && isAdmin()) {
      if (state.adminTab === 'isac') await ensureIsac();
      if (state.adminTab === 'archives') { try { await loadArchives(true); } catch (err) { console.error(err); } }
      await loadAdminCache();
    }
    buildNav(name);
    updateBrand();
    const soon = soonFor(name);
    document.body.classList.toggle('is-soon', soon);
    document.body.classList.remove('booting');
    document.title = (!soon && routes[name].label ? (tx('nav_' + name) || routes[name].label) + ' | ' : '') + ((db.site && db.site.name) || 'ACBU');
    if (soon) { app.innerHTML = viewSoon(); return; }
    app.innerHTML = (HAS_CRYPTO ? '' : `<div class="wrap" style="padding-top:20px"><div class="note">Encryption is unavailable here. Open the site over https:// or http://localhost so sign-up and requests can work.</div></div>`) + routes[name].render();
    startHero();
    fixLinks();
    hideTabLinks();
    if (name === 'member' && state.memberFocus) { const el = document.getElementById(state.memberFocus); state.memberFocus = ''; if (el) setTimeout(() => window.scrollTo({ top: el.offsetTop - 100, behavior: 'smooth' }), 50); }
  }

  async function render() {
    const name = currentRoute();
    if (hiddenFor(name) && !soonFor(name)) { history.replaceState(null, '', BASE + 'about' + Q); await render(); return; }
    if (routes[name] && routes[name].auth && !member() && !PREVIEW && !soonFor(name)) { toast('Please log in to view this page'); state.memberFocus = 'loginCard'; go('member'); return; }
    await rerender();
    window.scrollTo(0, 0);
  }

  /* ---------- Phones: Masters in Charge and officials slide along by themselves ---------- */
  let stripTouched = 0;
  ['touchstart', 'touchmove', 'pointerdown', 'wheel'].forEach(type => app.addEventListener(type, e => {
    if (e.target.closest && e.target.closest('.masters-row, .off-row')) stripTouched = Date.now();
  }, { passive: true }));
  setInterval(() => {
    if (document.hidden || !window.matchMedia('(max-width: 820px)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (Date.now() - stripTouched < 5000) return;      // leave it alone while someone is swiping
    document.querySelectorAll('.masters-row, .off-row').forEach(row => {
      const box = row.getBoundingClientRect(), max = row.scrollWidth - row.clientWidth;
      if (max < 4 || row.children.length < 2 || box.bottom < 0 || box.top > window.innerHeight) return;
      const step = row.children[1].offsetLeft - row.children[0].offsetLeft;
      row.scrollTo({ left: row.scrollLeft >= max - 24 ? 0 : row.scrollLeft + step, behavior: 'smooth' });
    });
  }, 2500);

  function startHero() {
    const slides = document.querySelectorAll('.hero-slide');
    if (slides.length < 2) return;
    heroTimer = setInterval(() => {
      const i = [...slides].findIndex(s => s.classList.contains('active'));
      setHero((i + 1) % slides.length);
    }, 6500);
  }
  function setHero(n) {
    document.querySelectorAll('.hero-slide').forEach((s, i) => s.classList.toggle('active', i === n));
    document.querySelectorAll('.hero-dot').forEach((d, i) => d.classList.toggle('active', i === n));
  }

  const secHead = (eyebrow, title, lead, h = 'h2') => `<div class="sec-head"><div class="eyebrow">${esc(eyebrow)}</div><${h}>${esc(title)}</${h}>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</div>`;
  const BANNER_KEYS = { news: 'News', projects: 'Projects', sports: 'ACBU Sports', resources: 'ACBU Online Resources', leaderboard: 'CDP Leaderboard', compere: 'Request Comperes', member: 'Member Login', isac: 'ISAC', archives: 'Archives' };
  // Banner words are set in two lines like the ACBU banner artwork: a small first line and a big second line.
  // One-word titles get "ACBU" on the small line (ACBU / NEWS); longer titles split after the first word (REQUEST / COMPERES).
  const bannerWords = t => { const w = String(t || '').trim().split(/\s+/).filter(Boolean); return w.length > 1 ? [w[0], w.slice(1).join(' ')] : ['ACBU', w[0] || '']; };
  // Both lines use the same type size as the About title (see styles.css).
  const bannerTitleHtml = t => bannerWords(t).map(x => `<span>${esc(x.toUpperCase())}</span>`).join(' ');
  // Tabs show just a title, laid out like the Home headline. Admin > Tab headings switches the picture banners back on.
  const PICTURE_BANNERS = 'Picture banners';
  const titleOnly = bt => { const [a, b] = bannerWords(bt.title); return `<section class="title-head"><div class="wrap"><div class="hero-tag" aria-hidden="true">#ACBUONLINE</div><h1>${esc(a)} <span>${esc(b)}</span></h1>${bt.sub ? `<p>${esc(bt.sub)}</p>` : ''}</div></section>`; };
  const pageTop = (eyebrow, title, lead, key, bt0) => key
    ? ((bt) => db.site.tabStyle !== PICTURE_BANNERS ? titleOnly(bt) : `<section class="page-banner ${bt ? '' : 'plain'} ${db.bannerHide && db.bannerHide[key] === 'Hide text' ? 'no-text' : ''} ${safeImg(db.banners && db.banners[key]) ? 'has-img' : ''}" ${safeImg(db.banners && db.banners[key]) ? `style="background-image:url('${esc(cssUrl(db.banners[key]))}');background-position:${pos(db.bannerPos[key + '_x'])}% ${pos(db.bannerPos[key + '_y'])}%"` : ''}><div class="wrap">${bt && !(db.bannerHide && db.bannerHide[key] === 'Hide text') ? `<h1 class="banner-title">${bannerTitleHtml(bt.title)}</h1>` : ''}</div></section>${bt && bt.sub ? `<div class="wrap banner-lead"><p>${esc(bt.sub)}</p></div>` : ''}${bt ? '' : `<div class="wrap page-intro">${secHead(eyebrow, title, lead, 'h2')}</div>`}`)(bt0 || (TEXT_DEFAULTS[key + '_title'] !== undefined ? { title: tx(key + '_title'), sub: (key === 'member' && !lead) ? title : tx(key + '_sub') } : { title: BANNER_KEYS[key] || title, sub: lead || (BANNER_KEYS[key] && BANNER_KEYS[key] !== title ? title : '') }))
    : `<div class="wrap">${secHead(eyebrow, title, lead, 'h1')}</div>`;
  const photo = (src, name) => safeImg(src) ? `<img class="photo" src="${esc(src)}" alt="${esc(name)}" loading="lazy">` : `<div class="photo">${esc(initials(name))}</div>`;

  /* ---------- Home page: a small look at each part of the site, above "Who we are" ---------- */
  // The headline turns gold from the word "Ananda" to the end (ANANDA COLLEGE). Without that word, only the last word does.
  const homeHead = s => { const w = String(s || '').trim().split(/\s+/), i = w.map(x => /^ananda/i.test(x)).lastIndexOf(true), at = i < 0 ? w.length - 1 : i; return `${esc(w.slice(0, at).join(' '))} <span>${esc(w.slice(at).join(' '))}</span>`; };
  const homeItem = (tab, image, fallback, title, meta) => `<a class="hp-item" href="#${tab}">
    <span class="hp-img">${safeImg(image) ? `<img src="${esc(image)}" alt="" loading="lazy">` : esc(initials(fallback))}</span>
    <span class="hp-text"><strong>${esc(title)}</strong><small>${esc(meta)}</small></span></a>`;
  function homePreviews() {
    const newest = list => [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const joined = (...x) => x.filter(Boolean).join(' · ');
    const card = (tab, heading, items) => hiddenFor(tab) ? '' : `<article class="hp-card hp-${tab}">
      <header><h2>${esc(heading)}</h2><a href="#${tab}">See all</a></header>
      ${items.length ? `<div class="hp-list">${items.join('')}</div>` : '<p class="muted">Nothing here yet.</p>'}</article>`;
    const sport = [
      ...db.sports.scores.filter(x => x.status !== 'Full time').map(x => homeItem('sports', x.homeLogo, x.sport, `${x.home} vs ${x.away}`, joined(x.sport, x.status, fmtDate(x.date)))),
      ...newest(db.sports.posts).map(x => homeItem('sports', x.image, x.sport, x.title || x.caption, joined(x.sport, fmtDate(x.date))))
    ].slice(0, 3);
    const cards = card('news', 'Latest news', newest(db.news).slice(0, 3).map(x => homeItem('news', x.image, x.platform, x.caption, joined(x.platform, fmtDate(x.date)))))
      + card('sports', 'ACBU Sports', sport);
    return cards ? `<section class="hp"><div class="wrap hp-grid">${cards}</div></section>` : '';
  }

  /* ---------- Views ---------- */
  function viewAbout() {
    const a = db.about;
    const slides = db.hero.length ? db.hero : [{ eyebrow: '', title: db.site.tagline || TAGLINE, text: '', image: '' }];
    const hero = `<section class="hero">
      ${slides.length > 1 ? `<div class="hero-dots-wrap wrap"><div class="hero-dots">${slides.map((s, i) => `<button class="hero-dot ${i === 0 ? 'active' : ''}" data-action="heroGo" data-i="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}</div></div>` : ''}
      ${slides.map((s, i) => {
        // The second slide is the "Voice of Ananda" slide. A title typed in Admin still wins over these words.
        const voice = i === 1, title = voice && (!s.title || s.title === TAGLINE) ? 'The Voice of Ananda' : s.title;
        const head = voice && /^the voice of ananda$/i.test(title.trim()) ? 'The Voice<br>of <span>Ananda</span>' : homeHead(title);
        return `<div class="hero-slide ${i === 0 ? 'active' : ''} ${voice ? 'voice' : ''}">
        ${safeImg(s.image) ? `<div class="hero-pic" style="background-image:url('${esc(cssUrl(s.image))}');background-position:${pos(s.posx)}% ${pos(s.posy)}%"></div>` : ''}
        <div class="wrap hero-text">${s.eyebrow ? `<div class="eyebrow gold">${esc(s.eyebrow)}</div>` : ''}<div class="hero-tag" aria-hidden="true">#ACBUONLINE</div><h1>${head}</h1>${s.text ? `<p>${esc(s.text)}</p>` : ''}
        </div></div>`; }).join('')}
    </section>`;

    const intro = `<section class="sec"><div class="wrap split intro-split">
      <div class="collage">${[1, 2, 3, 4].map(n => `<div class="ph ph${n}" ${safeImg(a['photo' + n]) ? `style="background-image:url('${esc(cssUrl(a['photo' + n]))}')"` : ''}>${safeImg(a['photo' + n]) ? '' : 'Photo ' + n}</div>`).join('')}</div>
      <div><div class="eyebrow">${esc(tx('about_introEyebrow'))}</div><h2>${esc(a.introTitle)}</h2><div class="prose">${esc(a.intro)}</div>${a.quote ? `<blockquote>${esc(a.quote)}</blockquote>` : ''}</div>
    </div></section>`;

    const vm = (a.vision || a.mission) ? `<section class="sec vm-sec"><div class="wrap"><div class="vm-grid">${[[tx('about_visionLabel'), a.vision], [tx('about_missionLabel'), a.mission]].filter(x => x[1]).map(x => `<div class="vm-card"><div class="vm-label">${esc(x[0])}</div><p>${esc(x[1])}</p></div>`).join('')}</div></div></section>` : '';

    const history = `<section class="sec"><div class="wrap">${secHead(tx('about_histEyebrow'), tx('about_histTitle'))}
      ${a.historyText ? `<div class="prose history-text">${esc(a.historyText)}</div>` : '<div class="empty">History coming soon.</div>'}</div></section>`;

    const masters = `<section class="sec" style="background:#fff"><div class="wrap">${secHead(tx('about_mastersEyebrow'), tx('about_mastersTitle'))}
      ${a.masters.length ? `<div class="grid people-row masters-row">${a.masters.map(m => `<div class="person">${photo(m.photo, m.name)}<h3>${esc(m.name)}</h3><div class="role">${esc(m.role)}</div><p>${esc(m.bio)}</p></div>`).join('')}</div>` : '<div class="empty">No masters listed yet.</div>'}</div></section>`;

    const nExec = Math.max(0, Math.min(a.officials.length, Number(a.execCount) || 0));
    const offCard = m => `<div class="person">${photo(m.photo, m.name)}<h3>${esc(m.name)}</h3><div class="role">${esc(m.role)}</div></div>`;
    const offGroup = (title, list, cls) => list.length ? `<h3 class="lb-medium off-sub">${esc(title)}</h3><div class="people-row off-row ${cls}">${list.map(offCard).join('')}</div>` : '';
    const officials = `<section class="sec"><div class="wrap">${secHead(tx('about_offEyebrow'), tx('about_offTitle'))}
      ${a.officials.length ? offGroup(tx('about_execTitle'), a.officials.slice(0, nExec), 'off-exec') + offGroup(tx('about_nonExecTitle'), a.officials.slice(nExec), 'off-non') : '<div class="empty">No officials listed yet.</div>'}</div></section>`;

    return hero + homePreviews() + intro + vm + history + masters + officials;
  }

  function viewNews() {
    const posts = [...db.news].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!posts.length) return pageTop('News', 'Latest from our socials', '', 'news') + `<div class="wrap page" style="padding-top:0"><div class="empty">No posts yet.</div></div>`;
    const [first, ...rest] = posts;
    const link = p => p.link ? `<a class="post-link" href="${esc(safeUrl(p.link))}" target="_blank" rel="noopener">View original post &rarr;</a>` : '';
    return pageTop('News', 'Latest from our socials', 'Our newest posts from social media, in one place.', 'news') + `<div class="wrap page" style="padding-top:0">
      <div class="feature news-feature">${safeImg(first.image) ? `<img class="f-img" src="${esc(first.image)}" alt="">` : '<div class="f-img"></div>'}
        <div class="f-body"><span class="tag">Latest · ${esc(first.platform)}</span><p>${esc(first.caption)}</p><span class="muted">${esc(fmtDate(first.date))}</span>${link(first)}</div></div>
      ${rest.length ? `<div class="grid">${rest.map(p => `<article class="card post">
        ${safeImg(p.image) ? `<img class="post-img sq" loading="lazy" src="${esc(p.image)}" alt="">` : `<div class="post-ph sq">${esc(initials(p.platform))}</div>`}
        <div class="post-body"><div class="post-meta"><span>${esc(p.platform)}</span><span>${esc(fmtDate(p.date))}</span></div><p>${esc(p.caption)}</p>${link(p)}</div></article>`).join('')}</div>` : ''}
    </div>`;
  }

  function viewCompere() {
    const m = member();
    return pageTop('Request Comperes', 'Request a compere', 'Tell us about your event and the language you need. We will get back to you.', 'compere') + `
    <div class="wrap page" style="padding-top:0"><div class="card" style="padding:34px">
      <form data-form="compere">
        <div class="row">
          <label class="fld"><span>Your name *</span><input name="name" required value="${esc(m ? m.name : '')}"></label>
          <label class="fld"><span>Email *</span><input name="email" type="email" required></label>
          <label class="fld"><span>Phone / WhatsApp *</span><input name="phone" type="tel" required></label>
        </div>
        <div class="row">
          <label class="fld wide"><span>Event name *</span><input name="event" required></label>
        </div>
        <div class="row"><div class="fld wide"><span>Language of compering *</span>
          <div class="seg">
            <label><input type="radio" name="language" value="Sinhala" required><span>සිංහල · Sinhala</span></label>
            <label><input type="radio" name="language" value="English" required><span>English</span></label>
            <label><input type="radio" name="language" value="Sinhala & English" required><span>Both · සිංහල &amp; English</span></label>
          </div></div></div>
        <div class="row">
          <label class="fld"><span>Date *</span><input name="date" type="date" required min="${today()}"></label>
          <label class="fld"><span>Time *</span><input name="time" type="time" required></label>
          <label class="fld"><span>Venue *</span><input name="venue" required></label>
        </div>
        <div class="row"><label class="fld wide"><span>Additional notes *</span><textarea name="notes" rows="4" required placeholder="Programme outline, dress code, number of comperes needed…"></textarea></label></div>
        <button class="btn maroon" type="submit">Submit request</button>
        <div class="form-msg" id="compereMsg"></div>
        <p class="secure-note">🔒 Your details are encrypted in your browser before they are stored. Only the ACBU admin can read them.</p>
      </form></div></div>`;
  }

  function viewProjects() {
    const cards = db.projects.map(p => `
      <article class="card post">
        ${safeImg(p.image) ? `<img class="post-img" loading="lazy" src="${esc(p.image)}" alt="">` : `<div class="post-ph">${esc(initials(p.title))}</div>`}
        <div class="post-body"><div class="post-meta"><span class="badge ${esc(String(p.status).toLowerCase())}">${esc(p.status)}</span></div>
          <h3>${esc(p.title)}</h3><p>${esc(p.description)}</p>
          ${p.link ? (INTERNAL_LINK.test(p.link.trim()) ? `<a class="post-link" href="${BASE}${esc(p.link.trim().replace(/^\/+|\/+$/g, '').toLowerCase())}${Q}">View ${esc(p.title)} &rarr;</a>` : `<a class="post-link" href="${esc(safeUrl(p.link))}" target="_blank" rel="noopener">Learn more &rarr;</a>`) : ''}</div>
      </article>`).join('');
    return pageTop('Projects', 'What we are working on', 'Our ongoing, upcoming and completed projects.', 'projects') + `<div class="wrap page" style="padding-top:0">${cards ? `<div class="grid">${cards}</div>` : '<div class="empty">No projects yet.</div>'}</div>`;
  }

  /* ---------- Lightbox and admin preview ---------- */
  function openLightbox(inner) {
    closeLightbox();
    const d = document.createElement('div');
    d.id = 'lightbox'; d.className = 'lightbox';
    d.innerHTML = `<button class="lx-close" data-action="lxClose" aria-label="Close">&times;</button><div class="lx-body">${inner}</div>`;
    document.body.appendChild(d);
  }
  function closeLightbox() { const d = document.getElementById('lightbox'); if (d) d.remove(); }
  async function openPreview() {
    await flushDraft();
    const old = document.getElementById('previewModal'); if (old) old.remove();
    const start = { news: 'news', projects: 'projects', sports: 'sports', isac: 'isac', archives: 'archives', leaderboard: 'leaderboard', resources: 'resources' }[state.adminTab] || 'about';
    const m = document.createElement('div');
    m.id = 'previewModal'; m.className = 'pv';
    m.innerHTML = `<div class="pv-bar"><strong>Preview</strong><span class="pv-note">This is your saved draft. Visitors cannot see it until you publish.</span>
      <span class="pv-tools"><button class="btn small ghost" data-action="pvSize" data-w="full">Computer</button><button class="btn small ghost" data-action="pvSize" data-w="phone">Phone</button>
      <button class="btn small maroon" data-action="publish">Publish changes</button><button class="btn small dark" data-action="pvClose">Close</button></span></div>
      <div class="pv-stage"><iframe title="Site preview" src="${BASE}${start}?preview=1"></iframe></div>`;
    document.body.appendChild(m);
    document.body.classList.add('pv-open');
  }

  /* ---------- ISAC page (opened from the ISAC card in Projects) ---------- */
  function viewIsac() {
    const I = db.isac;
    if (FB_ON && !state.isacReady && !state.isacBusy) { state.isacBusy = true; ensureIsac().finally(() => { state.isacBusy = false; rerender(); }); }
    const paras = String(I.about || '').split(/\n\s*\n/).filter(x => x.trim());
    const siteBtn = I.siteUrl ? `<p><a class="btn maroon" href="${esc(safeUrl(I.siteUrl))}" target="_blank" rel="noopener">Visit the ${esc(I.title)} website &rarr;</a></p>` : '';
    const about = paras.length ? `<section class="isac-sec"><h2 class="isac-h">About ${esc(I.title)}</h2>${paras.map(p => `<p class="isac-p">${esc(p.trim())}</p>`).join('')}${siteBtn}</section>` : '';
    const hist = [...I.history].sort((a, b) => (parseInt(a.year) || 0) - (parseInt(b.year) || 0));
    const history = hist.length ? `<section class="isac-sec"><h2 class="isac-h">History</h2><ol class="timeline">${hist.map(h => `<li><span class="tl-year">${esc(h.year)}</span><div><h3>${esc(h.title)}</h3><p>${esc(h.text)}</p></div></li>`).join('')}</ol></section>` : '';
    const years = [...new Set(I.winners.map(w => String(w.year || '')))].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    const winners = years.length ? `<section class="isac-sec"><h2 class="isac-h">Past winners and results</h2>${years.map(y => `<div class="win-year"><h3>${esc(y || 'Other')}</h3><div class="table-wrap"><table>
      <thead><tr><th>Category</th><th>Winner</th><th>School</th><th>Result</th></tr></thead>
      <tbody>${I.winners.filter(w => String(w.year || '') === y).map(w => `<tr><td>${esc(w.category)}</td><td><div class="win-who">${safeImg(w.photo) ? `<img class="win-photo" loading="lazy" src="${esc(w.photo)}" alt="">` : ''}<strong>${esc(w.winner)}</strong></div></td><td>${esc(w.school)}</td><td>${w.result ? `<span class="badge completed">${esc(w.result)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}</section>` : '';
    const gal = I.gallery.map((g, i) => safeImg(g.image) ? `<button class="g-item" data-action="isacPhoto" data-i="${i}"><img loading="lazy" src="${esc(g.image)}" alt="${esc(g.caption)}">${g.caption ? `<span class="g-cap">${esc(g.caption)}</span>` : ''}</button>` : '').join('');
    const gallery = gal ? `<section class="isac-sec"><h2 class="isac-h">Gallery</h2><div class="g-grid">${gal}</div></section>` : '';
    const body = about + history + winners + gallery;
    return pageTop('ISAC', I.title, I.tagline, 'isac', { title: I.title || 'ISAC', sub: I.tagline }) + `<div class="wrap page isac" style="padding-top:0">
      <p class="back"><a href="${BASE}projects${Q}">&larr; Back to Projects</a></p>${body || '<div class="empty">ISAC details are coming soon.</div>'}${body ? '' : siteBtn}</div>`;
  }

  /* ---------- Archives ---------- */
  const ytId = u => { const m = String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/); return m ? m[1] : ''; };
  const driveId = u => { const m = String(u || '').match(/drive\.google\.com\/file\/d\/([\w-]+)/); return m ? m[1] : ''; };
  const archThumb = it => safeImg(it.image) ? it.image : (ytId(it.url) ? `https://i.ytimg.com/vi/${ytId(it.url)}/hqdefault.jpg` : '');
  function archFiltered() {
    const q = state.archQ.trim().toLowerCase();
    return db.archives.filter(x => (state.archType === 'All' || x.type === state.archType) && (!state.archYear || String(x.year) === state.archYear) && (!q || [x.title, x.description, x.year].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || (b.created || 0) - (a.created || 0));
  }
  function ensureArchImages(shown) {
    const need = shown.filter(x => IMG_REF.test(x.image || ''));
    if (!FB_ON || !need.length || state.archImgBusy) return;
    state.archImgBusy = true;
    resolveRefs(need).finally(() => { state.archImgBusy = false; const l = $('#archList'); if (l) l.innerHTML = archCards(); });
  }
  function archCards() {
    const list = archFiltered(), shown = list.slice(0, state.archShown);
    if (!list.length) return '<div class="empty">Nothing here yet.</div>';
    ensureArchImages(shown);
    const cards = shown.map(it => { const th = archThumb(it); return `<article class="arch-card">
      <button class="arch-thumb" data-action="archOpen" data-id="${esc(it.id)}" aria-label="Open ${esc(it.title)}">${th ? `<img loading="lazy" src="${esc(th)}" alt="">` : `<span class="arch-ph">${esc((it.type || 'Item')[0])}</span>`}${it.type === 'Video' ? '<span class="arch-play">&#9654;</span>' : ''}</button>
      <div class="arch-body"><div class="arch-meta"><span class="badge">${esc(it.type)}</span><span>${esc(it.year)}</span></div><h3>${esc(it.title)}</h3>${it.description ? `<p>${esc(it.description)}</p>` : ''}</div></article>`; }).join('');
    return `<div class="arch-grid">${cards}</div>${list.length > shown.length ? '<p class="arch-more"><button class="btn maroon" data-action="archMore">Show more</button></p>' : ''}`;
  }
  function archOpen(id) {
    const it = db.archives.find(x => x.id === id); if (!it) return;
    const y = ytId(it.url), dr = driveId(it.url);
    if (it.type === 'Video' && (y || dr)) {
      const src = y ? `https://www.youtube-nocookie.com/embed/${y}?autoplay=1&rel=0` : `https://drive.google.com/file/d/${dr}/preview`;
      return openLightbox(`<div class="lx-video"><iframe src="${src}" title="${esc(it.title)}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></div><p>${esc(it.title)}</p>`);
    }
    if (it.type === 'Photo' && safeImg(it.image)) return openLightbox(`<img src="${esc(it.image)}" alt="">${it.title ? `<p>${esc(it.title)}</p>` : ''}`);
    if (it.url) { window.open(safeUrl(it.url), '_blank', 'noopener'); return; }
    openLightbox(`<div class="lx-note"><h3>${esc(it.title)}</h3><p>${esc(it.description || '')}</p></div>`);
  }
  function viewArchives() {
    const top = pageTop('Archives', 'Archives', 'Videos, photos and memories from our past years.', 'archives');
    if (FB_ON && !archLoaded) {
      if (!state.archLoading) { state.archLoading = true; loadArchives(false).catch(err => console.error(err)).finally(() => { state.archLoading = false; rerender(); }); }
      return top + '<div class="wrap page" style="padding-top:0"><div class="empty">Loading the archive…</div></div>';
    }
    const types = ['All', ...ARCH_TYPES.filter(t => db.archives.some(x => x.type === t))];
    const years = [...new Set(db.archives.map(x => String(x.year || '')).filter(Boolean))].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    return top + `<div class="wrap page" style="padding-top:0">
      ${db.archives.length ? `<div class="arch-tools"><div class="pills">${types.map(t => `<button class="pill ${state.archType === t ? 'active' : ''}" data-action="archType" data-t="${t}">${t === 'All' ? 'All' : t + 's'}</button>`).join('')}</div>
        <div class="arch-find"><input id="archSearch" type="search" placeholder="Search the archive…" value="${esc(state.archQ)}"><select id="archYear"><option value="">All years</option>${years.map(y => `<option ${y === state.archYear ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select></div></div>` : ''}
      <div id="archList">${db.archives.length ? archCards() : '<div class="empty">The archive is empty for now. Old videos and memories will be added here.</div>'}</div></div>`;
  }

  function viewMember() {
    const m = member();
    if (m) {
      return pageTop('Member portal', 'Welcome back', '', 'member') + `<div class="wrap page" style="padding-top:0"><div class="card welcome auth-box">
        <div class="mark">${esc(initials(m.name))}</div><h2>Hello, ${esc(m.name)}</h2>
        <p class="muted">You are logged in as an approved ACBU member.</p>
        <div class="actions"><a class="btn maroon" href="#resources">ACBU Online Resources</a><a class="btn dark" href="#leaderboard">CDP Leaderboard</a><a class="btn ghost" href="#member" data-action="logout">Log out</a></div></div></div>`;
    }
    return pageTop('Member portal', 'Log in or join ACBU', 'New accounts are reviewed and approved by an admin before they can log in.', 'member') + `
    <div class="wrap page" style="padding-top:0"><div class="grid two" style="align-items:start">
      <div class="card" id="loginCard"><h2>Member login</h2>
        <form data-form="login">
          <div class="row"><label class="fld wide"><span>Email</span><input name="email" type="email" required autocomplete="email"></label></div>
          <div class="row"><label class="fld wide"><span>Password</span><input name="password" type="password" required autocomplete="current-password"></label></div>
          <button class="btn maroon" type="submit">Log in</button><div class="form-msg" id="loginMsg"></div></form></div>
      <div class="card" id="signupCard"><h2>Join ACBU</h2>
        <form data-form="signup">
          <div class="row"><label class="fld wide"><span>Full name</span><input name="name" required autocomplete="name"></label></div>
          <div class="row"><label class="fld wide"><span>Email</span><input name="email" type="email" required autocomplete="email"></label></div>
          <div class="row"><label class="fld wide"><span>Password (min 8 characters)</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label></div>
          <button class="btn maroon" type="submit">Request membership</button><div class="form-msg" id="signupMsg"></div></form></div>
    </div><p class="secure-note" style="text-align:center">🔒 Passwords are salted and hashed (PBKDF2) and your details are encrypted before they are stored.</p></div>`;
  }

  /* ---------- Sports ---------- */
  const STATUS_LABEL = { 'Full time': 'Result', Live: 'Live', Upcoming: 'Upcoming' };
  const crest = (src, name) => safeImg(src) ? `<img class="team-logo" src="${esc(src)}" alt="" loading="lazy">` : `<span class="team-logo ph">${esc(initials(name))}</span>`;

  function scoreCard(m) {
    const st = String(m.status || 'Upcoming');
    const done = st === 'Full time', showScore = st !== 'Upcoming';
    const row = (side, name, lg, score) => `<div class="tm-row ${done && m.winner === side ? 'win' : ''}">${crest(lg, name)}<span class="tm-name">${esc(name)}</span>${showScore ? `<span class="tm-score">${esc(score || '–')}</span>` : ''}</div>`;
    const foot = [fmtDate(m.date), m.time, m.venue].filter(Boolean).map(esc).join(' · ');
    return `<article class="sc ${st === 'Live' ? 'is-live' : ''}">
      <div class="sc-top"><span class="sc-st ${esc(st.toLowerCase().replace(/\s+/g, ''))}">${st === 'Live' ? '<i class="live-dot"></i>' : ''}${esc(STATUS_LABEL[st] || st)}</span><span>${esc(m.sport)}</span></div>
      ${row('Home', m.home, m.homeLogo, m.homeScore)}${row('Away', m.away, m.awayLogo, m.awayScore)}
      ${m.result ? `<div class="sc-result">${esc(m.result)}</div>` : ''}
      ${foot ? `<div class="sc-foot">${foot}</div>` : ''}
      ${m.note ? `<p class="sc-note">${esc(m.note)}</p>` : ''}
      ${m.recap ? `<details class="sc-recap"><summary>Match recap</summary><div>${esc(m.recap)}</div></details>` : ''}
    </article>`;
  }

  function viewSports() {
    const sp = db.sports;
    const order = { Live: 0, Upcoming: 1, 'Full time': 2 };
    const scores = [...sp.scores].sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || (a.status === 'Upcoming' ? String(a.date).localeCompare(String(b.date)) : String(b.date).localeCompare(String(a.date))));
    const posts = [...sp.posts].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const feat = posts.slice(0, 2), rest = posts.slice(2);
    const head = p => p.title || p.caption, sub = p => p.title ? p.caption : '';
    const wrapLink = (p, inner) => p.link ? `<a class="nf-link" href="${esc(safeUrl(p.link))}" target="_blank" rel="noopener">${inner}</a>` : inner;
    const picture = p => safeImg(p.image) ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : esc(initials(p.sport));
    const featHtml = p => `<article class="nf">${wrapLink(p, `<div class="nf-img">${picture(p)}<span class="nf-tag">${esc(p.sport)}</span></div><h3 class="nf-title">${esc(head(p))}</h3>`)}${sub(p) ? `<p class="nf-sub">${esc(sub(p))}</p>` : ''}<div class="nf-meta">${esc(fmtDate(p.date))}</div></article>`;
    const listHtml = p => `<article class="nl">${wrapLink(p, `<div class="nl-img">${picture(p)}</div>`)}<div>${wrapLink(p, `<h4 class="nl-title">${esc(head(p))}</h4>`)}<div class="nf-meta">${esc(p.sport)} · ${esc(fmtDate(p.date))}</div></div></article>`;
    return pageTop('Sports', 'ACBU Sports', '', 'sports', { title: tx('sports_title'), sub: tx('sports_sub') }) + `<div class="wrap page" style="padding-top:0">
      <section class="latest no-label">
        ${scores.length ? `<div class="score-strip">${scores.map(scoreCard).join('')}</div>` : ''}
        ${feat.length ? `<div class="feat-grid">${feat.map(featHtml).join('')}</div>` : ''}
        ${rest.length ? `<div class="news-list">${rest.map(listHtml).join('')}</div>` : ''}
        ${(!scores.length && !posts.length) ? '<div class="empty">Nothing here yet. Check back soon.</div>' : ''}
      </section></div>`;
  }

  function viewResources() {
    const cats = {};
    db.resources.forEach(r => { (cats[r.category || 'General'] ||= []).push(r); });
    const html = Object.entries(cats).map(([c, list]) => `<div class="res-group"><div class="eyebrow">${esc(c)}</div>
      <div class="grid">${list.map(r => `<div class="card res"><h3>${esc(r.title)}</h3><p>${esc(r.description)}</p>${r.link ? `<a class="btn small maroon" href="${esc(safeUrl(r.link))}" target="_blank" rel="noopener">Open</a>` : ''}</div>`).join('')}</div></div>`).join('');
    return pageTop('Members only', 'ACBU Online Resources', 'Learning material and tools for members.', 'resources') + `<div class="wrap page" style="padding-top:0">${html || '<div class="empty">No resources yet.</div>'}</div>`;
  }

  function viewLeaderboard() {
    const table = list => {
      const rows = [...(list || [])].sort((a, b) => (b.points - a.points) || (b.events - a.events));
      return rows.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Rank</th><th>Name</th><th>Events</th><th>Points</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr class="${i === 0 ? 'top1' : ''}"><td><span class="rank-chip ${i < 3 ? 'r' + (i + 1) : ''}">${i + 1}</span></td><td>${esc(r.name)}</td><td>${esc(r.events)}</td><td class="pts">${esc(r.points)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty small">No entries yet.</div>';
    };
    const parts = db.leaderboards.map(b => `<section class="lb-part"><div class="lb-title">${esc(b.title)}</div>
      ${LB_MEDIA.map(([m, ml]) => `<h3 class="lb-medium">${ml}</h3><div class="lb-grid">${LB_DIVS.map(([d, dl]) => `<div class="lb-card"><h4>${dl}</h4>${table(b.lists[m + '_' + d])}</div>`).join('')}</div>`).join('')}</section>`).join('');
    return pageTop('Members only', 'CDP Leaderboard', 'See how members rank.', 'leaderboard') + `<div class="wrap page" style="padding-top:0">${parts}</div>`;
  }

  /* ---------- Admin ---------- */
  const PLATFORMS = ['Instagram', 'Facebook', 'X', 'TikTok', 'YouTube', 'LinkedIn', 'Other'];
  const sections = {
    hero: [{ path: 'hero', title: 'Home banner slides', noun: 'Slide', blank: () => ({ eyebrow: '', title: '', text: '', image: '' }), label: 'title',
      fields: [{ k: 'eyebrow', l: 'Small heading above title' }, { k: 'title', l: 'Title' }, { k: 'text', l: 'Text', t: 'textarea' }, { k: 'image', l: 'Background photo (wide 16:9, 1920 × 1080 px)', t: 'image' }] }],
    about: [
      { path: 'about.masters', title: 'Masters in charge', noun: 'Master', blank: () => ({ name: '', role: 'Master in Charge', bio: '', photo: '' }), label: 'name',
        fields: [{ k: 'name', l: 'Name' }, { k: 'role', l: 'Role' }, { k: 'bio', l: 'Short bio', t: 'textarea' }, { k: 'photo', l: 'Photo (portrait 4:5, 800 × 1000 px)', t: 'image' }] },
      { path: 'about.officials', title: 'Board of officials', noun: 'Official', blank: () => ({ name: '', role: '', photo: '' }), label: 'name',
        fields: [{ k: 'name', l: 'Name' }, { k: 'role', l: 'Position' }, { k: 'photo', l: 'Photo (portrait 4:5, 800 × 1000 px)', t: 'image' }] }
    ],
    news: [{ path: 'news', title: 'Social media posts', noun: 'Post', front: true, blank: () => ({ id: uid(), caption: '', image: '', link: '', platform: 'Instagram', date: today() }), label: 'caption',
      fields: [{ k: 'platform', l: 'Platform', t: 'select', o: PLATFORMS }, { k: 'date', l: 'Date', t: 'date' }, { k: 'caption', l: 'Short caption', t: 'textarea', max: 220 }, { k: 'image', l: 'Post image (portrait 4:5, 1080 × 1350 px)', t: 'image' }, { k: 'link', l: 'Link to original post (optional)', t: 'url' }] }],
    sports: [
      { path: 'sports.scores', title: 'Games: live scores, logos and post-game recaps', noun: 'Game', front: true, blank: () => ({ id: uid(), sport: '', status: 'Upcoming', home: 'Ananda College', away: '', homeLogo: '', awayLogo: '', homeScore: '', awayScore: '', winner: 'None', result: '', date: today(), time: '', venue: '', note: '', recap: '' }), label: 'away',
        fields: [{ k: 'sport', l: 'Sport (e.g. Cricket, Rugby)' }, { k: 'status', l: 'Status', t: 'select', o: ['Upcoming', 'Live', 'Full time'] },
          { k: 'home', l: 'Home team / school' }, { k: 'away', l: 'Away team / school' },
          { k: 'homeLogo', l: 'Home school logo (square, transparent PNG, 240 × 240 px)', t: 'image' }, { k: 'awayLogo', l: 'Away school logo (square, transparent PNG, 240 × 240 px)', t: 'image' },
          { k: 'homeScore', l: 'Home score (e.g. 314/1 (47.2))' }, { k: 'awayScore', l: 'Away score' },
          { k: 'winner', l: 'Winner (bolds that team)', t: 'select', o: ['None', 'Home', 'Away'] },
          { k: 'result', l: 'Result line (e.g. ANANDA WON BY 9 WICKETS)' },
          { k: 'date', l: 'Date', t: 'date' }, { k: 'time', l: 'Time (e.g. 3:30 PM)' }, { k: 'venue', l: 'Venue' },
          { k: 'note', l: 'Live update (short)', t: 'textarea', max: 240 },
          { k: 'recap', l: 'Post-game recap / summary', t: 'textarea', rows: 6, max: 2000 }] },
      { path: 'sports.posts', title: 'Sports posts (shown on the ACBU Sports page)', noun: 'Post', front: true, blank: () => ({ id: uid(), sport: '', title: '', caption: '', image: '', link: '', date: today() }), label: 'title',
        fields: [{ k: 'sport', l: 'Sport' }, { k: 'date', l: 'Date', t: 'date' }, { k: 'title', l: 'Headline', t: 'text' }, { k: 'caption', l: 'Short caption', t: 'textarea', max: 260 }, { k: 'image', l: 'Image (16:10, 1280 × 800 px)', t: 'image' }, { k: 'link', l: 'Link (optional)', t: 'url' }] }
    ],
    projects: [{ path: 'projects', title: 'Projects', noun: 'Project', blank: () => ({ id: uid(), title: '', status: 'Ongoing', description: '', image: '', link: '' }), label: 'title',
      fields: [{ k: 'title', l: 'Title' }, { k: 'status', l: 'Status', t: 'select', o: ['Upcoming', 'Ongoing', 'Completed'] }, { k: 'description', l: 'Description', t: 'textarea' }, { k: 'image', l: 'Image (4:3, 1200 × 900 px)', t: 'image' }, { k: 'link', l: 'Link (optional)', t: 'url' }] }],
    resources: [{ path: 'resources', title: 'ACBU online resources', noun: 'Resource', blank: () => ({ id: uid(), title: '', category: 'General', description: '', link: '' }), label: 'title',
      fields: [{ k: 'title', l: 'Title' }, { k: 'category', l: 'Category' }, { k: 'description', l: 'Description', t: 'textarea' }, { k: 'link', l: 'Link', t: 'url' }] }]
  };
  sections.isac = [
    { path: 'isac.history', title: 'History timeline', noun: 'Milestone', blank: () => ({ id: uid(), year: '', title: '', text: '' }), label: 'title',
      fields: [{ k: 'year', l: 'Year' }, { k: 'title', l: 'Title' }, { k: 'text', l: 'What happened', t: 'textarea' }] },
    { path: 'isac.winners', title: 'Past winners and results', noun: 'Result', front: true, blank: () => ({ id: uid(), year: String(new Date().getFullYear()), category: '', winner: '', school: '', result: 'Champion', photo: '' }), label: 'winner',
      fields: [{ k: 'year', l: 'Year' }, { k: 'category', l: 'Category / event' }, { k: 'winner', l: 'Winner' }, { k: 'school', l: 'School' }, { k: 'result', l: 'Result (Champion, Runner-up…)' }, { k: 'photo', l: 'Photo (portrait 4:5, 800 × 1000 px)', t: 'image' }] },
    { path: 'isac.gallery', title: 'Gallery', noun: 'Photo', front: true, blank: () => ({ id: uid(), image: '', caption: '' }), label: 'caption',
      fields: [{ k: 'image', l: 'Photo (any shape, 1600 px wide is plenty)', t: 'image' }, { k: 'caption', l: 'Caption (optional)' }] }
  ];
  sections.archives = [{ path: 'archives', title: 'Archive items', noun: 'Item', front: true, blank: () => ({ id: uid(), title: '', type: 'Video', year: String(new Date().getFullYear()), description: '', url: '', image: '', created: Date.now() }), label: 'title',
    fields: [{ k: 'title', l: 'Title' }, { k: 'type', l: 'Type', t: 'select', o: ARCH_TYPES }, { k: 'year', l: 'Year' }, { k: 'url', l: 'Link (YouTube, Google Drive, Facebook, document…)', t: 'url' }, { k: 'image', l: 'Thumbnail or photo (4:3, 900 × 675 px)', t: 'image' }, { k: 'description', l: 'Description', t: 'textarea' }] }];
  const lbSections = bi => LB_MEDIA.flatMap(([m, ml]) => LB_DIVS.map(([d, dl]) => ({ path: `leaderboards.${bi}.lists.${m}_${d}`, title: `${ml} · ${dl}`, noun: 'Entry', blank: () => ({ id: uid(), name: '', points: 0, events: 0 }), label: 'name',
    fields: [{ k: 'name', l: 'Name' }, { k: 'points', l: 'Points', t: 'number' }, { k: 'events', l: 'Events', t: 'number' }] })));
  sections.lb = [0, 1, 2, 3, 4].flatMap(lbSections);   // lets the Add button find these lists
  const ADMIN_TABS = [['hero', 'Home banner'], ['banners', 'Tab banners'], ['texts', 'Page texts'], ['about', 'About'], ['news', 'News'], ['projects', 'Projects'], ['isac', 'ISAC'], ['sports', 'ACBU Sports'], ['archives', 'Archives'], ['resources', 'Resources'], ['leaderboard', 'Leaderboards'], ['theme', 'Colours'], ['requests', 'Compere Requests'], ['members', 'Members'], ['settings', 'Settings']];

  // Which part of a cropped banner picture stays in view: 0 to 100 across and down (50 is the middle).
  const pos = v => { const n = Number(v); return v === undefined || v === '' || !Number.isFinite(n) ? 50 : Math.max(0, Math.min(100, n)); };
  function posPicker(image, shape, xAttr, yAttr, x, y) {
    if (!safeImg(image)) return '';
    const slider = (axis, label, attr, v) => `<label class="fld"><span>${label}</span><input type="range" min="0" max="100" data-axis="${axis}" ${attr} value="${pos(v)}"></label>`;
    return `<div class="pos-box wide"><span class="muted">Part of the picture shown (a slider only moves the picture if that side is being cut off)</span>
      <div class="pos-prev${shape === '9 / 10' ? ' tall' : ''}" style="aspect-ratio:${shape};background-image:url('${esc(cssUrl(image))}');background-position:${pos(x)}% ${pos(y)}%"></div>
      <div class="row">${slider('x', 'Left ↔ right', xAttr, x)}${slider('y', 'Top ↕ bottom', yAttr, y)}</div></div>`;
  }

  function fieldHtml(path, i, f, val) {
    const a = `data-path="${path}" ${i !== undefined ? `data-i="${i}" data-k="${f.k}"` : ''}`;
    const wide = (f.t === 'textarea' || f.t === 'image' || f.t === 'url') ? 'wide' : '';
    if (f.t === 'textarea') return `<label class="fld ${wide}"><span>${f.l}</span><textarea ${a} rows="${f.rows || 3}" ${f.max ? `maxlength="${f.max}"` : ''}>${esc(val)}</textarea></label>`;
    if (f.t === 'select') return `<label class="fld"><span>${f.l}</span><select ${a}>${f.o.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    if (f.t === 'image') {
      const isData = /^data:/.test(val || '');
      return `<div class="fld wide"><span>${f.l}</span><div class="imgfld">${safeImg(val) ? `<img src="${esc(val)}" alt="">` : ''}
        <input type="url" placeholder="Paste image URL, or upload →" ${a} value="${isData ? '' : esc(val)}">
        <input type="file" accept="image/*" data-upload ${a}>
        ${val ? `<button type="button" class="btn small ghost" data-action="imgClear" ${a}>Remove image</button>` : ''}</div></div>`;
    }
    const type = f.t === 'number' ? 'number' : f.t === 'date' ? 'date' : f.t === 'url' ? 'url' : 'text';
    return `<label class="fld ${wide}"><span>${f.l}</span><input type="${type}" ${a} value="${esc(val)}"></label>`;
  }

  function listEditor(s) {
    const list = get(s.path);
    return `<div class="a-section card">
      <h2>${esc(s.title)} <button class="btn small maroon" data-action="add" data-path="${s.path}">+ Add ${esc(s.noun.toLowerCase())}</button></h2>
      ${list.length ? list.map((item, i) => `<div class="a-row">
        <div class="a-row-head"><strong>${esc(s.noun)} ${i + 1}${item[s.label] ? ' · ' + esc(String(item[s.label]).slice(0, 40)) : ''}</strong>
          <div class="a-row-tools">
            <button class="btn small ghost" title="Move up" data-action="up" data-path="${s.path}" data-i="${i}">↑</button>
            <button class="btn small ghost" title="Move down" data-action="down" data-path="${s.path}" data-i="${i}">↓</button>
            <button class="btn small danger" data-action="del" data-path="${s.path}" data-i="${i}">Delete</button></div></div>
        <div class="row">${s.fields.map(f => fieldHtml(s.path, i, f, item[f.k])).join('')}${s.path === 'hero' ? posPicker(item.image, '9 / 10', `data-path="hero" data-i="${i}" data-k="posx"`, `data-path="hero" data-i="${i}" data-k="posy"`, item.posx, item.posy) : ''}</div></div>`).join('') : '<p class="muted">Nothing here yet.</p>'}
    </div>`;
  }

  function viewAdmin() {
    if (!isAdmin()) {
      return pageTop('Restricted', 'Admin access') + `<div class="wrap page" style="padding-top:0"><div class="auth-box card"><form data-form="adminlogin">
        <div class="row"><label class="fld wide"><span>Admin password</span><input type="password" name="password" required autocomplete="current-password"></label></div>
        <button class="btn dark" type="submit">Unlock admin panel</button><div class="form-msg" id="authMsg"></div></form></div></div>`;
    }
    const t = state.adminTab;
    const pendingM = db.members.filter(m => m.status === 'pending').length;
    const pendingR = db.requests.filter(r => r.status === 'Pending').length;
    let body = '';

    if (t === 'about') {
      body = `<div class="a-section card"><h2>Introduction</h2><div class="row">
        ${fieldHtml('about.introTitle', undefined, { l: 'Heading' }, db.about.introTitle)}
        ${fieldHtml('about.quote', undefined, { l: 'Highlighted quote / motto' }, db.about.quote)}
        ${fieldHtml('about.intro', undefined, { l: 'Introduction to ACBU', t: 'textarea', rows: 8 }, db.about.intro)}
        ${fieldHtml('about.vision', undefined, { l: 'Vision of ACBU', t: 'textarea', rows: 3 }, db.about.vision)}
        ${fieldHtml('about.mission', undefined, { l: 'Mission of ACBU', t: 'textarea', rows: 4 }, db.about.mission)}
        ${[1, 2, 3, 4].map(n => fieldHtml('about.photo' + n, undefined, { l: 'About photo ' + n + ' (square 1:1, 1000 × 1000 px)', t: 'image' }, db.about['photo' + n])).join('')}
        ${fieldHtml('about.historyText', undefined, { l: 'History (plain text, use blank lines for paragraphs)', t: 'textarea', rows: 10 }, db.about.historyText)}</div></div>` + sections.about.map(listEditor).join('');
    } else if (t === 'texts') {
      body = `<div class="a-section card"><h2>Page texts <button class="btn small ghost" data-action="textsReset">Reset all texts</button></h2><p class="muted">Change the words on each tab. Empty a box to bring back the original wording. The text on photos and the news, projects and results themselves is edited in their own tabs.</p></div>`
        + TEXT_GROUPS.map(([title, rows]) => `<div class="a-section card"><h2>${esc(title)}</h2><div class="row">${rows.map(([k, l]) => fieldHtml('texts.' + k, undefined, { l }, tx(k))).join('')}
          ${title === 'About tab' ? fieldHtml('about.execCount', undefined, { l: 'How many officials are in the first group (taken from the top of the officials list)', t: 'number' }, db.about.execCount) : ''}</div></div>`).join('');
    } else if (t === 'isac') {
      body = `<div class="a-section card"><h2>ISAC page</h2><p class="muted">Visitors open this page from the ISAC card in the Projects tab (that card's link is <b>/isac</b>).</p><div class="row">
        ${fieldHtml('isac.title', undefined, { l: 'Page title' }, db.isac.title)}
        ${fieldHtml('isac.tagline', undefined, { l: 'Short line under the title' }, db.isac.tagline)}
        ${fieldHtml('isac.siteUrl', undefined, { l: 'Official ISAC website link (empty hides the button)', t: 'url' }, db.isac.siteUrl)}
        ${fieldHtml('isac.about', undefined, { l: 'About ISAC (leave a blank line between paragraphs)', t: 'textarea', rows: 8 }, db.isac.about)}</div></div>` + sections.isac.map(listEditor).join('');
    } else if (t === 'archives') {
      body = `<div class="a-section card"><h2>Archives</h2><p class="muted">Old videos, photos, documents and recordings. This has its own storage, separate from the rest of the site, and saves straight away (no Publish needed). New items appear at the top. For videos paste a YouTube or Google Drive link, and add a thumbnail if you like.</p>${state.archError ? '<p class="form-msg bad">The archive could not be loaded. Check the Firestore rules and refresh.</p>' : ''}</div>` + sections.archives.map(listEditor).join('');
    } else if (t === 'theme') {
      const th = db.theme;
      const crow = (k, l, def, hint) => `<div class="colorrow"><div class="ctext"><strong>${l}</strong><span class="muted">${hint}</span></div>
        <input type="color" data-path="theme.${k}" value="${/^#[0-9a-f]{6}$/i.test(th[k]) ? th[k] : def}" aria-label="${l}">
        <button class="btn small ghost" data-action="themeReset" data-k="${k}">${th[k] ? 'Use original' : 'Original colour'}</button></div>`;
      body = `<div class="a-section card"><h2>Panel colours <button class="btn small ghost" data-action="themeResetAll">Reset all colours</button></h2>
        <p class="muted">These change the coloured parts of the whole site. The shades that go with them are worked out automatically.</p>
        ${crow('panel', 'Main panel colour (maroon)', '#6a0d2b', 'Top bar, boxes, banners, buttons, leaderboard and score cards')}
        ${crow('accent', 'Accent colour (gold)', '#f2a900', 'Highlighted buttons and small labels')}
        ${crow('pagebg', 'Page background', '#f6f3ee', 'The cream colour behind the pages')}</div>
      <div class="a-section card"><h2>Font colours</h2>
        <p class="muted">Pick a colour and it shows on the page straight away. "Use original" brings back the default.</p>
        ${crow('heading', 'Headings', '#181818', 'Titles on the white and cream pages')}
        ${crow('text', 'Body text', '#181818', 'Paragraphs and normal text')}
        ${crow('banner', 'Banner and home title text', '#ffffff', 'Big titles on the home banner and on the tab banners')}
        ${crow('menu', 'Menu text', '#ffffff', 'The words in the top maroon bar')}</div>`;
    } else if (t === 'leaderboard') {
      const bi = Math.min(state.adminLb || 0, db.leaderboards.length - 1);
      body = `<div class="admin-tabs">${db.leaderboards.map((b, i) => `<button class="pill ${i === bi ? 'active' : ''}" data-action="adminLb" data-i="${i}">${esc(b.title || 'Leaderboard ' + (i + 1))}</button>`).join('')}</div>
        <div class="a-section card"><h2>Leaderboard ${bi + 1}</h2><div class="row">${fieldHtml(`leaderboards.${bi}.title`, undefined, { l: 'Name of this leaderboard (shown as its heading)' }, db.leaderboards[bi].title)}</div>
        <p class="muted">Each of the six lists below is ranked automatically by points.</p></div>
        ${lbSections(bi).map(listEditor).join('')}`;
    } else if (sections[t]) {
      body = sections[t].map(listEditor).join('');
    } else if (t === 'banners') {
      body = `<div class="a-section card"><h2>Banner image for each tab</h2>
        <p class="muted">Use a wide picture, 1920 × 500 px. Leave a tab empty to keep the plain maroon banner with the heading written on it. If your picture already has the words on it, set "Banner words" to "Hide text" so they do not appear twice. The About tab banner is edited under "Home banner".</p>
        ${Object.entries(BANNER_KEYS).map(([k, l]) => `<div class="banner-admin"><div class="row">${fieldHtml('banners.' + k, undefined, { l: l + ' banner (wide strip, 1920 × 500 px)', t: 'image' }, db.banners[k])}
          ${fieldHtml('bannerHide.' + k, undefined, { l: 'Banner words', t: 'select', o: ['Show text', 'Hide text'] }, (db.bannerHide && db.bannerHide[k]) || 'Show text')}
          ${posPicker(db.banners[k], '1920 / 500', `data-path="bannerPos.${k}_x"`, `data-path="bannerPos.${k}_y"`, db.bannerPos[k + '_x'], db.bannerPos[k + '_y'])}</div></div>`).join('')}</div>`;
    } else if (t === 'requests') {
      const rows = [...adminCache.requests].reverse();
      body = `<div class="a-section card"><h2>Compere requests (${rows.length})</h2>` + (rows.length ? rows.map(({ r, p }) => {
        if (!p) return `<div class="a-row"><strong>Unreadable request</strong> <button class="btn small danger" data-action="rDel" data-id="${r.id}">Delete</button></div>`;
        return `<div class="a-row"><div class="a-row-head"><strong>${esc(p.event)} · ${esc(fmtDate(p.date))}</strong>
          <div class="a-row-tools"><select data-rstatus="${r.id}" style="width:auto">${['Pending', 'Approved', 'Declined', 'Completed'].map(o => `<option ${o === r.status ? 'selected' : ''}>${o}</option>`).join('')}</select>
          <button class="btn small danger" data-action="rDel" data-id="${r.id}">Delete</button></div></div>
          <div class="req-detail"><div><b>Name:</b> ${esc(p.name)}</div><div><b>Email:</b> <a href="mailto:${esc(p.email)}">${esc(p.email)}</a></div><div><b>Phone:</b> ${esc(p.phone || '—')}</div>
          <div><b>Language:</b> ${esc(p.language)}</div>${p.type ? `<div><b>Type:</b> ${esc(p.type)}</div>` : ''}<div><b>Time:</b> ${esc(p.time || '—')}</div>
          <div><b>Venue:</b> ${esc(p.venue)}</div><div><b>Submitted:</b> ${esc(fmtDate(r.created))}</div></div>
          ${p.notes ? `<p class="muted"><b>Notes:</b> ${esc(p.notes)}</p>` : ''}</div>`;
      }).join('') : '<p class="muted">No requests yet.</p>') + '</div>';
    } else if (t === 'members') {
      const rows = [...adminCache.members].sort((a, b) => (a.m.status === 'pending' ? 0 : 1) - (b.m.status === 'pending' ? 0 : 1));
      body = `<div class="a-section card"><h2>Members (${rows.length})</h2><p class="muted">New sign-ups cannot log in until you approve them.</p>` + (rows.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Requested</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(({ m, p }) => `<tr>
          <td>${esc(p ? p.name : '(unreadable)')}</td><td>${esc(p ? p.email : '')}</td><td>${esc(fmtDate(m.joined))}</td>
          <td><span class="badge ${esc(m.status)}">${esc(m.status)}</span></td>
          <td><div class="a-row-tools">${m.status !== 'approved' ? `<button class="btn small good" data-action="mApprove" data-id="${m.id}">Approve</button>` : ''}
            ${m.status === 'pending' ? `<button class="btn small ghost" data-action="mReject" data-id="${m.id}">Reject</button>` : ''}
            ${m.status === 'approved' ? `<button class="btn small ghost" data-action="mReject" data-id="${m.id}">Revoke</button>` : ''}
            <button class="btn small danger" data-action="mDel" data-id="${m.id}">Remove</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No members yet.</p>') + '</div>';
    } else {
      body = `<div class="a-section card"><h2>Site details</h2><div class="row">
        ${fieldHtml('site.name', undefined, { l: 'Site name' }, db.site.name)}${fieldHtml('site.tagline', undefined, { l: 'Tagline' }, db.site.tagline)}
        ${fieldHtml('site.contactEmail', undefined, { l: 'Contact email (footer)' }, db.site.contactEmail)}
        ${fieldHtml('site.facebook', undefined, { l: 'Facebook page URL', t: 'url' }, db.site.facebook)}${fieldHtml('site.instagram', undefined, { l: 'Instagram URL', t: 'url' }, db.site.instagram)}</div></div>
      <div class="a-section card"><h2>Change admin password</h2>
        <p class="muted">This password protects the key that unlocks member details and compere requests. If you forget it, that encrypted data cannot be recovered.</p>
        <form data-form="adminpass"><div class="row">
          <label class="fld"><span>Current password</span><input type="password" name="old" required></label>
          <label class="fld"><span>New password (min 8)</span><input type="password" name="next" minlength="8" required></label></div>
          <button class="btn dark" type="submit">Update password</button><div class="form-msg" id="passMsg"></div></form></div>
      <div class="a-section card"><h2>Backup</h2>
        <p class="muted">${FB_ON ? 'Site content is stored online and shown to every visitor. Export a copy now and then. Backups keep member data encrypted.' : 'Everything lives in this browser. Export regularly. Backups keep member data encrypted.'}</p>
        <div class="actions" style="justify-content:flex-start">
          <button class="btn maroon" data-action="export">Export backup (.json)</button>
          <label class="btn ghost" style="cursor:pointer">Import backup<input type="file" accept="application/json" data-import hidden></label>
          <button class="btn danger" data-action="reset">Reset everything</button></div></div>`;
    }

    return pageTop('Restricted', 'Admin panel', 'Edit everything shown on the site. Changes save automatically.') + `<div class="wrap page" style="padding-top:0">
      ${db.crypto && db.crypto.defaultPw ? `<div class="note"><b>Change the default admin password now</b> (Settings tab). Anyone who knows the default could unlock the encrypted data.</div>` : ''}
      <div class="a-section card"><h2>Coming soon page: ${soonOn() ? 'ON' : 'OFF'} <button class="btn small maroon" data-action="soonToggle">${soonOn() ? 'Switch off and show the site' : 'Switch on and hide the site'}</button></h2>
        <p class="muted">${soonOn() ? 'Visitors see only the coming soon page. You can still edit the site while logged in here.' : 'Visitors can see the full website.'}</p>
        <div class="row">${fieldHtml('site.soonText', undefined, { l: 'Message on the coming soon page' }, db.site.soonText || '')}</div></div>
      <div class="a-section card"><h2>Tab headings</h2><p class="muted">"Title only" shows each tab's name like the Home headline. "Picture banners" brings back the banners and the pictures you uploaded.</p>
        <div class="row">${fieldHtml('site.tabStyle', undefined, { l: 'Style', t: 'select', o: ['Title only', PICTURE_BANNERS] }, db.site.tabStyle || 'Title only')}</div></div>
      <div class="a-section card"><h2>Title font</h2><p class="muted">Used for the Home headlines and the big words on every tab banner.</p>
        <div class="row">${fieldHtml('site.headFont', undefined, { l: 'Font', t: 'select', o: ['Charine Demo', VOICE_FONT] }, db.site.headFont || 'Charine Demo')}</div></div>
      <div class="a-section card"><h2>Welcome screen</h2><p class="muted">This picture fills the screen for a moment before the website appears. With no picture, the ACBU logo is shown.</p>
        <div class="row">${fieldHtml('site.splashImage', undefined, { l: 'Welcome screen picture (1920 × 1080 px; keep important words in the middle for phones)', t: 'image' }, db.site.splashImage || '')}</div></div>
      ${FB_ON ? `<div class="pubbar" id="pubBar">${pubBarInner()}</div>` : ''}
      <div class="a-section card"><h2>Show or hide tabs</h2><p class="muted">Hidden tabs disappear from the menu and buttons for visitors. You still see them, marked "(hidden)". The Home tab is always shown.</p>
        ${Object.entries(routes).filter(([k, r]) => r.label && k !== 'about').map(([k, r]) => `<div class="a-row-head"><strong>${esc(tx('nav_' + k) || r.label)}: ${tabHidden(k) ? 'HIDDEN' : 'shown'}</strong><button class="btn small ${tabHidden(k) ? 'maroon' : 'ghost'}" data-action="tabToggle" data-k="${k}">${tabHidden(k) ? 'Show tab' : 'Hide tab'}</button></div>`).join('')}</div>
      <div class="admin-tabs">${ADMIN_TABS.map(([k, l]) => `<button class="pill ${t === k ? 'active' : ''}" data-action="adminTab" data-tab="${k}">${l}${(k === 'members' && pendingM) ? ` (${pendingM})` : ''}${(k === 'requests' && pendingR) ? ` (${pendingR})` : ''}</button>`).join('')}
        <button class="pill" data-action="adminlogout" style="margin-left:auto">Lock &amp; log out</button></div>${body}</div>`;
  }

  /* ---------- Events ---------- */
  document.addEventListener('click', async e => {
    if (e.target.id === 'lightbox') { closeLightbox(); return; }
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const a = b.dataset.action, path = b.dataset.path, i = +b.dataset.i, id = b.dataset.id;
    const stay = () => { if (currentRoute() === 'member') { e.preventDefault(); rerender(); } };
    switch (a) {
      case 'goLogin': state.memberFocus = 'loginCard'; stay(); break;
      case 'goRegister': state.memberFocus = 'signupCard'; stay(); break;
      case 'adminTab': state.adminTab = b.dataset.tab; rerender(); break;
      case 'tabToggle': db.hiddenTabs[b.dataset.k] = !db.hiddenTabs[b.dataset.k]; save(); rerender(); break;
      case 'soonToggle': db.site.comingSoon = !soonOn(); save(); rerender(); break;
      case 'themeReset': db.theme[b.dataset.k] = ''; save(); rerender(); break;
      case 'themeResetAll': db.theme = themeBlank(); save(); rerender(); break;
      case 'textsReset': if (confirm('Bring back the original wording on every tab?')) { db.texts = {}; save(); updateBrand(); rerender(); } break;
      case 'imgClear': { if (b.dataset.i !== undefined) get(b.dataset.path)[+b.dataset.i][b.dataset.k] = ''; else setPath(b.dataset.path, ''); save(); rerender(); toast('Image removed'); break; }
      case 'publish': await publishNow(); break;
      case 'preview': await openPreview(); break;
      case 'pvClose': { const m = document.getElementById('previewModal'); if (m) m.remove(); document.body.classList.remove('pv-open'); break; }
      case 'pvSize': { const st = document.querySelector('#previewModal .pv-stage'); if (st) st.classList.toggle('phone', b.dataset.w === 'phone'); break; }
      case 'lxClose': closeLightbox(); break;
      case 'isacPhoto': { const g = db.isac.gallery[i]; if (g && safeImg(g.image)) openLightbox(`<img src="${esc(g.image)}" alt="">${g.caption ? `<p>${esc(g.caption)}</p>` : ''}`); break; }
      case 'archType': state.archType = b.dataset.t; state.archShown = 24; rerender(); break;
      case 'archMore': state.archShown += 24; rerender(); break;
      case 'archOpen': archOpen(id); break;
      case 'adminLb': state.adminLb = +b.dataset.i; rerender(); break;
      case 'heroGo': clearInterval(heroTimer); setHero(i); break;
      case 'logout': sessionStorage.removeItem(SESSION_KEY); toast('Logged out'); if (currentRoute() === 'member') { e.preventDefault(); } else { e.preventDefault(); go('member'); } rerender(); break;
      case 'adminlogout': adminPriv = null; if (FB_ON && fb) fb.a.signOut(fb.auth).catch(() => {}); db.members = FB_ON ? [] : db.members; db.requests = FB_ON ? [] : db.requests; adminCache.members = []; adminCache.requests = []; toast('Admin locked'); go('about'); rerender(); break;
      case 'add': {
        const s = Object.values(sections).flat().find(x => x.path === path);
        const list = get(path); s.front ? list.unshift(s.blank()) : list.push(s.blank());
        save(); rerender(); break;
      }
      case 'del': if (confirm('Delete this item? This cannot be undone.')) { get(path).splice(i, 1); save(); rerender(); } break;
      case 'up': case 'down': {
        const list = get(path), j = a === 'up' ? i - 1 : i + 1;
        if (j >= 0 && j < list.length) { [list[i], list[j]] = [list[j], list[i]]; save(); rerender(); }
        break;
      }
      case 'mApprove': case 'mReject': {
        const m = db.members.find(x => x.id === id);
        if (m) { m.status = a === 'mApprove' ? 'approved' : 'rejected'; if (!(await remote('update', 'members', id, { status: m.status }))) return; if (!FB_ON) save(); toast(a === 'mApprove' ? 'Member approved' : 'Member access removed'); rerender(); }
        break;
      }
      case 'mDel': if (confirm('Remove this member permanently?')) { if (!(await remote('delete', 'members', id))) return; db.members = db.members.filter(x => x.id !== id); if (!FB_ON) save(); rerender(); } break;
      case 'rDel': if (confirm('Delete this request permanently?')) { if (!(await remote('delete', 'requests', id))) return; db.requests = db.requests.filter(x => x.id !== id); if (!FB_ON) save(); rerender(); } break;
      case 'export': {
        const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
        const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `acbu-backup-${today()}.json`; link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        break;
      }
      case 'reset':
        if (FB_ON) {
          if (confirm('Reset all site content to the sample data? Members, requests and the admin password are kept.')) {
            db = Object.assign(defaults(), { members: db.members, requests: db.requests, crypto: db.crypto }); save(); toast('Content reset'); rerender();
          }
          break;
        }
        if (confirm('Reset ALL content, members and requests to the sample data? The admin password returns to the default.')) {
          db = defaults(); await setupCrypto(DEFAULT_ADMIN_PASSWORD); adminPriv = null; save();
          sessionStorage.removeItem(SESSION_KEY); toast('Reset complete'); go('about'); rerender();
        }
        break;
    }
  });

  app.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'archSearch') { state.archQ = t.value; state.archShown = 24; const l = $('#archList'); if (l) l.innerHTML = archCards(); return; }
    if (!t.dataset.path || t.type === 'file') return;
    let v = t.value;
    if (t.type === 'number' || t.type === 'range') v = Number(v) || 0;
    if (t.type === 'range') { const box = t.closest('.pos-box'), at = a => box.querySelector(`[data-axis="${a}"]`).value; box.querySelector('.pos-prev').style.backgroundPosition = `${at('x')}% ${at('y')}%`; }
    if (t.dataset.i !== undefined) get(t.dataset.path)[+t.dataset.i][t.dataset.k] = v; else setPath(t.dataset.path, v);
    save();
    if (t.dataset.path.startsWith('site.') || t.dataset.path.startsWith('texts.')) updateBrand();
  });

  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.rstatus) {
      const r = db.requests.find(x => x.id === t.dataset.rstatus);
      if (r) { r.status = t.value; if (FB_ON) await remote('update', 'requests', r.id, { status: r.status }); else save(); }
      return;
    }
    if (t.id === 'archYear') { state.archYear = t.value; state.archShown = 24; rerender(); return; }
    if (t.dataset.path && t.tagName === 'SELECT' && t.dataset.i !== undefined) { rerender(); return; }
    if (t.dataset.upload !== undefined && t.files && t.files[0]) {
      try {
        const k = t.dataset.k || ''; const isLogo = /logo/i.test(k);
        const url = await fileToDataUrl(t.files[0], isLogo ? 240 : k === 'photo' ? 500 : /^archives/.test(t.dataset.path || '') ? 900 : 1600, isLogo);
        if (t.dataset.i !== undefined) get(t.dataset.path)[+t.dataset.i][t.dataset.k] = url; else setPath(t.dataset.path, url);
        if (save()) { rerender(); toast('Image added'); }
      } catch { toast('Could not read that image'); }
    }
    if (t.dataset.import !== undefined && t.files && t.files[0]) {
      try {
        const data = JSON.parse(await t.files[0].text());
        if (!data.site || !data.about || (!FB_ON && !data.crypto)) throw new Error('bad');
        if (FB_ON) { db = Object.assign(defaults(), data, { members: db.members, requests: db.requests, crypto: db.crypto }); migrate(); save(); toast('Backup imported and published'); rerender(); return; }
        db = Object.assign(defaults(), data); migrate(); pubKeyCache = null; adminPriv = null; save();
        toast('Backup imported. Log in again with that backup\'s admin password.'); go('about'); rerender();
      } catch { toast('That file is not a valid ACBU backup'); }
    }
  });

  document.addEventListener('submit', async e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const msg = (id, text, ok) => { const m = $('#' + id); if (m) { m.textContent = text; m.className = 'form-msg ' + (ok ? 'ok' : 'bad'); } };
    if (!HAS_CRYPTO) return msg({ compere: 'compereMsg', signup: 'signupMsg', login: 'loginMsg' }[f.dataset.form] || 'authMsg', 'Encryption is unavailable. Open the site over https:// or http://localhost.', false);
    if (FB_ON && f.dataset.form !== 'adminlogin' && f.dataset.form !== 'adminpass' && (!remoteOk || !db.crypto)) return msg({ compere: 'compereMsg', signup: 'signupMsg', login: 'loginMsg' }[f.dataset.form] || 'authMsg', 'This is not available yet. Please try again later.', false);
    const btn = f.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
    try {
      switch (f.dataset.form) {
        case 'compere': {
          const { name, email, phone, event, language, date, time, venue, notes } = d;
          const rec = { status: 'Pending', created: today(), enc: await hybridSeal({ name, email, phone, event, language, date, time, venue, notes }) };
          if (FB_ON) await fb.f.addDoc(fb.f.collection(fb.db, 'requests'), rec); else db.requests.push({ id: uid(), ...rec });
          if (FB_ON || save()) { notifyWhatsApp('ACBU website: a new compere request has arrived (' + today() + '). Open the admin panel to read it.'); f.reset(); msg('compereMsg', 'Thank you! Your request has been received and encrypted. We will contact you soon.', true); }
          break;
        }
        case 'signup': {
          const eid = await emailId(d.email);
          if (FB_ON ? (await fb.f.getDoc(fdoc('members', eid))).exists() : db.members.some(m => m.emailId === eid)) return msg('signupMsg', 'An account with that email already exists.', false);
          const salt = rand(16), salt2 = rand(16);
          const mrec = {
            id: FB_ON ? eid : uid(), emailId: eid, status: 'pending', joined: today(),
            salt: b64(salt), verifier: await pwVerifier(d.password, salt),
            salt2: b64(salt2), self: await aesSeal(await pwKey(d.password, salt2), { name: d.name.trim() }),
            profile: await hybridSeal({ name: d.name.trim(), email: d.email.trim().toLowerCase() })
          };
          if (FB_ON) await fb.f.setDoc(fdoc('members', eid), mrec); else db.members.push(mrec);
          if (FB_ON || save()) { f.reset(); msg('signupMsg', 'Request sent! An admin must approve your account before you can log in.', true); }
          break;
        }
        case 'login': {
          const eid = await emailId(d.email);
          let found = null;
          if (FB_ON) { const snap = await fb.f.getDoc(fdoc('members', eid)); found = snap.exists() ? { ...snap.data(), id: snap.id } : null; } else found = db.members.find(x => x.emailId === eid);
          if (!found || found.verifier !== await pwVerifier(d.password, unb64(found.salt))) return msg('loginMsg', 'Incorrect email or password.', false);
          if (found.status === 'pending') return msg('loginMsg', 'Your account is awaiting admin approval.', false);
          if (found.status !== 'approved') return msg('loginMsg', 'This membership was not approved. Please contact ACBU.', false);
          const self = await aesOpen(await pwKey(d.password, unb64(found.salt2)), found.self);
          sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: found.id, name: self.name }));
          toast('Welcome, ' + self.name); await rerender(); break;
        }
        case 'adminlogin':
          if (FB_ON) {
            if (!remoteOk) return msg('authMsg', 'The server could not be reached. Refresh the page and try again.', false);
            try { await fb.a.signInWithEmailAndPassword(fb.auth, FB_CFG.adminEmail, d.password); }
            catch (err) { console.error(err); return msg('authMsg', 'Incorrect password.', false); }
            const ps = await fb.f.getDoc(fdoc('private', 'crypto'));
            if (!ps.exists()) { await setupCrypto(d.password); db.crypto.defaultPw = false; await publishCrypto(); }
            else { db.crypto = Object.assign({ defaultPw: false }, db.crypto || {}, ps.data()); pubKeyCache = null; }
            if (!(await unlockAdmin(d.password))) return msg('authMsg', 'Incorrect password.', false);
            await loadAdminData();
            try {
              const ds = await fb.f.getDoc(fdoc('private', 'draft'));
              if (ds.exists() && (ds.data().updated || 0) > lastStamp) { await applyContent(ds.data().json); setPubState('draft'); toast('Your unpublished changes were loaded.'); }
              else setPubState('live');
              lastJson = await buildPublicJson();
            } catch (err) { console.error(err); }
          } else if (!(await unlockAdmin(d.password))) return msg('authMsg', 'Incorrect password.', false);
          toast('Admin unlocked'); await rerender(); break;
        case 'adminpass': {
          if (!(await unlockAdmin(d.old))) return msg('passMsg', 'Current password is incorrect.', false);
          const privJwk = await aesOpen(await pwKey(d.old, unb64(db.crypto.salt)), db.crypto.wrapped);
          const salt = rand(16);
          if (FB_ON) {
            await fb.a.reauthenticateWithCredential(fb.auth.currentUser, fb.a.EmailAuthProvider.credential(FB_CFG.adminEmail, d.old));
            await fb.a.updatePassword(fb.auth.currentUser, d.next);
          }
          db.crypto.salt = b64(salt); db.crypto.wrapped = await aesSeal(await pwKey(d.next, salt), privJwk); db.crypto.defaultPw = false;
          if (FB_ON) await publishCrypto(); else save(); f.reset(); msg('passMsg', 'Password updated.', true); break;
        }
      }
    } catch (err) {
      console.error(err); msg({ compere: 'compereMsg', adminpass: 'passMsg', signup: 'signupMsg', login: 'loginMsg' }[f.dataset.form] || 'authMsg', 'Something went wrong. Please try again.', false);
    } finally { if (btn) btn.disabled = false; }
  });

  /* ---------- Hidden admin access ---------- */
  // 1) open acbuonline.lk/admin   2) press Ctrl+Shift+A   3) click the footer year 5 times
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });
  document.addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); go('admin'); } });
  let clicks = 0, clickTimer;
  $('#footYear').addEventListener('click', () => {
    clicks++; clearTimeout(clickTimer); clickTimer = setTimeout(() => clicks = 0, 2000);
    if (clicks >= 5) { clicks = 0; go('admin'); }
  });

  $('#navToggle').addEventListener('click', () => {
    const open = $('#navWrap').classList.toggle('open');
    $('#navToggle').setAttribute('aria-expanded', open);
  });
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (routes[h]) history.replaceState(null, '', BASE + h + Q); render(); });
  window.addEventListener('popstate', render);
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return;
    const raw = a.getAttribute('href');
    if (!raw || raw[0] === '#') return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
    const name = u.pathname.slice(BASE.length).replace(/\/+$/, '');
    if (!routes[name]) return;
    e.preventDefault();
    if (u.pathname !== location.pathname) history.pushState(null, '', u.pathname + Q);
    render();
  });
  window.addEventListener('resize', fitHeader);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeader);

  if (routes[location.hash.slice(1)]) history.replaceState(null, '', BASE + location.hash.slice(1) + Q);
  fixLinks();
  if (PREVIEW) document.body.classList.add('is-preview');
  /* ---------- Welcome screen ---------- */
  const SPLASH_KEY = 'acbuSplash';      // remembered so the picture can show at once on the next visit
  const splash = $('#splash');
  function splashShow(url) {
    const img = splash && splash.querySelector('img');
    if (!img || !safeImg(url) || img.getAttribute('src') === url) return Promise.resolve();
    return new Promise(done => { img.onload = () => { splash.classList.add('has-picture'); done(); }; img.onerror = done; img.src = url; });
  }
  function splashClose() { if (!splash) return; splash.classList.add('gone'); setTimeout(() => splash.remove(), 700); }
  async function splashFinish() {
    if (!splash) return;
    const url = safeImg(db.site.splashImage);
    try { if (url) localStorage.setItem(SPLASH_KEY, url); else localStorage.removeItem(SPLASH_KEY); } catch { /* storage full or blocked */ }
    if (!url && splash.classList.contains('has-picture')) { splashClose(); return; }
    await splashShow(url);
    setTimeout(splashClose, url ? 2500 : 1200);
  }
  if (splash) splash.addEventListener('click', splashClose);
  try { splashShow(localStorage.getItem(SPLASH_KEY)); } catch { /* storage blocked */ }

  init().then(render).then(splashFinish);
})();
