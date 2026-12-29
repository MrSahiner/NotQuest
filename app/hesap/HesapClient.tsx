"use client";

import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { useHesap } from "@/components/Esitleme";
import { useCourses } from "@/lib/courses";
import { bekleyenSayisi, cihaziDevral, cikisYap, esitle, girisiGeriAl, googleIleGir, hesabiSil, type Durum } from "@/lib/esitleme/motor";

export default function HesapClient() {
  const h = useHesap();
  return (
    <>
      <header className="mb-8">
        <p className="font-mono text-xs text-dim">hesap · isteğe bağlı</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          bir hesap,
          <br />
          <span className="hl">bütün cihazlar.</span>
        </h1>
      </header>

      {h.asama === "yukleniyor" && <p className="font-mono text-sm text-dim">oturuma bakılıyor…</p>}
      {h.asama === "cikis" && <Giris h={h} />}
      {h.asama === "dustu" && <Dustu h={h} />}
      {h.asama === "baska" && <BaskaHesap h={h} />}
      {h.asama === "giris" && <Girdi h={h} />}

      <p className="mt-10 font-mono text-[11px] text-dim">
        <Link href="/gizlilik" className="underline underline-offset-4">
          gizlilik ve kvkk aydınlatma metni
        </Link>
      </p>
    </>
  );
}

function GoogleDugmesi() {
  const [gidiyor, setGidiyor] = useState(false);
  // Next bu sayfayı gizleyip saklıyor; geri dönünce düğme kilitli kalmasın
  useLayoutEffect(() => () => setGidiyor(false), []);
  return (
    <button
      disabled={gidiyor}
      onClick={async () => {
        setGidiyor(true);
        await googleIleGir();
        setTimeout(() => setGidiyor(false), 5000);
      }}
      className="px-btn mt-6 w-full bg-hl py-4 text-lg font-bold text-on disabled:opacity-60"
    >
      {gidiyor ? "google açılıyor…" : "google ile giriş yap ▸"}
    </button>
  );
}

function Hata({ h }: { h: Durum }) {
  return h.is === "hata" && h.mesaj ? (
    <p role="alert" className="mt-4 font-mono text-sm text-red">
      {h.mesaj}
    </p>
  ) : null;
}

function Giris({ h }: { h: Durum }) {
  const n = useCourses()?.length ?? 0;
  return (
    <section>
      <p className="text-lg">bilgisayarda yüklediğin ders telefonunda da açılsın. giriş yapmazsan her şey eskisi gibi bu cihazda kalır.</p>
      <ul className="mt-5 border-[3px] border-line bg-panel">
        {[
          n ? `bu cihazdaki ${n} ders hesabına eklenir` : "hesabındaki dersler bu cihaza iner",
          "slaytların metni, sorular, notlar, seri ve rövanşlar hesabında saklanır",
          "dosyanın kendisi yüklenmez",
        ].map((t, i) => (
          <li key={t} className={`flex gap-3 px-3 py-2.5 ${i > 0 ? "border-t-2 border-line" : ""}`}>
            <span className="text-hlt" aria-hidden>
              ▸
            </span>
            {t}
          </li>
        ))}
      </ul>
      <GoogleDugmesi />
      <Hata h={h} />
      {n > 0 && <p className="mt-4 font-mono text-[11px] leading-relaxed text-dim">bu cihaz başkasınınsa giriş yapma: cihazdaki dersler senin hesabına eklenir.</p>}
    </section>
  );
}

function Dustu({ h }: { h: Durum }) {
  return (
    <section>
      <Kutu baslik="oturumun kapandı">
        <p>dersler hâlâ bu cihazda{h.cihazHesabi && ` (${h.cihazHesabi})`} ama eşitlenmiyor. aynı hesapla girince kaldığı yerden sürer.</p>
      </Kutu>
      <GoogleDugmesi />
      <Hata h={h} />
      <CihazdanKaldir onayla={cikisYap} />
    </section>
  );
}

function BaskaHesap({ h }: { h: Durum }) {
  const n = useCourses()?.length ?? 0;
  return (
    <section>
      <Kutu baslik="bu cihaz başka bir hesaba bağlı">
        <p>
          cihazdaki {n} dersin hesabı: <b className="break-all">{h.cihazHesabi || "bilinmiyor"}</b>. sen <b className="break-all">{h.eposta}</b> ile girdin.
          karışmasın diye hiçbir şey gönderilmedi.
        </p>
      </Kutu>
      <button onClick={girisiGeriAl} className="px-btn mt-6 w-full bg-hl py-3 font-bold text-on">
        vazgeç, girişi geri al
      </button>
      <CihazdanKaldir onayla={() => cihaziDevral(false)} />
      <button
        onClick={() => {
          if (confirm(`cihazdaki ${n} ders ${h.eposta} hesabına eklenecek. dersler senin mi?`)) void cihaziDevral(true);
        }}
        className="mt-5 block font-mono text-xs text-dim underline underline-offset-4"
      >
        bu dersler benim, yeni hesabıma ekle
      </button>
    </section>
  );
}

