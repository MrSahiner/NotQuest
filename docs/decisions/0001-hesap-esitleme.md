# 0001 — İsteğe bağlı hesap ve cihazlar arası eşitleme

- **Durum:** Öneri
- **Tarih:** 29 Aralık 2026
- **Görev:** bilgisayarda oluşturulan dersler telefonda aynı hesapla görünsün
- **Karar veren:** Salim

## Bağlam

Bugün bütün veri tarayıcıda duruyor (`localStorage` ve IndexedDB). Bilgisayarda yüklenen ders telefonda görünmüyor.
Uygulama çevrimdışı ve hesapsız çalışmaya devam etmeli; hesap yalnızca isteyene açılmalı.

Sonradan değiştirmesi pahalı olan üç şey var: kayıt anahtarları, silme davranışı ve kullanıcı metninin sunucuda tutulması.

## Karar

### 1. Supabase (Auth + Postgres) ve Google ile giriş

- Tarayıcı Supabase'e doğrudan bağlanır, erişimi RLS (satır bazlı yetki) sınırlar. Araya kendi API'miz girmez.
- E-posta kodu yok: hazır e-posta servisi saatte 2 e-postayla sınırlı.
- `service_role` / `sb_secret_` anahtarı hiçbir yerde kullanılmaz. Hesap silme de veritabanındaki `hesabimi_sil()`
  fonksiyonuyla yapılır; fonksiyon yalnızca `auth.uid()` ile gelen kullanıcıyı siler.
- `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` yoksa hesap sekmesi, `/hesap` ve `/gizlilik` açılmaz.

### 2. Yerel kopya esas

Ekranlar yalnızca cihazdaki veriyi okur. Eşitleme arkada çalışır, hatası uygulamayı durdurmaz. Ücretsiz Supabase projesi
bir hafta kullanılmayınca duraklatılabilir; o sürede değişiklikler cihazda bekler.

### 3. Veri modeli

İki tablo:

- **`kayitlar`**: küçük kayıtlar. Anahtar `(user_id, tur, anahtar)`, içerik `veri` (jsonb).
- **`metinler`**: slayt metinleri. Bölüm başına bir satır, bir kez yazılır, değişmez. Ders listesi inerken metin inmez.

| `tur` | `anahtar` | Yerel kaynak | Birleştirme |
|---|---|---|---|
| `ders` | ders id | `nq-courses-v1` | yeni olan kazanır, silme kalıcı |
| `bolum` | bölüm id | `nq-courses-v1` | yeni olan kazanır, silme kalıcı |
| `vize` | ders id | `vize` alanı | yeni olan kazanır |
| `boss` | `ders:boss` | `temiz` alanı | küme birleşimi |
| `gun`, `zor` | tarih | `nq-seri-v1`, `nq-seri-zor-v1` | küme birleşimi |
| `rovans` | `ders:vize\|final` | `nq-rovans-v1` | yeni olan kazanır, silme kaydı da yarışır |
| `icerik` | önbellek anahtarı | `nq-c:*` | yeni olan kazanır |

Vize kapsamı ayrı kayıt: bir cihazda vize haftaları seçilirken diğerinde yeni hafta yüklenirse ikisi de kalsın.

Eşitlenmeyenler: `nq-cihaz`, `nq-tema`, `nq-aktif`, `fb-progress-v1` (örnek ders). `app/klasik` ayrı bir şey saklamıyor;
soruları `nq-c:klasik:*` içinde. Yazılan cevaplar ve puanlar zaten kaydedilmiyor.

### 4. Birleştirme kuralları

1. Yeni ders, bölüm ve metinlerin id'leri rastgele UUID olduğu için ilk girişte iki tarafın dersleri yan yana gelir. Aynı
   slayt iki cihazda ayrı ayrı yüklendiyse iki ders görünür; otomatik eşleştirme yapılmaz.
2. Güncelleme zamanı değişikliğin yapıldığı andır (`guncel`, milisaniye). Kaydın önceki zamanından her zaman büyüktür,
   böylece saati geri kalmış cihazda yapılan yeni değişiklik kaybolmaz. Sunucu, ileri giden saati şimdiye çeker.
