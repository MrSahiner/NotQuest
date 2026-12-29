import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { APP_NAME, GIZLILIK_TASLAK, VERI_ILETISIM, VERI_SORUMLUSU } from "@/lib/config";
import { HESAP_VAR } from "@/lib/esitleme/supabase";

export const metadata: Metadata = { title: "gizlilik" };

// KVKK aydınlatma metni. Uygulamanın gerçekte yaptığını anlatır; davranış değişince burası da değişmeli.
export default function GizlilikPage() {
  if (!HESAP_VAR) notFound();
  return (
    <article className="leading-relaxed">
      <p className="font-mono text-xs text-dim">gizlilik</p>
      <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight">
        <span className="hl box-decoration-clone">Kişisel verilerin korunması aydınlatma metni</span>
      </h1>
      {GIZLILIK_TASLAK && (
        <p className="mt-5 border-[3px] border-red p-3 font-mono text-xs text-red">
          Taslak. Bu metin henüz bir hukuk uzmanı tarafından kontrol edilmedi.
        </p>
      )}

      <Bolum baslik="1. Veri sorumlusu">
        <p>
          {APP_NAME} uygulamasında 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında veri sorumlusu {VERI_SORUMLUSU}. İletişim:{" "}
          {VERI_ILETISIM}.
        </p>
      </Bolum>

      <Bolum baslik="2. Hesapsız kullanım">
        <p>
          Hesap açmak zorunlu değildir. Hesapsız kullanımda dersler, slayt metinleri, sorular, notlar ve seri yalnızca tarayıcında durur. Soru, not ve konu
          haritası üretmek için slayt metni yapay zekaya gönderilir (4. bölüm). Günlük kullanım sınırı için rastgele bir cihaz numarası ve IP adresi sunucu
          belleğinde geçici olarak sayılır.
        </p>
      </Bolum>

      <Bolum baslik="3. Hesap açınca işlenen veriler">
        <Liste
          items={[
            "Google hesabından gelen bilgiler: e-posta adresi, ad, profil fotoğrafı adresi ve hesap numarası.",
            "Oturum kayıtları: giriş zamanı, IP adresi ve tarayıcı bilgisi.",
            "Ders verileri: ders ve hafta adları, slaytlardan çıkarılan metin, üretilen sorular ve notlar, yenilen boss'lar, rövanşlar ve oynadığın günler.",
          ]}
        />
        <p>Yüklediğin dosyanın kendisi saklanmaz. Klasik sorulara yazdığın cevaplar puanlanmak için yapay zekaya gider, hesabında saklanmaz.</p>
        <p>Slaytlarında başkalarına ait kişisel veri ya da sağlık bilgisi gibi özel nitelikli veri varsa yükleme.</p>
      </Bolum>

      <Bolum baslik="4. Amaç, hukuki sebep ve aktarım">
        <p>
          Veriler hesabını oluşturmak, derslerini cihazların arasında eşitlemek ve hizmetin güvenliğini sağlamak için; hizmet sözleşmesinin kurulması ve
          ifası ile meşru menfaat hukuki sebeplerine (KVKK m. 5/2-c ve f) dayanılarak, uygulama üzerinden elektronik yolla toplanır. Reklam ya da profil
          çıkarma için kullanılmaz ve satılmaz.
        </p>
        <Liste
          items={[
            "Supabase: hesap ve ders verilerinin saklandığı veritabanı. Sunucu İrlanda'dadır (Avrupa Birliği).",
            "Google: giriş işlemi. Ayrıca slayt metni ve klasik cevaplar Google Gemini'ye gönderilir; ücretsiz sürümde Google bu içeriği hizmetini geliştirmek için kullanabilir.",
            "Vercel: uygulamanın yayınlandığı sunucular.",
          ]}
        />
        <p>
          Bu hizmetler yurt dışındadır. Yurt dışına aktarım KVKK m. 9&apos;a göre yapılır.{" "}
          {GIZLILIK_TASLAK && <span className="text-red">[Dayanağı uzmanla netleşecek: standart sözleşme ve Kurul&apos;a bildirim.]</span>}
        </p>
      </Bolum>

      <Bolum baslik="5. Saklama süresi ve silme">
        <p>
          Veriler hesabın açık olduğu sürece saklanır. Hesap ekranındaki &quot;hesabımı ve verilerimi sil&quot; hesabını ve hesaptaki bütün ders
          verilerini hemen siler. Hizmet sağlayıcının yedeklerinde ve sistem kayıtlarında kalan kopyalar sağlayıcının süresi dolunca silinir. Bir dersi silince
          içeriği de silinir; yalnızca dersin rastgele numarası, diğer cihazlardan geri gelmesin diye silme kaydı olarak kalır.
        </p>
      </Bolum>

      <Bolum baslik="6. Hakların">
        <p>
          KVKK m. 11&apos;e göre verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, düzeltilmesini ya da silinmesini isteme, aktarıldığı kişileri
          bilme, bu işlemlerin aktarılan kişilere bildirilmesini isteme, otomatik analizle aleyhine çıkan sonuca itiraz etme ve zararının giderilmesini isteme
          hakkın var. Başvurunu yukarıdaki iletişim adresine yazabilirsin; en geç 30 gün içinde cevaplanır.
        </p>
      </Bolum>
    </article>
  );
}

function Bolum({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 space-y-3">
      <h2 className="text-xl font-bold">{baslik}</h2>
      {children}
    </section>
  );
}

function Liste({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}
