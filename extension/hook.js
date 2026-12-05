// Runs in the page context (MAIN world): captures the subtitle files the player
// downloads and passes them to the content script (content.js).
(() => {
  if (window.__dualsubHooked) return;
  window.__dualsubHooked = true;

  // TTML / DFXP: the XML subtitle format used by Prime Video, Netflix and many large platforms.
  const SUB_URL = /\.(vtt|srt|dfxp|ttml2?)(\?|#|$)|altyazi|subtitle|caption|timedtext/i;
  const SUB_CT = /vtt|srt|subrip|ttml|dfxp/i;
  const looksLikeSub = (t) =>
    typeof t === 'string' &&
    (/^﻿?\s*WEBVTT/.test(t) ||
      /^﻿?\s*\d+\s*\r?\n\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(t) ||
      /^﻿?\s*(<\?xml[\s\S]*?\?>\s*)?(<!--[\s\S]*?-->\s*)*<([\w-]+:)?tt[\s>]/.test(t));
  const post = (msg) => {
    try { window.postMessage(Object.assign({ __dualsub: true }, msg), '*'); } catch (e) {}
  };

  // --- Prime Video: subtitle list in the playback resources response (all languages) ---
  // The player downloads only the selected language's file; the other languages' URLs are in this response.
  const PV_RES = /\/Get(Vod)?PlaybackResources\b/;
  const PV_PREF = { subtitle: 0, sdh: 1, subtitlemachinegenerated: 2 };
  function primeTracks(data) {
    try {
      const r = (data && data.timedTextUrls && data.timedTextUrls.result) || data || {};
      const best = new Map(); // language -> best track (normal > SDH > machine-generated)
      for (const s of r.subtitleUrls || []) {
        const rank = PV_PREF[String(s && s.type).toLowerCase()];
        if (!s || !s.url || !s.languageCode || rank === undefined) continue;
        const lang = String(s.languageCode).toLowerCase();
        const cur = best.get(lang);
        if (!cur || rank < cur.rank) best.set(lang, { s, rank });
      }
      for (const [lang, { s, rank }] of best) {
        post({ kind: 'track', url: new URL(s.url, location.href).href, lang, auto: rank === 2, // machine-generated
          label: s.displayName || (rank ? `${lang} ${s.type}` : lang) });
      }
    } catch (e) {}
  }

  // --- Netflix: the subtitle list arrives inside an encrypted (MSL) manifest and cannot be read from the request.
  // When the player decrypts it and opens it with JSON.parse, the result is only read; nothing is changed.
  const NF_FMT = ['webvtt-lssdh-ios8', 'dfxp-ls-sdh', 'simplesdh', 'imsc1.1']; // text formats (nflx-cmisc is images)
  function netflixTracks(v) {
    const r = v.result && typeof v.result === 'object' ? v.result : v;
    if (r.movieId == null) return;
    const list = r.timedtexttracks || r.textTracks;
    if (!Array.isArray(list)) return;
    const best = new Map(); // language -> best track (subtitles > closed captions [CC])
    for (const t of list) {
      if (!t || t.isNoneTrack || t.isForcedNarrative || !t.language) continue;
      const dl = t.ttDownloadables || t.downloadables || {};
      let url = null;
      for (const f of NF_FMT) {
        const d = dl[f];
        const u = d && ((Array.isArray(d.urls) && d.urls[0] && (d.urls[0].url || d.urls[0])) ||
          (d.downloadUrls && Object.values(d.downloadUrls)[0]));
        if (typeof u === 'string') { url = u; break; }
      }
      if (!url) continue; // this track has no URL or is image-only
      const rank = t.rawTrackType === 'closedcaptions' ? 1 : 0;
      const lang = String(t.language).toLowerCase();
      const cur = best.get(lang);
      if (!cur || rank < cur.rank) best.set(lang, { url, rank, label: t.languageDescription || t.language });
    }
    for (const [lang, x] of best) {
      post({ kind: 'track', url: new URL(x.url, location.href).href, lang,
        label: x.label + (x.rank ? ' [CC]' : ''), group: String(r.movieId) });
    }
  }
  if (/(^|\.)netflix\.com$/.test(location.hostname)) {
    const origParse = JSON.parse;
    JSON.parse = function (text, reviver) {
      const v = origParse.apply(this, arguments);
      try { if (v && typeof v === 'object') netflixTracks(v); } catch (e) {}
      return v;
    };
  }

  // --- fetch ---
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input) {
      const p = origFetch.apply(this, arguments);
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || String(input);
        p.then((res) => {
          try {
            const ct = res.headers.get('content-type') || '';
            if (PV_RES.test(url)) {
              res.clone().json().then(primeTracks).catch(() => {});
            } else if (SUB_URL.test(url) || SUB_CT.test(ct)) {
              res.clone().text().then((t) => {
                if (looksLikeSub(t)) post({ kind: 'sub', url: res.url || url, text: t });
              }).catch(() => {});
            }
          } catch (e) {}
        }).catch(() => {});
      } catch (e) {}
      return p;
    };
  }

  // --- XMLHttpRequest ---
  const XO = XMLHttpRequest.prototype.open;
  const XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    try { this.__dsUrl = String(url); } catch (e) {}
    return XO.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    try {
      this.addEventListener('load', () => {
        try {
          const url = this.responseURL || this.__dsUrl || '';
          if (PV_RES.test(url)) {
            const r = this.responseType === 'json' ? this.response
              : this.responseType === '' || this.responseType === 'text' ? JSON.parse(this.responseText) : null;
            if (r) primeTracks(r);
            return;
          }
          const ct = this.getResponseHeader('content-type') || '';
          if (!SUB_URL.test(url) && !SUB_CT.test(ct)) return;
          let t = null;
          if (this.responseType === '' || this.responseType === 'text') t = this.responseText;
          else if (this.responseType === 'arraybuffer' && this.response) t = new TextDecoder().decode(this.response);
          if (t && looksLikeSub(t)) post({ kind: 'sub', url, text: t });
        } catch (e) {}
      });
    } catch (e) {}
    return XS.apply(this, arguments);
  };

  // --- Subtitle list in the JW Player config (all languages) ---
  let n = 0;
  const iv = setInterval(() => {
    if (++n > 40) clearInterval(iv);
    try {
      const jw = typeof window.jwplayer === 'function' && window.jwplayer();
      const item = jw && jw.getPlaylistItem && jw.getPlaylistItem();
      const tracks = (item && item.tracks) || [];
      for (const t of tracks) {
        if (!t || !t.file) continue;
        const kind = (t.kind || 'captions').toLowerCase();
        if (kind !== 'captions' && kind !== 'subtitles') continue;
        post({ kind: 'track', url: new URL(t.file, location.href).href, label: t.label || '' });
      }
    } catch (e) {}
  }, 1000);
})();