3. Gönderilmeyi beklemeyen yerel kayıt, sunucudan gelenle her zaman değişir. Bekleyen kayıtta zamanı büyük olan kazanır.
4. Ders ve bölüm silme kalıcıdır: silme kaydı, zamanı ne olursa olsun kazanır. Altındaki boss, rövanş, soru, not ve metin de gider.
5. Rövanş silinince (boss yenilince) silme kaydı kalır. Eski rövanş dirilmez, boss yeniden yenerse yeni rövanş açılır.
6. İki cihaz aynı haftaya farklı slayt yüklerse iki bölüm de durur.
7. Aynı kuralları sunucudaki tetikleyici de uygular; aynı anda yazan iki cihazdan eskisi yenisinin üstüne yazamaz.

### 5. Yalnızca değişen gider

- Her cihaz, bekleyen değişikliklerini `nq-esitleme-v1` günlüğünde tutar.
- Sunucu her yazmada kayda artan bir `sira` verir. Cihaz, son gördüğü sıradan sonrasını ister ve kendi yazdıklarını geri indirmez.
- Sıra numarası kullanıcı başına kilit altında verilir; geç biten bir yazma atlanmaz.
- Eşitleme: açılışta, değişiklikten 2 saniye sonra, sekmeye dönünce, bağlantı gelince ve ekran açıkken 2 dakikada bir.
- Savaş, klasik soru ve not ekranında yalnızca gönderilir. Gelen değişiklik ekrandan çıkınca uygulanır, savaş yarıda sıfırlanmaz.

### 6. Çıkış, başka hesap ve hesap silme

| Durum | Ne olur |
|---|---|
| İlk giriş, cihaz hesapsız | Cihazdaki dersler hesaba eklenir. Düğmenin üstünde kaç dersin ekleneceği yazar. |
| Çıkış | Bekleyenler son kez gönderilir, sonra hesabın verisi cihazdan silinir. Gönderilemeyen varsa sayısı söylenir ve onay istenir. |
| Oturum kendiliğinden düşerse | Veri cihazda kalır ve o hesaba bağlı durur. Aynı hesapla girince kaldığı yerden sürer. |
| Başka hesapla giriş | Hiçbir şey gönderilmez. Kullanıcı ya cihazdaki kopyayı siler ya da dersleri bu hesaba eklemeyi açıkça seçer. |
| Hesap silme | Sunucudaki her şey silinir. Cihazdaki kopya da silinir; istenirse hesapsız kullanım için bırakılır. |

### 7. Eklenmeyenler

- **Anlık eşitleme (Realtime):** ders verisi için 2 dakika yeterli, ücretsiz bağlantı hakkını harcamaz.
- **Dosyanın kendisini saklama:** yalnızca metin tutulur.
- **`@supabase/ssr`:** sunucuda kullanıcıya özel sayfa çizilmiyor, oturum tarayıcıda yeterli.

## Sonuç

- **Oturum `localStorage`'da:** sayfaya sızan bir betik oturumu okuyabilir. Dışarıdan betik yüklenmiyor; bu böyle kalmalı.
- **Alan:** ücretsiz veritabanı 500 MB. Kullanıcı başına 30 MB metin, 30 MB ve 20.000 kayıt sınırı var. Sınır dolunca yerel kullanım sürer.
- **Silinen derse eklenen hafta:** bir cihazda silinen derse diğeri çevrimdışıyken hafta eklerse o hafta da gider. "Silinen geri gelmesin" kuralı tercih edildi.
- **Telefonun deposu:** `localStorage` küçük. Başka cihazdan gelen soru ve notlar 1,5 milyon karakterde durur; dersler ve metinler etkilenmez, eksik soru yeniden üretilir.
- **Silinen hesap, diğer cihazlar:** sunucu o cihazlardaki kopyayı uzaktan silemez. Hesap ekranı bunu söyler.
- **KVKK:** veri yurt dışında, AB'de duracak (Supabase bölgesi eu-west-1, İrlanda). Metin taslaktır ve uzman kontrolü gerekir. Yurt dışına aktarımın dayanağı
  (standart sözleşme, bildirim) yayından önce netleşmeli.

## Geri alma

Vercel'deki iki değişken silinip yeniden yayınlanınca hesap özelliği kapanır; dersler cihazda kalır.

## Açık adımlar

- [x] Supabase projesi (eu-west-1) ve Google OAuth istemcisi açıldı
- [ ] SQL çalıştırılacak, anahtarlar girilecek, gerçek Google girişi denenecek
- [ ] Gerçek projede hesap silme denenecek (yerelde Supabase'in `postgres` rolü taklit edildi)
- [ ] KVKK metni uzmana gösterilecek, `lib/config.ts` içindeki veri sorumlusu bilgisi doldurulacak
- [ ] iPhone'da ana ekrana eklenmiş uygulamada giriş denenecek
