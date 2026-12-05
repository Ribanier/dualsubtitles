# Dual Subtitles – Second Language on Top

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/nionbinchikjigjcobmbnnpgmcdkmgnp)** · [Chrome Web Store'dan yükle](https://chromewebstore.google.com/detail/nionbinchikjigjcobmbnnpgmcdkmgnp?hl=tr)

[🇹🇷 Türkçe](#türkçe) · [🇬🇧 English](#english)

![Dual Subtitles screenshot](store-assets/screenshot-2-en.png)

## English

A Chrome extension that shows a second subtitle, in a language you choose, above the subtitles you are already watching. It is useful for learning a language while watching series and films with subtitles in your own language.

Pick the language under **Language shown on top** in the popup. English is the default; German, Spanish, French, Japanese, Turkish and about 30 more are available.

### Where the top line comes from
In **Auto** mode the extension tries these sources in order:

1. **A file you load.** Any `.srt` / `.vtt` file, with adjustable timing.
2. **The site's own subtitle in the chosen language.** The extension finds it in the player's track list, in the video's `<track>` elements, or among the subtitle files the player downloads. It checks each file's language by reading its content with Chrome's built-in language detector.
3. **Translation.** If neither of the above is available, the subtitles on screen are translated to the chosen language with Google Translate. Upcoming lines are translated in advance.

A small label above the top line shows where it comes from: **Original**, **Auto-generated (site)** for a site's machine-generated subtitles, **Google Translate**, or **Loaded file**. The label is off by default; turn it on in the popup when you want to check the source.

It works with most HTML5 players, including players embedded in iframes, and in fullscreen. If the player is already showing the chosen language, the extension hides its own line so it is not shown twice.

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
- Subtitles burned into the video picture cannot be read. Load a `.srt` file in that language instead.
- Translation uses Google's free, unofficial translate endpoint, which may change.
- After heavy use Google may refuse translation requests for a while. The extension then waits longer between retries (up to 5 minutes) and shows this in the popup. Sites' own subtitles keep working.

### Privacy
No tracking, no analytics, no servers. Subtitle text is sent to Google Translate only when translation is needed. See [docs/privacy-policy.html](docs/privacy-policy.html).

---

## Türkçe

İzlediğiniz altyazının üstünde, seçtiğiniz dilde ikinci bir altyazı gösteren bir Chrome eklentisi. Dizi ve filmleri Türkçe altyazıyla izlerken yabancı dil öğrenmek için kullanışlı.

Dili popup'taki **Üstte gösterilecek dil** menüsünden seçersiniz. Varsayılan İngilizce; Almanca, İspanyolca, Fransızca, Japonca ve 30'dan fazla dil daha var.

### Üstteki satır nereden geliyor
**Otomatik** modda eklenti şu kaynakları sırayla dener:

1. **Yüklediğiniz dosya.** Herhangi bir `.srt` / `.vtt` dosyası. Zamanlaması ayarlanabilir.
2. **Sitenin seçilen dildeki kendi altyazısı.** Eklenti onu oynatıcının altyazı listesinde, videonun `<track>` etiketlerinde ya da oynatıcının indirdiği altyazı dosyaları arasında bulur. Her dosyanın dilini Chrome'un yerleşik dil algılayıcısıyla, içeriğine bakarak anlar.
3. **Çeviri.** İkisi de yoksa ekrandaki altyazı Google Çeviri ile seçilen dile çevrilir. Sonraki satırlar önceden çevrilir.

Üstteki satırın üzerindeki küçük etiket, satırın nereden geldiğini gösterir: **Orijinal**, sitenin makine üretimi altyazısı için **Otomatik altyazı (site)**, **Google Çeviri** ya da **Yüklenen dosya**. Etiket varsayılan olarak kapalıdır; kaynağı kontrol etmek istediğinizde popup'tan açabilirsiniz.

Çoğu HTML5 oynatıcıyla, iframe içindekiler dahil, ve tam ekranda çalışır. Oynatıcı zaten seçilen dili gösteriyorsa eklenti kendi satırını gizler, böylece aynı altyazı iki kez görünmez.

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
- Görüntüye gömülü altyazılar okunamaz. Bu durumda o dilde bir `.srt` dosyası yükleyin.
- Çeviri, Google'ın ücretsiz ve resmi olmayan çeviri adresini kullanır. Bu adres ileride değişebilir.
- Google, yoğun kullanımdan sonra çeviri isteklerini bir süre reddedebilir. Eklenti bu durumda denemeler arasında giderek daha uzun bekler (en çok 5 dakika) ve bunu popup'ta gösterir. Sitelerin kendi altyazıları çalışmaya devam eder.

### Gizlilik
Takip yok, analitik yok, sunucu yok. Altyazı metni yalnızca çeviri gerektiğinde Google Çeviri'ye gönderilir. Ayrıntılar: [docs/privacy-policy.html](docs/privacy-policy.html).

---

## Packaging for the Chrome Web Store

```sh
cd extension && zip -qrX ../dualsubtitles-$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])").zip \
  manifest.json background.js content.js hook.js popup.html popup.js icons _locales
```

Screenshots and the promo tile are in [`store-assets/`](store-assets/).

## Contributing

Issues and pull requests are welcome.

- Load the `extension/` folder unpacked (see *Install from source*) and test your change on a few different video sites before opening a pull request.
- There is no build step and there are no dependencies: the files in `extension/` are what ships.
- User-facing text lives in `extension/_locales/`. When you add or change a string, update both `en` and `tr`.

## License

[MIT](LICENSE)

Made by [ribanier.com](https://ribanier.com)
