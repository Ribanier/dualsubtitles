// Dual Subtitles — content script (runs in every frame, including player iframes).
(() => {
  if (window.__dualsubContent) return;
  window.__dualsubContent = true;

  const DEFAULTS = { enabled: true, mode: 'auto', target: 'en', size: 4.2, pos: 22, offset: 0, color: '#ffe066', bg: true, badge: false };
  let settings = { ...DEFAULTS };
  let manual = null; // { name, cues }
  const sources = new Map(); // url -> { url, label, cues, lang, origin, time }
  const seenUrls = new Set();
  const tcache = new Map(); // source text -> translation in the target language (null = request pending)
  const tqueue = [];
  let video = null;
  let overlay = null, textEl = null, lineEl = null, badgeEl = null, toastEl = null, toastTimer = 0;
  // Source of the top line: 'orig' the site's own subtitle, 'auto' the site's machine-generated subtitle,
  // 'tr' Google Translate, 'file' a loaded file. Shown in the small label above the line.
  let lastKind = null;
  const M = (k, sub) => { try { return chrome.i18n.getMessage(k, sub) || k; } catch (e) { return k; } };
  let lastStatus = M('stNoVideo');
  let contextAlive = true;

  // ---------------- helpers ----------------
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  function clean(s) {
    return String(s || '')
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&(#\d+|\w+);/g, (m, e) => (e[0] === '#' ? String.fromCharCode(+e.slice(1)) : ENT[e] ?? m))
      .replace(/[ \t]+/g, ' ')
      .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
  }

  function parseTime(s) {
    const m = s.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/);
    if (!m) return NaN;
    return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +m[4].padEnd(3, '0') / 1000 : 0);
  }

  // TTML / DFXP (XML): <p begin=".." end="..">line<br/>line</p>
  function parseTTML(text) {
    const doc = new DOMParser().parseFromString(String(text).replace(/^﻿/, ''), 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) return [];
    const attr = (el, name) => {
      for (const a of el.attributes || []) if (a.localName === name) return a.value;
      return null;
    };
    const root = doc.documentElement;
    const mul = (attr(root, 'frameRateMultiplier') || '1 1').split(/\s+/).map(Number);
    const frame = (+attr(root, 'frameRate') || 30) * ((mul[0] || 1) / (mul[1] || 1));
    const sub = +attr(root, 'subFrameRate') || 1;
    const tick = +attr(root, 'tickRate') || (attr(root, 'frameRate') ? frame * sub : 1);
    const time = (s) => {
      s = String(s || '').trim();
      let m = s.match(/^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/);
      if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
      m = s.match(/^(\d+):(\d{2}):(\d{2}):(\d+)(?:\.(\d+))?$/);
      if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3] + (+m[4] + (+m[5] || 0) / sub) / frame;
      m = s.match(/^(\d+(?:\.\d+)?)(h|ms|m|s|f|t)$/);
      if (m) return +m[1] * { h: 3600, m: 60, s: 1, ms: 0.001, f: 1 / frame, t: 1 / tick }[m[2]];
      return NaN;
    };
    const textOf = (n) => {
      let s = '';
      for (const c of n.childNodes) {
        if (c.nodeType === 3) s += c.nodeValue.replace(/\s+/g, ' ');
        else if (c.nodeType === 1 && c.localName === 'br') s += '\n';
        else if (c.nodeType === 1 && c.localName !== 'metadata') s += textOf(c);
      }
      return s;
    };
    const cues = [];
    for (const p of doc.getElementsByTagNameNS('*', 'p')) {
      let off = 0; // begin values of parent elements (div/body)
      for (let a = p.parentElement; a; a = a.parentElement) off += time(attr(a, 'begin')) || 0;
      const start = off + time(attr(p, 'begin'));
      const end = attr(p, 'end') != null ? off + time(attr(p, 'end')) : start + time(attr(p, 'dur'));
      const t = clean(textOf(p));
      if (!isNaN(start) && end > start && t) cues.push({ start, end, text: t });
    }
    cues.sort((x, y) => x.start - y.start);
    return cues;
  }

  function parseSubs(text) {
    if (/^﻿?\s*</.test(text)) return parseTTML(text);
    const cues = [];
    const blocks = String(text).replace(/\r/g, '').replace(/^﻿/, '').split(/\n\s*\n/);
    for (const b of blocks) {
      const lines = b.split('\n');
      const i = lines.findIndex((l) => l.includes('-->'));
      if (i < 0) continue;
      const [a, z] = lines[i].split('-->');
      const start = parseTime(a), end = parseTime(z.trim().split(/\s+/)[0]);
      const t = clean(lines.slice(i + 1).join('\n'));
      if (!isNaN(start) && !isNaN(end) && t) cues.push({ start, end, text: t });
    }
    cues.sort((x, y) => x.start - y.start);
    return cues;
  }

  function cuesAt(cues, t) {
    const out = [];
    for (const c of cues) {
      if (c.start > t) break;
      if (c.end > t) out.push(c.text);
    }
    return out;
  }

  // ---------------- language ----------------
  // "en-US" -> "en", "zh-Hant" -> "zh"; map old codes to current ones.
  const ALIAS = { iw: 'he', in: 'id', jw: 'jv', nb: 'no', nn: 'no', fil: 'tl' };
  const baseLang = (c) => { const b = String(c || '').toLowerCase().split(/[-_]/)[0]; return ALIAS[b] || b; };
  const target = () => baseLang(settings.target) || 'en';
  let namer;
  const langName = (c) => {
    try { return (namer ||= new Intl.DisplayNames([M('uiLocale')], { type: 'language' })).of(c) || c; } catch (e) { return c; }
  };

  // Hint from a label or URL: names like "English", "İngilizce", "eng", "en".
  const ISO3 = {
    en: 'eng', tr: 'tur', de: 'ger|deu', fr: 'fre|fra', es: 'spa', it: 'ita', pt: 'por', ru: 'rus', ar: 'ara',
    ja: 'jpn', ko: 'kor', zh: 'chi|zho', nl: 'dut|nld', pl: 'pol', sv: 'swe', el: 'gre|ell', he: 'heb', hi: 'hin',
    id: 'ind', uk: 'ukr', fa: 'per|fas', az: 'aze', ro: 'rum|ron', cs: 'cze|ces', hu: 'hun', da: 'dan', fi: 'fin',
    no: 'nor|nob', vi: 'vie', th: 'tha', bg: 'bul', hr: 'hrv', sr: 'srp', sk: 'slo|slk', ms: 'may|msa',
  };
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hintCache = new Map();
  function hintRe(code) {
    if (!hintCache.has(code)) {
      const names = new Set([code, ...(ISO3[code] || '').split('|').filter(Boolean)]);
      for (const loc of ['en', 'tr', code]) {
        try { names.add(fold(new Intl.DisplayNames([loc], { type: 'language' }).of(code))); } catch (e) {}
      }
      const alt = [...names].filter(Boolean).map(esc).join('|');
      hintCache.set(code, new RegExp(`(^|[^\\p{L}])(${alt})([^\\p{L}]|$)`, 'u'));
    }
    return hintCache.get(code);
  }
  const hintIs = (hint, code) => hintRe(code).test(fold(hint));

  // Detect the text's language with Chrome's built-in language detector (runs on device, nothing is sent).
  // Result: a language code, or 'und' when unsure.
  function detectLang(cues) {
    const sample = cues.slice(0, 150).map((c) => c.text).join('\n').slice(0, 6000);
    return new Promise((resolve) => {
      try {
        chrome.i18n.detectLanguage(sample, (r) => {
          void chrome.runtime.lastError;
          const top = r && r.languages && r.languages[0];
          resolve(top && (r.isReliable || top.percentage >= 80) ? baseLang(top.language) : 'und');
        });
      } catch (e) { resolve('und'); }
    });
  }

  // The player's own subtitle tracks: srclang first, then content, then label.
  const trackLangs = new WeakMap();
  function trackIs(t, code) {
    const tl = baseLang(t.language);
    if (tl) return tl === code;
    let d = trackLangs.get(t);
    if (d === undefined && t.cues && t.cues.length >= 3) {
      trackLangs.set(t, (d = null));
      detectLang(Array.from(t.cues).map((c) => ({ text: clean(c.text) }))).then((l) => trackLangs.set(t, l));
    }
    if (d && d !== 'und') return d === code;
    return hintIs(t.label, code);
  }
  // Downloaded subtitle files (lang === null: detection in progress).
  const srcIs = (s, code) => (s.lang && s.lang !== 'und' ? s.lang === code : s.lang === 'und' && hintIs(s.hint, code));

  const isThumbs = (cues) => cues.slice(0, 5).every((c) => /\.(jpe?g|png|webp)|#xywh=/i.test(c.text));

  // ---------------- settings ----------------
  function safe(fn) {
    try { return fn(); } catch (e) { contextAlive = false; }
  }
  safe(() => {
    chrome.storage.sync.get(DEFAULTS, (s) => { settings = { ...DEFAULTS, ...s }; });
    chrome.storage.local.get('manualSub', (r) => setManual(r.manualSub));
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'sync') {
        for (const k in ch) settings[k] = ch[k].newValue ?? DEFAULTS[k];
        if (ch.target) { tcache.clear(); tqueue.length = 0; } // translations into the old language are no longer valid
        if (video) toast(describeSettings(ch));
      }
      if (area === 'local' && ch.manualSub) setManual(ch.manualSub.newValue);
    });
  });

  function setManual(m) {
    manual = m && m.text ? { name: m.name, cues: parseSubs(m.text) } : null;
  }

  function describeSettings(ch) {
    if (ch.enabled) return M(settings.enabled ? 'toastOn' : 'toastOff', langName(target()));
    if (ch.target) return M('toastTarget', langName(target()));
    if (ch.pos) return M('toastPos', String(settings.pos));
    if (ch.size) return M('toastSize', String(settings.size));
    if (ch.offset) return M('toastOffset', (settings.offset > 0 ? '+' : '') + (+settings.offset).toFixed(2));
    return '';
  }

  function saveSetting(k, v) {
    settings[k] = v;
    safe(() => chrome.storage.sync.set({ [k]: v }));
  }

  // ---------------- subtitle sources ----------------
  // meta: { label, lang, group }. lang: the language the site reports (Prime Video / Netflix list), otherwise
  // detected from the content. group: id of the film/episode the file belongs to (Netflix).
  function addSource(url, text, origin, meta) {
    const { label, lang, group, auto } = meta || {};
    const old = sources.get(url);
    if (old && old.cues.length) { old.time = Date.now(); return; }
    const cues = parseSubs(text);
    if (cues.length < 3 || isThumbs(cues)) return;
    const src = { url, label: label || '', hint: url + ' ' + (label || ''), cues, lang: baseLang(lang) || null,
      group: group || null, auto: !!auto, origin, time: Date.now() };
    sources.set(url, src);
    if (!src.lang) detectLang(cues).then((l) => { if (!src.lang) src.lang = l; });
  }

  async function fetchText(url) {
    try {
      const r = await fetch(url, { credentials: 'include' });
      if (r.ok) return await r.text();
    } catch (e) {}
    return new Promise((resolve) => {
      safe(() => chrome.runtime.sendMessage({ type: 'fetch', url }, (res) => {
        void chrome.runtime.lastError;
        resolve(res && res.ok ? res.text : null);
      }));
    });
  }

  // Netflix also sends the lists for the next episode and trailers in advance: use only the playing title's.
  // The playing title is /watch/<id> in the URL or data-videoid on the page; if neither matches an id in the
  // list (the site has changed), fall back to the old behaviour and use them all.
  const groups = new Set();
  function curGroup() {
    if (!groups.size) return null;
    const el = document.querySelector('[data-videoid]');
    const ids = [(location.pathname.match(/\/watch\/(\d+)/) || [])[1], el && el.dataset.videoid];
    return ids.find((id) => id && groups.has(id)) || null;
  }
  const groupOk = (g, c = curGroup()) => !g || !c || g === c;
  const pool = () => { const c = curGroup(); return [...sources.values()].filter((s) => groupOk(s.group, c)); };

  // Tracks whose language is known in advance (e.g. Prime Video's list of 30+ languages) are downloaded
  // only when they are in the target language; when the target changes, fetchLazy() downloads the new ones.
  const lazy = new Map(); // url -> meta
  function queueUrl(url, meta) {
    meta = meta || {};
    if (!url) return;
    if (seenUrls.has(url)) {
      const s = sources.get(url); // the player already downloaded this file: take its language from the list
      if (s && meta.lang && (!s.lang || s.lang === 'und')) { s.lang = baseLang(meta.lang); s.label ||= meta.label || ''; }
      if (s && meta.group && !s.group) s.group = meta.group;
      return;
    }
    if ((meta.lang && baseLang(meta.lang) !== target()) || !groupOk(meta.group)) { lazy.set(url, meta); return; }
    seenUrls.add(url);
    lazy.delete(url);
    fetchText(url).then((t) => { if (t) addSource(url, t, 'scan', meta); });
  }
  function fetchLazy() {
    const c = curGroup();
    for (const [url, m] of lazy) if ((!m.lang || baseLang(m.lang) === target()) && groupOk(m.group, c)) queueUrl(url, m);
  }

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.__dualsub !== true) return;
    if (d.kind === 'sub') {
      const lz = lazy.get(d.url); // if the list gives this file's language, use it
      seenUrls.add(d.url); lazy.delete(d.url);
      addSource(d.url, d.text, 'network', lz);
    } else if (d.kind === 'track') {
      const group = d.group ? String(d.group) : null;
      if (group) groups.add(group);
      queueUrl(d.url, { label: d.label, lang: d.lang, group, auto: !!d.auto });
    }
  });

  const URL_RE = /((?:https?:)?\/\/[^\s"'<>()\\]+?|\/[^\s"'<>()\\/][^\s"'<>()\\]*?)\.(?:vtt|srt|dfxp|ttml2?)(?:\?[^\s"'<>()\\]*)?(?=["'\s<>)\\,]|$)/gi;
  function scanPage() {
    if (!document.documentElement) return;
    for (const tr of document.querySelectorAll('track[src]')) {
      if (/^(subtitles|captions|)$/i.test(tr.kind || '')) queueUrl(tr.src, { label: (tr.label || '') + ' ' + (tr.srclang || '') });
    }
    let html = '';
    for (const s of document.scripts) if (!s.src) html += s.textContent + '\n';
    html += document.documentElement.outerHTML.slice(0, 2e6);
    html = html.replace(/\\\//g, '/').replace(/\\u002F/gi, '/');
    for (const m of html.matchAll(URL_RE)) {
      try {
        const url = new URL(m[0], location.href).href;
        if (/thumb|sprite|preview/i.test(url)) continue;
        const ctx = html.slice(Math.max(0, m.index - 120), m.index + m[0].length + 120);
        const label = (ctx.match(/label["']?\s*[:=]\s*["']([^"']{1,40})/i) || [])[1] || '';
        queueUrl(url, { label });
      } catch (e) {}
    }
  }

  // ---------------- video ----------------
  function findVideos(root, out) {
    for (const v of root.querySelectorAll('video')) out.push(v);
    if (out.length) return out;
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) findVideos(el.shadowRoot, out);
    return out;
  }
  function pickVideo() {
    if (!document.documentElement) return null;
    let best = null, bestArea = 0;
    for (const v of findVideos(document, [])) {
      const r = v.getBoundingClientRect();
      const a = r.width * r.height;
      if (a > bestArea) { best = v; bestArea = a; }
    }
    return bestArea > 40000 ? best : null;
  }

  // Scan the video's own <track> elements (download their files to find the one in the target language).
  function scanVideoTracks(v) {
    for (const tr of v.querySelectorAll('track[src]')) queueUrl(tr.src, { label: (tr.label || '') + ' ' + (tr.srclang || '') });
  }

  // Subtitles drawn in the DOM (common players) — last resort.
  const CAPTION_SEL = [
    '.jw-text-track-container', '.jw-captions', '.plyr__captions', '.vjs-text-track-display',
    '.art-subtitle', '.vds-captions', '[data-media-captions]', '.media-captions', '.fp-captions',
    '.shaka-text-container', '.dplayer-subtitle', '.clappr-subtitle', '.mejs__captions-layer',
    '.atvwebplayersdk-captions-text', '.player-timedtext', // Prime Video, Netflix
  ].join(',');
  // Prime Video draws each line in its own element: take all matches (nested ones only once).
  function domCaption() {
    const els = [...document.querySelectorAll(CAPTION_SEL)].filter((el) => !el.closest('#__dualsub'));
    const top = els.filter((el) => !els.some((o) => o !== el && o.contains(el)));
    return clean(top.map((el) => el.innerText || '').join('\n'));
  }

  // ---------------- translation ----------------
  function translated(text) {
    const key = text.replace(/\n/g, ' ');
    if (tcache.has(key)) return tcache.get(key);
    enqueue(key);
    return null;
  }
  function enqueue(key) {
    if (tcache.has(key)) return;
    tcache.set(key, null);
    tqueue.push(key);
  }
  // After a failed request the wait starts at 5 s and doubles each time (up to 5 min).
  // blocked: Google is temporarily refusing requests (429); a notice is shown once and the popup shows the wait.
  let busy = false, retryAt = 0, fails = 0, blocked = false;
  function pump() {
    if (busy || !tqueue.length || !contextAlive || Date.now() < retryAt) return;
    const batch = [];
    let len = 0;
    while (tqueue.length && batch.length < 30 && len < 2500) {
      const k = tqueue.shift();
      batch.push(k); len += k.length;
    }
    busy = true;
    const tl = settings.target || 'en';
    safe(() => chrome.runtime.sendMessage({ type: 'translate', texts: batch, tl }, (res) => {
      void chrome.runtime.lastError;
      busy = false;
      if (tl !== (settings.target || 'en')) return; // the target language changed meanwhile, drop the result
      if (res && res.ok) {
        batch.forEach((k, i) => { if (res.out[i]) tcache.set(k, res.out[i]); else tcache.delete(k); });
        fails = 0; blocked = false;
        return;
      }
      batch.forEach((k) => tcache.delete(k));
      fails++;
      retryAt = Date.now() + Math.min(5000 * 2 ** (fails - 1), 5 * 60000);
      const rate = !!(res && res.rate);
      if (rate && !blocked) toast(M('toastBlocked'));
      blocked = rate;
    }));
    if (!contextAlive) busy = false;
  }
  function prefetch(cues, t) {
    let n = 0;
    for (const c of cues) {
      if (c.end < t) continue;
      if (c.start > t + 90 || n > 60) break;
      enqueue(c.text.replace(/\n/g, ' '));
      n++;
    }
  }

  // ---------------- what to show? ----------------
  function resolveText(v) {
    const t = v.currentTime;
    const mode = settings.mode;
    lastKind = null;

    if (manual && manual.cues.length && mode !== 'translate') {
      lastStatus = M('stFile', manual.name);
      lastKind = 'file';
      return cuesAt(manual.cues, t + (+settings.offset || 0)).join('\n');
    }
    if (mode === 'file') { lastStatus = M('stFileMissing'); return ''; }

    const T = target(), TN = langName(T), TC = String(settings.target || T).toUpperCase();
    const isT = (x) => trackIs(x, T);
    const tracks = Array.from(v.textTracks || []).filter((x) => /subtitles|captions/.test(x.kind));
    // Is the player already showing the target language? Compare the on-screen subtitle with target-language files.
    const norm = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const shown = norm(domCaption());
    const P = pool(); // sources that belong to the playing title
    const tNow = P.filter((s) => srcIs(s, T)).flatMap((s) => cuesAt(s.cues, t)).map(norm).filter(Boolean);
    const playerShowsT = tracks.some((x) => x.mode === 'showing' && isT(x)) ||
      (!!shown && tNow.some((c) => shown.includes(c) || c.includes(shown)));
    if (playerShowsT) { lastStatus = M('stPlayerTarget', TN); return ''; }

    // 1) Original subtitle in the target language
    if (mode === 'auto') {
      const native = tracks.find((x) => isT(x) && x.mode !== 'disabled' && x.cues && x.cues.length);
      if (native) {
        lastStatus = M('stOrigPlayer', TN);
        lastKind = 'orig';
        return Array.from(native.activeCues || []).map((c) => clean(c.text)).join('\n');
      }
      const tSrc = P.filter((s) => srcIs(s, T)).sort((a, b) => b.time - a.time)[0];
      if (tSrc) {
        lastStatus = M('stOrigSource', [TN, tSrc.label || shortUrl(tSrc.url)]);
        lastKind = tSrc.auto ? 'auto' : 'orig';
        return cuesAt(tSrc.cues, t).join('\n');
      }
    }

    // 2) Translate the current subtitle into the target language
    let srcTexts = null, allCues = null;
    const active = tracks.find((x) => x.mode === 'showing' && !isT(x)) ||
      tracks.find((x) => x.mode === 'hidden' && !isT(x) && x.cues && x.cues.length);
    if (active && active.cues && active.cues.length) {
      srcTexts = Array.from(active.activeCues || []).map((c) => clean(c.text)).filter(Boolean);
      allCues = Array.from(active.cues).map((c) => ({ start: c.startTime, end: c.endTime, text: clean(c.text) }));
      lastStatus = M('stTrPlayer', TC);
    } else {
      const src = P.filter((s) => s.lang && !srcIs(s, T)).sort((a, b) => b.time - a.time)[0];
      if (src) {
        srcTexts = cuesAt(src.cues, t);
        allCues = src.cues;
        lastStatus = M('stTrSource', [src.label || shortUrl(src.url), TC]);
      } else {
        const d = domCaption();
        if (d) { srcTexts = [d]; lastStatus = M('stTrDom', TC); }
        else lastStatus = M('stNone');
      }
    }
    if (allCues) prefetch(allCues, t);
    if (!srcTexts || !srcTexts.length) return '';
    lastKind = 'tr';
    const out = srcTexts.map(translated);
    if (out.some((x) => x == null)) {
      if (blocked && retryAt > Date.now()) lastStatus = M('stBlocked', String(Math.ceil((retryAt - Date.now()) / 1000)));
      return '';
    }
    return out.join('\n');
  }

  const shortUrl = (u) => decodeURIComponent(u.split('?')[0].split('/').pop() || u).slice(0, 40);

  // ---------------- rendering ----------------
  function ensureOverlay() {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = '__dualsub';
      overlay.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;' +
        'transform:translate(-50%,-100%);text-align:center;';
      textEl = document.createElement('div');
      textEl.style.cssText = 'position:relative;display:inline-block;white-space:pre-line;line-height:1.25;padding:.1em .45em;' +
        'border-radius:.25em;font-family:Arial,Helvetica,sans-serif;font-weight:600;' +
        'text-shadow:0 0 3px #000,0 0 3px #000,1px 1px 2px #000;';
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:absolute;left:50%;bottom:100%;transform:translateX(-50%);margin-bottom:.6em;' +
        'font:600 14px Arial,sans-serif;color:#fff;background:rgba(0,0,0,.75);padding:4px 10px;border-radius:6px;' +
        'white-space:nowrap;display:none;';
      badgeEl = document.createElement('span');
      badgeEl.style.cssText = 'position:absolute;left:0;bottom:100%;margin-bottom:.2em;display:none;white-space:nowrap;' +
        'font:700 max(10px,.36em)/1.3 Arial,Helvetica,sans-serif;letter-spacing:.03em;padding:.1em .45em;' +
        'border-radius:.35em;background:rgba(0,0,0,.65);text-shadow:none;';
      lineEl = document.createElement('span');
      textEl.append(badgeEl, lineEl);
      overlay.append(toastEl, textEl);
    }
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    const host = fs && fs !== video && fs.contains(video) ? fs : document.body || document.documentElement;
    if (overlay.parentNode !== host) host.appendChild(overlay);
  }

  function toast(msg) {
    if (!msg || !toastEl) return;
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    overlay.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.display = 'none'; }, 1500);
  }

  const BADGE = { // kind -> [message key, color]
    orig: ['badgeOrig', '#6ee7a0'], auto: ['badgeAuto', '#ffb36b'], tr: ['badgeTr', '#8ab4f8'], file: ['badgeFile', '#d6d8e2'],
  };
  function render(text) {
    ensureOverlay();
    const r = video.getBoundingClientRect();
    const toastOn = toastEl.style.display === 'block';
    if ((!text && !toastOn) || r.width < 50) { overlay.style.display = 'none'; return; }
    overlay.style.display = 'block';
    overlay.style.left = r.left + r.width / 2 + 'px';
    overlay.style.top = r.bottom - (r.height * settings.pos) / 100 + 'px';
    overlay.style.width = r.width * 0.92 + 'px';
    textEl.style.fontSize = Math.max(12, (r.height * settings.size) / 100) + 'px';
    textEl.style.color = settings.color;
    textEl.style.background = settings.bg ? 'rgba(0,0,0,.45)' : 'transparent';
    textEl.style.visibility = text ? 'visible' : 'hidden';
    if (lineEl.textContent !== (text || ' ')) lineEl.textContent = text || ' ';
    const kind = text && settings.badge ? lastKind : null;
    const label = kind ? M(BADGE[kind][0]) : '';
    if (badgeEl.textContent !== label) badgeEl.textContent = label;
    if (kind) badgeEl.style.color = BADGE[kind][1];
    badgeEl.style.display = kind ? 'inline-block' : 'none';
  }

  // ---------------- main loop ----------------
  let tickN = 0, scanN = 0;
  function tick() {
    if (!contextAlive) { if (overlay) overlay.remove(); clearInterval(loop); return; }
    tickN++;
    if (tickN % 7 === 1 || !video || !video.isConnected) {
      const v = pickVideo();
      if (v !== video) { video = v; if (v) scanVideoTracks(v); }
    }
    if (!video) { if (overlay) overlay.style.display = 'none'; lastStatus = M('stNoVideo'); return; }
    if (scanN < 20 && tickN % 20 === 5) { scanN++; scanPage(); } // keep scanning for ~60 s after the video is found
    if (lazy.size && tickN % 7 === 3) fetchLazy();
    let text = '';
    if (settings.enabled) text = resolveText(video);
    else lastStatus = M('stOff');
    pump();
    render(text);
  }
  const loop = setInterval(tick, 150);

  // ---------------- shortcuts ----------------
  window.addEventListener('keydown', (e) => {
    if (!video || !e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    let handled = true;
    if (k === 's') saveSetting('enabled', !settings.enabled);
    else if (e.key === 'ArrowUp') saveSetting('pos', Math.min(90, settings.pos + 2));
    else if (e.key === 'ArrowDown') saveSetting('pos', Math.max(2, settings.pos - 2));
    else if (k === 'x') saveSetting('offset', Math.round((settings.offset + 0.25) * 100) / 100);
    else if (k === 'z') saveSetting('offset', Math.round((settings.offset - 0.25) * 100) / 100);
    else if (e.key === '+' || e.key === '=') saveSetting('size', Math.min(10, +(settings.size + 0.3).toFixed(1)));
    else if (e.key === '-') saveSetting('size', Math.max(1.5, +(settings.size - 0.3).toFixed(1)));
    else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ---------------- popup status query ----------------
  safe(() => chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'status' && video) {
      sendResponse({
        status: lastStatus,
        sources: pool().map((s) => ({ name: s.label || shortUrl(s.url), lang: s.lang, n: s.cues.length })),
      });
    }
    return false;
  }));
})();
