// Dual Subtitles — content script (runs in every frame, including player iframes).
(() => {
  if (window.__dualsubContent) return;
  window.__dualsubContent = true;

  const DEFAULTS = { enabled: true, mode: 'auto', size: 4.2, pos: 22, offset: 0, color: '#ffe066', bg: true };
  let settings = { ...DEFAULTS };
  let manual = null; // { name, cues }
  const sources = new Map(); // url -> { url, label, cues, lang, origin, time }
  const seenUrls = new Set();
  const tcache = new Map(); // kaynak metin -> İngilizce (null = istek bekliyor)
  const tqueue = [];
  let video = null;
  let overlay = null, textEl = null, toastEl = null, toastTimer = 0;
  const M = (k, sub) => { try { return chrome.i18n.getMessage(k, sub) || k; } catch (e) { return k; } };
  let lastStatus = M('stNoVideo');
  let contextAlive = true;

  // ---------------- yardımcılar ----------------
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

  function parseSubs(text) {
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

  const EN_HINT = /(^|[^a-z])(en|eng|english|ingilizce|i̇ngilizce)([^a-z]|$)/i;
  function detectLang(cues, hint) {
    const sample = cues.slice(0, 200).map((c) => c.text).join(' ');
    // English text is almost entirely ASCII; accented letters / other scripts suggest another language.
    const trChars = (sample.match(/[^\x00-\x7F\u2018-\u201F\u2026\u2013\u2014\u266A\u266B\u00A0]/g) || []).length;
    const enWords = (sample.match(/\b(the|you|and|is|to|it|what|that|i'm|don't)\b/gi) || []).length;
    const words = sample.split(/\s+/).length || 1;
    if (trChars / words < 0.02 && enWords / words > 0.06) return 'en';
    if (trChars / words < 0.02 && EN_HINT.test(hint || '')) return 'en';
    return 'other';
  }

  const isThumbs = (cues) => cues.slice(0, 5).every((c) => /\.(jpe?g|png|webp)|#xywh=/i.test(c.text));

  // ---------------- ayarlar ----------------
  function safe(fn) {
    try { return fn(); } catch (e) { contextAlive = false; }
  }
  safe(() => {
    chrome.storage.sync.get(DEFAULTS, (s) => { settings = { ...DEFAULTS, ...s }; });
    chrome.storage.local.get('manualSub', (r) => setManual(r.manualSub));
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'sync') {
        for (const k in ch) settings[k] = ch[k].newValue ?? DEFAULTS[k];
        if (video) toast(describeSettings(ch));
      }
      if (area === 'local' && ch.manualSub) setManual(ch.manualSub.newValue);
    });
  });

  function setManual(m) {
    manual = m && m.text ? { name: m.name, cues: parseSubs(m.text) } : null;
  }

  function describeSettings(ch) {
    if (ch.enabled) return settings.enabled ? M('toastOn') : M('toastOff');
    if (ch.pos) return M('toastPos', String(settings.pos));
    if (ch.size) return M('toastSize', String(settings.size));
    if (ch.offset) return M('toastOffset', (settings.offset > 0 ? '+' : '') + (+settings.offset).toFixed(2));
    return '';
  }

  function saveSetting(k, v) {
    settings[k] = v;
    safe(() => chrome.storage.sync.set({ [k]: v }));
  }

  // ---------------- altyazı kaynakları ----------------
  function addSource(url, text, origin, label) {
    const old = sources.get(url);
    if (old && old.cues.length) { old.time = Date.now(); return; }
    const cues = parseSubs(text);
    if (cues.length < 3 || isThumbs(cues)) return;
    const lang = detectLang(cues, url + ' ' + (label || ''));
    sources.set(url, { url, label: label || '', cues, lang, origin, time: Date.now() });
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

  function queueUrl(url, label) {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    fetchText(url).then((t) => { if (t) addSource(url, t, 'scan', label); });
  }

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.__dualsub !== true) return;
    if (d.kind === 'sub') { seenUrls.add(d.url); addSource(d.url, d.text, 'network'); }
    else if (d.kind === 'track') queueUrl(d.url, d.label);
  });

  const URL_RE = /((?:https?:)?\/\/[^\s"'<>()\\]+?|\/[^\s"'<>()\\/][^\s"'<>()\\]*?)\.(?:vtt|srt)(?:\?[^\s"'<>()\\]*)?(?=["'\s<>)\\,]|$)/gi;
  function scanPage() {
    if (!document.documentElement) return;
    for (const tr of document.querySelectorAll('track[src]')) {
      if (/^(subtitles|captions|)$/i.test(tr.kind || '')) queueUrl(tr.src, (tr.label || '') + ' ' + (tr.srclang || ''));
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
        queueUrl(url, label);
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

  // Videonun kendi <track> etiketlerini tara (İngilizce varsa dosyasını indir).
  function scanVideoTracks(v) {
    for (const tr of v.querySelectorAll('track[src]')) queueUrl(tr.src, (tr.label || '') + ' ' + (tr.srclang || ''));
  }

  const isEnTrack = (t) => /^en/i.test(t.language || '') || EN_HINT.test(t.label || '');

  // DOM'da çizilen altyazı (yaygın oynatıcılar) — son çare.
  const CAPTION_SEL = [
    '.jw-text-track-container', '.jw-captions', '.plyr__captions', '.vjs-text-track-display',
    '.art-subtitle', '.vds-captions', '[data-media-captions]', '.media-captions', '.fp-captions',
    '.shaka-text-container', '.dplayer-subtitle', '.clappr-subtitle', '.mejs__captions-layer',
  ].join(',');
  function domCaption() {
    const el = document.querySelector(CAPTION_SEL);
    if (!el || el.closest('#__dualsub')) return '';
    return clean(el.innerText || '');
  }

  // ---------------- çeviri ----------------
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
  let busy = false, retryAt = 0;
  function pump() {
    if (busy || !tqueue.length || !contextAlive || Date.now() < retryAt) return;
    const batch = [];
    let len = 0;
    while (tqueue.length && batch.length < 30 && len < 2500) {
      const k = tqueue.shift();
      batch.push(k); len += k.length;
    }
    busy = true;
    safe(() => chrome.runtime.sendMessage({ type: 'translate', texts: batch }, (res) => {
      void chrome.runtime.lastError;
      busy = false;
      if (res && res.ok) batch.forEach((k, i) => { if (res.out[i]) tcache.set(k, res.out[i]); else tcache.delete(k); });
      else { batch.forEach((k) => tcache.delete(k)); retryAt = Date.now() + 5000; } // 5 sn sonra tekrar dene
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

  // ---------------- ne gösterilecek? ----------------
  function resolveText(v) {
    const t = v.currentTime;
    const mode = settings.mode;

    if (manual && manual.cues.length && mode !== 'translate') {
      lastStatus = M('stFile', manual.name);
      return cuesAt(manual.cues, t + (+settings.offset || 0)).join('\n');
    }
    if (mode === 'file') { lastStatus = M('stFileMissing'); return ''; }

    const tracks = Array.from(v.textTracks || []).filter((x) => /subtitles|captions/.test(x.kind));
    // Oynatıcı şu an İngilizce mi gösteriyor? Ekrandaki altyazıyı İngilizce dosyalarla karşılaştır.
    const norm = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const shown = norm(domCaption());
    const enNow = [...sources.values()].filter((s) => s.lang === 'en').flatMap((s) => cuesAt(s.cues, t)).map(norm).filter(Boolean);
    const playerShowsEn = tracks.some((x) => x.mode === 'showing' && isEnTrack(x)) ||
      (!!shown && enNow.some((c) => shown.includes(c) || c.includes(shown)));
    if (playerShowsEn) { lastStatus = M('stPlayerEn'); return ''; }

    // 1) Orijinal İngilizce altyazı
    if (mode === 'auto') {
      const enNative = tracks.find((x) => isEnTrack(x) && x.mode !== 'disabled' && x.cues && x.cues.length);
      if (enNative) {
        lastStatus = M('stEnPlayer');
        return Array.from(enNative.activeCues || []).map((c) => clean(c.text)).join('\n');
      }
      const enSrc = [...sources.values()].filter((s) => s.lang === 'en').sort((a, b) => b.time - a.time)[0];
      if (enSrc) {
        lastStatus = M('stEnSource', enSrc.label || shortUrl(enSrc.url));
        return cuesAt(enSrc.cues, t).join('\n');
      }
    }

    // 2) Mevcut altyazıyı çevir
    let srcTexts = null, allCues = null;
    const active = tracks.find((x) => x.mode === 'showing' && !isEnTrack(x)) ||
      tracks.find((x) => x.mode === 'hidden' && !isEnTrack(x) && x.cues && x.cues.length);
    if (active && active.cues && active.cues.length) {
      srcTexts = Array.from(active.activeCues || []).map((c) => clean(c.text)).filter(Boolean);
      allCues = Array.from(active.cues).map((c) => ({ start: c.startTime, end: c.endTime, text: clean(c.text) }));
      lastStatus = M('stTrPlayer');
    } else {
      const src = [...sources.values()].filter((s) => s.lang !== 'en').sort((a, b) => b.time - a.time)[0];
      if (src) {
        srcTexts = cuesAt(src.cues, t);
        allCues = src.cues;
        lastStatus = M('stTrSource', src.label || shortUrl(src.url));
      } else {
        const d = domCaption();
        if (d) { srcTexts = [d]; lastStatus = M('stTrDom'); }
        else lastStatus = M('stNone');
      }
    }
    if (allCues) prefetch(allCues, t);
    if (!srcTexts || !srcTexts.length) return '';
    const out = srcTexts.map(translated);
    return out.some((x) => x == null) ? '' : out.join('\n');
  }

  const shortUrl = (u) => decodeURIComponent(u.split('?')[0].split('/').pop() || u).slice(0, 40);

  // ---------------- çizim ----------------
  function ensureOverlay() {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = '__dualsub';
      overlay.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;' +
        'transform:translate(-50%,-100%);text-align:center;';
      textEl = document.createElement('div');
      textEl.style.cssText = 'display:inline-block;white-space:pre-line;line-height:1.25;padding:.1em .45em;' +
        'border-radius:.25em;font-family:Arial,Helvetica,sans-serif;font-weight:600;' +
        'text-shadow:0 0 3px #000,0 0 3px #000,1px 1px 2px #000;';
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:absolute;left:50%;bottom:100%;transform:translateX(-50%);margin-bottom:.6em;' +
        'font:600 14px Arial,sans-serif;color:#fff;background:rgba(0,0,0,.75);padding:4px 10px;border-radius:6px;' +
        'white-space:nowrap;display:none;';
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
    if (textEl.textContent !== (text || ' ')) textEl.textContent = text || ' ';
  }

  // ---------------- döngü ----------------
  let tickN = 0, scanN = 0;
  function tick() {
    if (!contextAlive) { if (overlay) overlay.remove(); clearInterval(loop); return; }
    tickN++;
    if (tickN % 7 === 1 || !video || !video.isConnected) {
      const v = pickVideo();
      if (v !== video) { video = v; if (v) scanVideoTracks(v); }
    }
    if (!video) { if (overlay) overlay.style.display = 'none'; lastStatus = M('stNoVideo'); return; }
    if (scanN < 20 && tickN % 20 === 5) { scanN++; scanPage(); } // video bulunduktan sonra ~60 sn tara
    let text = '';
    if (settings.enabled) text = resolveText(video);
    else lastStatus = M('stOff');
    pump();
    render(text);
  }
  const loop = setInterval(tick, 150);

  // ---------------- kısayollar ----------------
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

  // ---------------- popup durum sorgusu ----------------
  safe(() => chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'status' && video) {
      sendResponse({
        status: lastStatus,
        sources: [...sources.values()].map((s) => ({ name: s.label || shortUrl(s.url), lang: s.lang, n: s.cues.length })),
      });
    }
    return false;
  }));
})();
