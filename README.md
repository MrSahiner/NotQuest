# NotQuest

Notlarını oyuna çeviren çalışma uygulaması. İsmi takipçiler seçti: anketi "başka" kazandı, yorumlardaki öneri NotQuest'ti. [@mrsahiner.dev](https://instagram.com/mrsahiner.dev)'de 30 günde herkesle birlikte yapılıyor.

## Çalıştırma

```bash
npm install
npm run dev
```

http://localhost:3000 adresinde açılır.

## Yapı

- `app/page.tsx`: harita (dersin bölümleri, son durak final boss)
- `app/oyun/[unit]`: boss savaşı
- `app/yukle`: not yükleme (yapay zeka kısmı gün 4'te)
- `lib/config.ts`: uygulamanın adı, tek yerden değişir
- `lib/demo.ts`: örnek ders (bulut bilişim)
- `lib/rovans.ts`: final boss (vize/final) seni yenerse yanlış yaptığın sorular rövanşa kalır; boss'un nasıl döneceği `DONUS` ayarında (gün 16 oylaması)
- `lib/ekcan.ts`, `components/EkCanDenemesi.tsx`: rövanştan önce ek can (altın kalp) denemesi; yanlış yapılan soruların kavramlarından 3 zor soru, 2'si yeter, en çok 3 kalp birikir (gün 18-30 oylamaları)
- `app/klasik`, `lib/klasik.ts`: klasik (yazılı) soru; cevabı yapay zeka anahtar noktalara göre puanlar, puanı kadar boss'a vurur (`/api/klasik`, `/api/puanla`)
- `lib/seri.ts`: üst üste kaç gün boss yendiğin; zor bir boss yenince kalkan kazanılır (en fazla 1), kaçırılan bir günü kurtarır (gün 17 oylaması)
- `lib/tema.ts`, `components/TemaSecici.tsx`: açık / koyu tema; seçim cihazda, seçilmemişse telefonun ayarı. Renkler `app/globals.css`'teki token'larda (`hl` sarı dolgu, `hlt` sarı yazı/kenar, `on` sarı dolgunun üstündeki yazı)
- `app/manifest.ts`, `public/sw.js`: ana ekrana eklenebilir uygulama (PWA)

## Yol haritası

- [x] iskelet, harita, örnek boss savaşı (gün 2)
- [ ] pdf yükleme + konu haritası (gün 4)
- [ ] notlardan doğru/yanlış cümle üretimi (gün 6)
- [ ] kaydırma oyunu (gün 7)
- [ ] herkese açık ilk sürüm (gün 10)
