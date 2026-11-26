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
Watch any video with a second subtitle, in a language you choose, shown right above the subtitles you already have on.

Great for learning a language while watching series and films with subtitles in your own language, or for following along in two languages at once.

CHOOSE YOUR LANGUAGE
English, German, Spanish, French, Italian, Portuguese, Russian, Japanese, Korean, Chinese, Arabic, Turkish and about 25 more. English is the default.

HOW IT WORKS
• Original first: if the video player offers a subtitle track in your language, the extension uses it. It recognizes each track's language by reading its text, right in your browser.
• Otherwise it translates: the subtitles currently on screen are translated into your language automatically. Upcoming lines are translated in advance, so they appear without delay.
• Your own file: load any .srt or .vtt file and fine-tune its timing.
• No doubles: if the player is already showing your language, the extension stays out of the way.

FEATURES
• Works with most HTML5 video players, including players embedded in frames
• Works in fullscreen
• Adjustable size, position, color and background
• Keyboard shortcuts: Alt+S on/off, Alt+↑/↓ position, Alt+= / Alt+- size, Alt+Z / Alt+X file timing
• Interface in English and Turkish
• No account, no tracking, no ads

NOTES
• Subtitles that are burned into the video picture cannot be read. Load an .srt file instead.
• Translation uses Google Translate. See the privacy policy for details.

Made by ribanier.com
```

### Detailed description — Türkçe

```
İzlediğiniz her videoda, açık olan altyazının hemen üstünde seçtiğiniz dilde ikinci bir altyazı görün.

Dizi ve filmleri Türkçe altyazıyla izlerken yabancı dil öğrenmek ya da iki dili aynı anda takip etmek için ideal.

DİLİNİZİ SEÇİN
İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Portekizce, Rusça, Japonca, Korece, Çince, Arapça ve 25'ten fazla dil daha. Varsayılan dil İngilizce.

NASIL ÇALIŞIR
• Önce orijinal: Oynatıcıda seçtiğiniz dilde altyazı varsa eklenti onu kullanır. Her altyazının dilini metnine bakarak, tarayıcınızın içinde anlar.
• Yoksa çevirir: Ekrandaki altyazı otomatik olarak seçtiğiniz dile çevrilir. Sonraki satırlar önceden çevrildiği için gecikme olmaz.
• Kendi dosyanız: Herhangi bir .srt veya .vtt dosyasını yükleyip zamanlamasını ayarlayabilirsiniz.
• Tekrar yok: Oynatıcı zaten seçtiğiniz dili gösteriyorsa eklenti kendi satırını gizler.

ÖZELLİKLER
• Çoğu HTML5 video oynatıcıyla, çerçeve (iframe) içindekiler dahil, çalışır
• Tam ekranda çalışır
• Boyut, konum, renk ve arka plan ayarlanabilir
• Klavye kısayolları: Alt+S aç/kapa, Alt+↑/↓ konum, Alt+= / Alt+- boyut, Alt+Z / Alt+X dosya senkronu
• Türkçe ve İngilizce arayüz
• Hesap yok, takip yok, reklam yok

NOTLAR
• Görüntüye gömülü (videonun parçası olan) altyazılar okunamaz. Bu durumda bir .srt dosyası yükleyin.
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
- **Homepage URL:** `https://ribanier.com/en/projects/dual-subtitles`
- **Support URL:** `https://ribanier.com`

---

## Privacy practices (Gizlilik uygulamaları)

**Single purpose description:**
```
Shows a second subtitle line, in a language the user chooses, above the subtitles of the video the user is watching, using the original track in that language when available, a user-provided subtitle file, or a machine translation of the current subtitles.
```

**Permission justification — storage:**
```
Saves the user's preferences (on/off, language, mode, text size, position, color, timing offset) and an optional subtitle file the user loads.
```

**Permission justification — host permissions (<all_urls>):**
```
Videos and their subtitles can be on any website and are usually inside embedded player frames from other domains. The content script must run in those frames to read the active subtitle track and draw the second subtitle line over the video. It also needs to download subtitle files (.vtt/.srt) that the page's player already references, and to send subtitle text to translate.googleapis.com. The extension does nothing on pages without a video.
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

**Privacy policy URL:** `https://ribanier.com/en/projects/dual-subtitles/privacy`
*(Türkçesi: `https://ribanier.com/tr/projects/dual-subtitles/privacy`)*

## Distribution
- **Visibility:** Public
- **Pricing:** Free
- **Regions:** All regions
