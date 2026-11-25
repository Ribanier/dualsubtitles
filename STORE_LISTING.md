# Chrome Web Store — form alanları

Chrome Web Store geliştirici panelindeki alanlara aynen yapıştırılacak metinler.
Varsayılan dil İngilizce (en). Türkçe (tr) için ayrı bir yerelleştirilmiş kayıt eklenebilir.

---

## Paket
- Yüklenecek dosya: README'deki komutla oluşturulan `dualsubtitles-<sürüm>.zip`
- Ad ve kısa açıklama zip'in içindeki `_locales` klasöründen otomatik gelir.

## Store listing (Mağaza kaydı)

**Category:** Accessibility *(alternatif: Education)*
**Language:** English (+ Turkish yerelleştirme)

### Detailed description — English

```
Watch any video with English subtitles shown right above the subtitles you already have on.

Great for learning English while watching series and films with subtitles in your own language, or for following along in two languages at once.

HOW IT WORKS
• Original English first: if the video player offers an English subtitle track, the extension uses it.
• Otherwise it translates: the subtitles currently on screen are translated to English automatically. Upcoming lines are translated in advance, so they appear without delay.
• Your own file: load any English .srt or .vtt file and fine-tune its timing.

FEATURES
• Works with most HTML5 video players, including players embedded in frames
• Works in fullscreen
• Adjustable size, position, color and background
• Keyboard shortcuts: Alt+S on/off, Alt+↑/↓ position, Alt+= / Alt+- size, Alt+Z / Alt+X file timing
• Interface in English and Turkish
• No account, no tracking, no ads

NOTES
• Subtitles that are burned into the video picture cannot be read. Load an English .srt file instead.
• Translation uses Google Translate. See the privacy policy for details.

Made by ribanier.com
```

### Detailed description — Türkçe

```
İzlediğiniz her videoda, açık olan altyazının hemen üstünde İngilizce altyazı görün.

Dizi ve filmleri Türkçe altyazıyla izlerken İngilizce öğrenmek ya da iki dili aynı anda takip etmek için ideal.

NASIL ÇALIŞIR
• Önce orijinal İngilizce: Oynatıcıda İngilizce altyazı varsa eklenti onu kullanır.
• Yoksa çevirir: Ekrandaki altyazı otomatik olarak İngilizceye çevrilir. Sonraki satırlar önceden çevrildiği için gecikme olmaz.
• Kendi dosyanız: Herhangi bir İngilizce .srt veya .vtt dosyasını yükleyip zamanlamasını ayarlayabilirsiniz.

ÖZELLİKLER
• Çoğu HTML5 video oynatıcıyla, çerçeve (iframe) içindekiler dahil, çalışır
• Tam ekranda çalışır
• Boyut, konum, renk ve arka plan ayarlanabilir
• Klavye kısayolları: Alt+S aç/kapa, Alt+↑/↓ konum, Alt+= / Alt+- boyut, Alt+Z / Alt+X dosya senkronu
• Türkçe ve İngilizce arayüz
• Hesap yok, takip yok, reklam yok

NOTLAR
• Görüntüye gömülü (videonun parçası olan) altyazılar okunamaz. Bu durumda İngilizce bir .srt dosyası yükleyin.
• Çeviri için Google Çeviri kullanılır. Ayrıntılar gizlilik politikasında.

Geliştiren: ribanier.com
```

### Graphic assets (`store-assets/` klasörü)
| Alan | Dosya |
|---|---|
| Store icon (128×128) | `extension/icons/icon128.png` |
| Screenshots (1280×800), English kaydı | `screenshot-1-en.png`, `screenshot-2-en.png` |
| Screenshots (1280×800), Türkçe kaydı | `screenshot-1-tr.png`, `screenshot-2-tr.png` |
| Small promo tile (440×280) | `promo-small-440x280.png` |

### Additional fields
- **Official URL / Homepage URL:** `https://ribanier.com`
- **Support URL:** `https://ribanier.com`

---

## Privacy practices (Gizlilik uygulamaları)

**Single purpose description:**
```
Shows an English subtitle line above the subtitles of the video the user is watching, using the original English track when available, a user-provided subtitle file, or a machine translation of the current subtitles.
```

**Permission justification — storage:**
```
Saves the user's preferences (on/off, mode, text size, position, color, timing offset) and an optional subtitle file the user loads.
```

**Permission justification — host permissions (<all_urls>):**
```
Videos and their subtitles can be on any website and are usually inside embedded player frames from other domains. The content script must run in those frames to read the active subtitle track and draw the English line over the video. It also needs to download subtitle files (.vtt/.srt) that the page's player already references, and to send subtitle text to translate.googleapis.com. The extension does nothing on pages without a video.
```

**Are you using remote code?** → **No, I am not using remote code.**
*(Tüm JavaScript paketin içinde. Yalnızca veri (altyazı metni ve çeviri) indiriliyor, kod indirilmiyor.)*

**Data usage — işaretlenecek kutu:**
- ☑ **Website content** (çevrilmek üzere gönderilen altyazı metni)
- Diğer tüm kategoriler boş kalacak.

**Certifications — üçü de işaretlenecek:**
- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `docs/privacy-policy.html` dosyasının yayınlandığı adres. İki seçenek var:
- GitHub Pages: repo ayarlarında *Settings → Pages → Branch: main, /docs* seçilince adres `https://ribanier.github.io/dualsubtitles/privacy-policy.html` olur.
- ribanier.com: dosyayı oraya koymak (örneğin `https://ribanier.com/dual-subtitles/privacy`).

## Distribution
- **Visibility:** Public
- **Pricing:** Free
- **Regions:** All regions
