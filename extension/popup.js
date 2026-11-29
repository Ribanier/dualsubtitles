const DEFAULTS = { enabled: true, mode: 'auto', target: 'en', size: 4.2, pos: 22, offset: 0, color: '#ffe066', bg: true, badge: false };
const $ = (id) => document.getElementById(id);
const M = (k, sub) => chrome.i18n.getMessage(k, sub) || k;
document.documentElement.lang = M('uiLocale');
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = M(el.dataset.i18n);
// Proje sayfası, popup'ın gösterildiği dile göre (ribanier.com/tr veya /en)
document.getElementById('site').href = `https://ribanier.com/${M('uiLocale') === 'tr' ? 'tr' : 'en'}/projects/dual-subtitles`;

// Üstte gösterilebilecek diller (Google Translate kodları).
const LANGS = ['en', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN', 'zh-TW', 'nl', 'pl', 'sv',
  'no', 'da', 'fi', 'el', 'he', 'hi', 'id', 'ms', 'vi', 'th', 'uk', 'fa', 'az', 'ro', 'cs', 'sk', 'hu', 'bg', 'hr', 'sr'];
const names = (() => { try { return new Intl.DisplayNames([M('uiLocale')], { type: 'language' }); } catch (e) { return null; } })();
const langName = (c) => (names && names.of(c)) || c;
for (const c of LANGS.slice().sort((a, b) => langName(a).localeCompare(langName(b), M('uiLocale')))) {
  $('target').append(new Option(langName(c), c));
}

chrome.storage.sync.get(DEFAULTS, (s) => {
  $('enabled').checked = s.enabled;
  $('target').value = s.target;
  $('mode').value = s.mode;
  $('size').value = s.size; $('sizeV').textContent = s.size;
  $('pos').value = s.pos; $('posV').textContent = M('uiPct', String(s.pos));
  $('offset').value = s.offset;
  $('color').value = s.color;
  $('bg').checked = s.bg;
  $('badge').checked = s.badge;
});

const set = (k, v) => chrome.storage.sync.set({ [k]: v });
$('enabled').onchange = (e) => set('enabled', e.target.checked);
$('mode').onchange = (e) => set('mode', e.target.value);
$('target').onchange = (e) => set('target', e.target.value);
$('size').oninput = (e) => { $('sizeV').textContent = e.target.value; set('size', +e.target.value); };
$('pos').oninput = (e) => { $('posV').textContent = M('uiPct', e.target.value); set('pos', +e.target.value); };
$('offset').onchange = (e) => set('offset', +e.target.value || 0);
$('color').oninput = (e) => set('color', e.target.value);
$('bg').onchange = (e) => set('bg', e.target.checked);
$('badge').onchange = (e) => set('badge', e.target.checked);

// --- manually loaded subtitle file ---
function showFile() {
  chrome.storage.local.get('manualSub', (r) => {
    $('fileName').textContent = r.manualSub ? M('uiLoaded', r.manualSub.name) : M('uiNoFile');
  });
}
showFile();
$('pick').onclick = () => $('file').click();
$('clear').onclick = () => chrome.storage.local.remove('manualSub', showFile);
$('file').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const buf = await f.arrayBuffer();
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (err) { text = new TextDecoder('windows-1252').decode(buf); }
  chrome.storage.local.set({ manualSub: { name: f.name, text } }, showFile);
};

// --- status ---
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: 'status' }, (res) => {
    void chrome.runtime.lastError;
    const el = $('status');
    if (!res) { el.textContent = M('uiNoVideoTab'); return; }
    el.textContent = '';
    const b = document.createElement('b');
    b.textContent = res.status;
    el.append(b);
    for (const s of res.sources) {
      const d = document.createElement('div');
      d.className = 'muted';
      const lang = !s.lang ? M('uiLangDetecting') : s.lang === 'und' ? M('uiLangOther') : langName(s.lang);
      d.textContent = `• ${s.name} — ${lang} (${M('uiLines', String(s.n))})`;
      el.append(d);
    }
  });
});
