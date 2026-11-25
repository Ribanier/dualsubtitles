// Sayfa bağlamında (MAIN world) çalışır: oynatıcının indirdiği altyazı
// dosyalarını yakalar ve içerik betiğine (content.js) iletir.
(() => {
  if (window.__dualsubHooked) return;
  window.__dualsubHooked = true;

  const SUB_URL = /\.(vtt|srt)(\?|#|$)|altyazi|subtitle|caption/i;
  const SUB_CT = /vtt|srt|subrip/i;
  const looksLikeSub = (t) =>
    typeof t === 'string' &&
    (/^﻿?\s*WEBVTT/.test(t) ||
      /^﻿?\s*\d+\s*\r?\n\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(t));
  const post = (msg) => {
    try { window.postMessage(Object.assign({ __dualsub: true }, msg), '*'); } catch (e) {}
  };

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
            if (SUB_URL.test(url) || SUB_CT.test(ct)) {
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

  // --- JW Player yapılandırmasındaki altyazı listesi (tüm diller) ---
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
