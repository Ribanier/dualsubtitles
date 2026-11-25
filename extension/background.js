// Arka plan: çeviri ve CORS'a takılan altyazı dosyalarının indirilmesi.

const TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t';

async function translateOne(text) {
  const res = await fetch(TRANSLATE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: 'q=' + encodeURIComponent(text),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  return (data[0] || []).map((s) => (s && s[0]) || '').join('');
}

async function translateBatch(texts) {
  // Satırları "\n" ile birleştirip tek istekte çevir; satır sayısı tutmazsa tek tek çevir.
  const joined = await translateOne(texts.join('\n'));
  const lines = joined.split('\n').map((s) => s.trim());
  if (lines.length === texts.length) return lines;
  const out = [];
  for (const t of texts) {
    try { out.push((await translateOne(t)).trim()); } catch (e) { out.push(null); }
  }
  return out;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'translate') {
    translateBatch(msg.texts)
      .then((out) => sendResponse({ ok: true, out }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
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
