# Hesap ve eşitleme kurulumu

Hepsi ücretsiz katmanda yapılır, kart gerekmez. Panel adları 29 Aralık 2026'daki belgelere göredir.

## 1. Supabase projesi

1. https://supabase.com adresinde giriş yap, **New project** de.
2. Ad: `notquest`. Veritabanı parolasını parola yöneticine kaydet. Bölge: **West EU (Ireland)**, `eu-west-1`; gizlilik metni sunucunun İrlanda'da olduğunu söylüyor.
3. Proje açılınca **SQL Editor**'e gir. `supabase/migrations/20261229000000_hesap_esitleme.sql` dosyasının tamamını yapıştır ve **Run** de.
   "Success" görmelisin. Hata çıkarsa hiçbir şey uygulanmamıştır.
4. **Table Editor**'de `kayitlar` ve `metinler` tablolarını gör.

## 2. Google giriş istemcisi

1. Supabase'de **Authentication > Providers > Google**'ı aç. Oradaki **Callback URL**'yi kopyala. Sayfayı kapatma.
2. https://console.cloud.google.com adresinde yeni proje aç (`notquest`), **Google Auth Platform**'a gir.
3. **Branding**: uygulama adı ve destek e-postası.
4. **Audience**: **External**.
5. **Data Access**: yalnızca `openid`, `userinfo.email` ve `userinfo.profile`. Başka izin ekleme; bunlar için uygulama doğrulaması istenmiyor.
6. **Clients > Create client**: tür **Web application**.
   - Authorized JavaScript origins: `https://notquest.vercel.app` ve `http://localhost:3000`
   - Authorized redirect URIs: 1. adımda kopyaladığın Callback URL
7. Çıkan Client ID ve Client Secret'ı Supabase'deki Google sayfasına yapıştır, sağlayıcıyı aç, kaydet.

## 3. Dönüş adresleri

Supabase'de **Authentication > URL Configuration**:

- Site URL: `https://notquest.vercel.app`
- Redirect URLs: `https://notquest.vercel.app/**` ve `http://localhost:3000/**`

Önizleme (preview) adresleri ekli değil: orada giriş çalışmaz. Yerelde 3000 portunu kullan.

## 4. Anahtarlar

1. Supabase'de **Settings > API Keys**: **Publishable key**'i (`sb_publishable_...`) kopyala. Proje adresi `https://<proje-kimliği>.supabase.co` biçimindedir.
2. `.env.example` dosyasını `.env.local` adıyla kopyala, iki `NEXT_PUBLIC_SUPABASE_...` satırını doldur.
3. **Secret key**'i hiçbir yere yazma. Uygulama kullanmıyor.

## 5. Bilgisayarda dene

`npm install`, sonra `npm run dev`:

- [ ] Hesap sekmesi görünüyor, Google ile giriş yapılıyor
- [ ] İkinci bir tarayıcı profilinde aynı hesapla girince dersler geliyor
- [ ] Bir ders silinince diğerinden de gidiyor
- [ ] Deneme hesabıyla "hesabımı ve verilerimi sil" çalışıyor, Supabase'de **Authentication > Users**'tan kayboluyor

## 6. Canlıya almadan önce

- [ ] `lib/config.ts`: `VERI_SORUMLUSU` ve `VERI_ILETISIM` dolduruldu
- [ ] `/gizlilik` metnini bir uzman kontrol etti, `GIZLILIK_TASLAK = false` yapıldı
- [ ] Google Auth Platform > **Audience**: **Publish app**; **Branding**'e gizlilik adresi `https://notquest.vercel.app/gizlilik` eklendi
- [ ] Vercel > proje > **Settings > Environment Variables**: iki değişken **Production** için girildi ve yeniden yayınlandı

Kod, değişkenler girilmeden canlıya çıkarsa hesap özelliği kapalı kalır.

## Bilinmesi gerekenler

- Ücretsiz proje bir hafta kullanılmazsa duraklatılabilir. Dersler cihazda çalışmaya devam eder; panelden **Restore** deyince eşitleme sürer.
- Sınırlar: 500 MB veritabanı, ayda 5 GB aktarım.
- Kapatmak için Vercel'deki iki değişkeni sil ve yeniden yayınla.
