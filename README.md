# Dual Subtitles – English on Top

[🇹🇷 Türkçe](#türkçe) · [🇬🇧 English](#english)

![Dual Subtitles screenshot](store-assets/screenshot-2-en.png)

## English

A Chrome extension that shows English subtitles above the subtitles you are already watching. It is useful for learning English while watching series and films with subtitles in your own language.

### Where the English line comes from
In **Auto** mode the extension tries these sources in order:

1. **A file you load.** Any English `.srt` / `.vtt` file, with adjustable timing.
2. **The site's own English subtitle.** The extension finds it in the player's track list, in the video's `<track>` elements, or among the subtitle files the player downloads. It checks each file's language by reading its content.
3. **Translation.** If neither of the above is available, the subtitles on screen are translated to English with Google Translate. Upcoming lines are translated in advance.

It works with most HTML5 players, including players embedded in iframes, and in fullscreen. If the player is already showing English, the extension hides its own line so English is not shown twice.

### Shortcuts
Click the video first.

| Keys | Action |
|---|---|
| `Alt+S` | Turn on / off |
| `Alt+↑` / `Alt+↓` | Move up / down |
| `Alt+=` / `Alt+-` | Bigger / smaller |
| `Alt+Z` / `Alt+X` | Shift timing of a loaded file |

### Install from source
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.

Requires Chrome 111 or later.

### Limitations
- Subtitles burned into the video picture cannot be read. Load an English `.srt` file instead.
- Translation uses Google's free, unofficial translate endpoint, which may change.

### Privacy
No tracking, no analytics, no servers. Subtitle text is sent to Google Translate only when translation is needed. See [docs/privacy-policy.html](docs/privacy-policy.html).

---

## Türkçe

İzlediğiniz altyazının üstünde İngilizce altyazı gösteren bir Chrome eklentisi. Dizi ve filmleri Türkçe altyazıyla izlerken İngilizce öğrenmek için kullanışlı.

### İngilizce satır nereden geliyor
**Otomatik** modda eklenti şu kaynakları sırayla dener:

1. **Yüklediğiniz dosya.** Herhangi bir İngilizce `.srt` / `.vtt` dosyası. Zamanlaması ayarlanabilir.
2. **Sitenin kendi İngilizce altyazısı.** Eklenti onu oynatıcının altyazı listesinde, videonun `<track>` etiketlerinde ya da oynatıcının indirdiği altyazı dosyaları arasında bulur. Her dosyanın dilini içeriğine bakarak anlar.
3. **Çeviri.** İkisi de yoksa ekrandaki altyazı Google Çeviri ile İngilizceye çevrilir. Sonraki satırlar önceden çevrilir.

Çoğu HTML5 oynatıcıyla, iframe içindekiler dahil, ve tam ekranda çalışır. Oynatıcı zaten İngilizce gösteriyorsa eklenti kendi satırını gizler, böylece İngilizce iki kez görünmez.

### Kısayollar
Önce videoya tıklayın.

| Tuşlar | İşlev |
|---|---|
| `Alt+S` | Aç / kapa |
| `Alt+↑` / `Alt+↓` | Yukarı / aşağı taşı |
| `Alt+=` / `Alt+-` | Büyüt / küçült |
| `Alt+Z` / `Alt+X` | Yüklenen dosyanın zamanlamasını kaydır |

### Kaynaktan kurulum
1. `chrome://extensions` sayfasını açın ve **Geliştirici modu**nu açın.
2. **Paketlenmemiş öğe yükle**'ye tıklayın ve `extension/` klasörünü seçin.

Chrome 111 veya üstü gerekir.

### Sınırlamalar
- Görüntüye gömülü altyazılar okunamaz. Bu durumda İngilizce bir `.srt` dosyası yükleyin.
- Çeviri, Google'ın ücretsiz ve resmi olmayan çeviri adresini kullanır. Bu adres ileride değişebilir.

### Gizlilik
Takip yok, analitik yok, sunucu yok. Altyazı metni yalnızca çeviri gerektiğinde Google Çeviri'ye gönderilir. Ayrıntılar: [docs/privacy-policy.html](docs/privacy-policy.html).

---

## Packaging for the Chrome Web Store

```sh
cd extension && zip -qrX ../dualsubtitles-$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])").zip \
  manifest.json background.js content.js hook.js popup.html popup.js icons _locales
```

Store listing texts and form answers are in [STORE_LISTING.md](STORE_LISTING.md).

Made by [ribanier.com](https://ribanier.com)
