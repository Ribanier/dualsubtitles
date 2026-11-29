// Arka plan: çeviri ve CORS'a takılan altyazı dosyalarının indirilmesi.

const TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=';
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

// Google kısa sürede çok istek gelince bir süre 429 ("Sorry…") döndürür. Bu durum ayrıca bildirilir;
// içerik betiği giderek uzayan aralıklarla yeniden dener.
class RateLimited extends Error {}

async function translateOne(text, tl) {
  const res = await fetch(TRANSLATE_URL + encodeURIComponent(tl), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: 'q=' + encodeURIComponent(text),
  });
  if (res.status === 429) throw new RateLimited('HTTP 429');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  return (data[0] || []).map((s) => (s && s[0]) || '').join('');
}

async function translateBatch(texts, tl) {
  // Satırları "\n" ile birleştirip tek istekte çevir. Satır sayısı tutmazsa grubu ikiye bölüp yeniden dene
  // (satırları tek tek göndermek kısa sürede onlarca istek demekti ve Google'ın engellemesine yol açıyordu).
  const joined = await translateOne(texts.join('\n'), tl);
  const lines = joined.split('\n').map((s) => s.trim());
  if (lines.length === texts.length) return lines;
  if (texts.length === 1) return [joined.replace(/\s*\n\s*/g, ' ').trim()];
  const mid = texts.length >> 1;
  return [...(await translateBatch(texts.slice(0, mid), tl)), ...(await translateBatch(texts.slice(mid), tl))];
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'translate') {
    translateBatch(msg.texts, LANG_RE.test(msg.tl || '') ? msg.tl : 'en')
      .then((out) => sendResponse({ ok: true, out }))
      .catch((e) => sendResponse({ ok: false, rate: e instanceof RateLimited, error: String(e) }));
    return true;
  }
  if (msg && msg.type === 'fetch') {
    fetch(msg.url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((text) => sendResponse({ ok: true, text }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  return false;
});
