# NotQuest

Notlarını oyuna çeviren çalışma uygulaması. İsmi takipçiler seçti: anketi "başka" kazandı, yorumlardaki öneri NotQuest'ti. [@mrsahiner.dev](https://instagram.com/mrsahiner.dev)'de 30 günde herkesle birlikte yapılıyor.

## Çalıştırma

```bash
npm install
npm run dev
```

http://localhost:3000 adresinde açılır.

Ortam değişkenleri: `.env.example` dosyasını `.env.local` adıyla kopyala. `GEMINI_API_KEY` soru ve not üretimi için gerekir.
Hesap ve eşitleme isteğe bağlıdır; Supabase değişkenleri boşsa hesap sekmesi görünmez, uygulama yalnızca cihazda çalışır.
Açmak için: [docs/hesap-kurulumu.md](docs/hesap-kurulumu.md)

## Testler

```bash
npm test        # birleştirme kuralları (Node 22.18 ve üstü)
npm run lint
npm run build
```

Veritabanı yetki testi: yerel Supabase'de `supabase/tests/yetki.sql` (iki kullanıcı, sonunda kendini geri alır).

## Yapı

- `app/page.tsx`: harita (dersin bölümleri, son durak final boss)
- `app/oyun/[unit]`: boss savaşı
- `app/yukle`: not yükleme (yapay zeka kısmı gün 4'te)
- `lib/belge.ts`: pdf, ppt, pptx, docx, odp, odt, txt ve md dosyalarının metnini tarayıcıda çıkarır (eski .ppt/.pps okuyucusu `lib/ppt.ts`)
- `lib/config.ts`: uygulamanın adı, tek yerden değişir
- `lib/demo.ts`: örnek ders (bulut bilişim)
- `lib/rovans.ts`: final boss (vize/final) seni yenerse yanlış yaptığın sorular rövanşa kalır; boss'un nasıl döneceği `DONUS` ayarında (gün 16 oylaması)
- `app/klasik`, `lib/klasik.ts`: klasik (yazılı) soru; cevabı yapay zeka anahtar noktalara göre puanlar, puanı kadar boss'a vurur (`/api/klasik`, `/api/puanla`)
- `lib/seri.ts`: üst üste kaç gün boss yendiğin; zor bir boss yenince kalkan kazanılır (en fazla 1), kaçırılan bir günü kurtarır (gün 17 oylaması)
- `app/hesap`, `lib/esitleme`: isteğe bağlı Google girişi ve cihazlar arası eşitleme. Yerel kopya esastır, çevrimdışı çalışır
  - `birlestir.ts`: birleştirme kuralları (saf fonksiyonlar), `gunluk.ts`: gönderilmeyi bekleyenler, `motor.ts`: oturum ve eşitleme
  - `supabase/migrations`: tablolar, RLS kuralları ve hesap silme
  - kararlar: [docs/decisions/0001-hesap-esitleme.md](docs/decisions/0001-hesap-esitleme.md)
- `app/gizlilik`: KVKK aydınlatma metni (taslak; veri sorumlusu bilgisi `lib/config.ts`'te)
- `lib/tema.ts`, `components/TemaSecici.tsx`: açık / koyu tema; seçim cihazda, seçilmemişse telefonun ayarı. Renkler `app/globals.css`'teki token'larda (`hl` sarı dolgu, `hlt` sarı yazı/kenar, `on` sarı dolgunun üstündeki yazı)
- `app/manifest.ts`, `public/sw.js`: ana ekrana eklenebilir uygulama (PWA)

## Yol haritası

- [x] iskelet, harita, örnek boss savaşı (gün 2)
- [ ] pdf yükleme + konu haritası (gün 4)
- [ ] notlardan doğru/yanlış cümle üretimi (gün 6)
- [ ] kaydırma oyunu (gün 7)
- [ ] herkese açık ilk sürüm (gün 10)