function CihazdanKaldir({ onayla }: { onayla: () => Promise<void> }) {
  return (
    <button
      onClick={async () => {
        const n = await bekleyenSayisi();
        const uyari = n ? ` hesaba gönderilmemiş ${n} değişiklik kaybolur.` : " hesaptaki kopya durur.";
        if (confirm(`dersler bu cihazdan silinsin mi?${uyari}`)) await onayla();
      }}
      className="mt-6 block w-full border-[3px] border-line py-3 font-mono text-sm text-dim"
    >
      dersleri bu cihazdan kaldır
    </button>
  );
}

const IS: Record<Durum["is"], string> = {
  bos: "bekliyor",
  suruyor: "eşitleniyor…",
  tamam: "eşitlendi ✓",
  cevrimdisi: "çevrimdışı · bağlantı gelince eşitlenecek",
  hata: "eşitlenemedi",
};

function Girdi({ h }: { h: Durum }) {
  const n = useCourses()?.length ?? 0;
  const [cikiyor, setCikiyor] = useState(false);

  async function cik() {
    setCikiyor(true);
    await esitle();
    const kalan = await bekleyenSayisi();
    const soru = kalan
      ? `${kalan} değişiklik hesabına gönderilemedi. şimdi çıkarsan kaybolur. yine de çıkılsın mı?`
      : "dersler bu cihazdan kaldırılacak, hesabında duracak. çıkılsın mı?";
    if (confirm(soru)) await cikisYap();
    else setCikiyor(false);
  }

  return (
    <section>
      <div className="border-[3px] border-line bg-panel p-4">
        <p className="font-mono text-xs text-dim">giriş yapan</p>
        <p className="mt-1 text-lg font-bold break-all">{h.eposta || "hesabın"}</p>
        <div className="mt-3 border-t-2 border-line pt-3 font-mono text-xs" aria-live="polite">
          <p className={h.is === "hata" ? "text-red" : h.is === "tamam" ? "text-green" : "text-hlt"}>{IS[h.is]}</p>
          <p className="mt-1 text-dim">
            {n} ders{h.son ? ` · son eşitleme ${new Date(h.son).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
        </div>
      </div>
      <Hata h={h} />
      <button onClick={() => void esitle()} disabled={h.is === "suruyor" || cikiyor} className="px-btn mt-5 w-full bg-hl py-3 font-bold text-on disabled:opacity-60">
        şimdi eşitle
      </button>
      <button onClick={cik} disabled={cikiyor} className="mt-5 block w-full border-[3px] border-line py-3 font-mono text-sm text-dim">
        {cikiyor ? "çıkılıyor…" : "çıkış yap"}
      </button>
      <HesapSil />
    </section>
  );
}

function HesapSil() {
  const [acik, setAcik] = useState(false);
  const [yazi, setYazi] = useState("");
  const [kalsin, setKalsin] = useState(false);
  const [is, setIs] = useState<"bos" | "siliniyor" | "hata">("bos");
  // sayfa gizlenince (Next durumu saklıyor) onay kutusu açık kalmasın
  useLayoutEffect(
    () => () => {
      setAcik(false);
      setYazi("");
      setIs("bos");
    },
    [],
  );

  if (!acik) {
    return (
      <button onClick={() => setAcik(true)} className="mt-8 font-mono text-xs text-dim underline underline-offset-4">
        hesabımı ve verilerimi sil
      </button>
    );
  }
  return (
    <form
      className="mt-8 border-[3px] border-red bg-panel p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setIs("siliniyor");
        if (!(await hesabiSil(kalsin))) setIs("hata");
      }}
    >
      <p className="font-mono text-xs text-red">geri alınamaz</p>
      <p className="mt-1 leading-snug">
        hesabın ve hesaptaki dersler, slayt metinleri, sorular, notlar ve seri silinir. giriş yaptığın diğer cihazlardaki kopyayı oradan ayrıca kaldırman
        gerekir.
      </p>
      <label className="mt-4 flex items-start gap-3">
        <input type="checkbox" checked={kalsin} onChange={(e) => setKalsin(e.target.checked)} className="mt-1 size-4 accent-(--nq-hl)" />
        <span>dersler bu cihazda kalsın, hesapsız devam edeyim</span>
      </label>
      <label className="mt-4 block font-mono text-xs text-dim">
        onaylamak için &quot;sil&quot; yaz
        <input
          value={yazi}
          onChange={(e) => setYazi(e.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          className="mt-2 block w-full border-[3px] border-line bg-bg px-3 py-2 text-base text-ink"
        />
      </label>
      {is === "hata" && (
        <p role="alert" className="mt-3 font-mono text-sm text-red">
          hesap silinemedi. bağlantını kontrol edip bir daha dene.
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setAcik(false)} className="border-[3px] border-line py-3 font-mono text-sm text-dim">
          vazgeç
        </button>
        <button
          disabled={yazi.trim().toLocaleLowerCase("tr") !== "sil" || is === "siliniyor"}
          className="border-[3px] border-red py-3 font-bold text-red disabled:opacity-40"
        >
          {is === "siliniyor" ? "siliniyor…" : "kalıcı olarak sil"}
        </button>
      </div>
    </form>
  );
}

function Kutu({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <div className="border-[3px] border-red bg-panel p-4">
      <p className="font-mono text-xs text-red">{baslik}</p>
      <div className="mt-1 leading-snug">{children}</div>
    </div>
  );
}
