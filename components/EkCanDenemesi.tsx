"use client";

import Link from "next/link";
import { useState } from "react";
import Boss from "@/components/Boss";
import type { BattleQuestion } from "@/components/BossBattle";
import { ApiError, post } from "@/lib/client";
import { denemeBaslat, denemeKazan, EKCAN_GEREKEN, EKCAN_MAX, EKCAN_SORU } from "@/lib/ekcan";

type Props = {
  courseId: string;
  finalBoss: "vize" | "final";
  rovansTarih: string;
  yanlislar: BattleQuestion[]; // rövanştaki sorular: daha önce yanlış yapılanlar
  boss: string;
  color: string;
  baslik: string;
  konular: string[];
  loadText: () => Promise<string>;
  birikmis: number;
  onBitti: () => void; // rövanşa geç
};

type Asama =
  | { kind: "teklif" }
  | { kind: "yukleniyor" }
  | { kind: "hata"; message: string }
  | { kind: "soru"; sorular: BattleQuestion[]; i: number; dogru: number; secilen: number | null }
  | { kind: "sonuc"; basarili: boolean; dogru: number };

/** Rövanştan önce ek can denemesi: yanlış yapılan soruların kavramlarından 3 zor soru, süresiz; 2'si yeter. */
export default function EkCanDenemesi(p: Props) {
  const [a, setA] = useState<Asama>({ kind: "teklif" });

  async function basla() {
    setA({ kind: "yukleniyor" });
    try {
      const text = await p.loadText();
      if (!text) return setA({ kind: "hata", message: "slayt metni cihazda bulunamadı." });
      const data = await post<{ sorular: BattleQuestion[] }>("/api/sorular", {
        text,
        zorluk: "zor",
        adet: EKCAN_SORU,
        baslik: p.baslik,
        konular: p.konular,
        odak: p.yanlislar.map((q) => q.q),
      });
      const sorular = data.sorular.slice(0, EKCAN_SORU);
      if (sorular.length < EKCAN_SORU) return setA({ kind: "hata", message: "sorular hazırlanamadı, bir daha dene." });
      // şans sorular gelince harcanır; yarıda bırakıp yenilemek o gün yeni şans vermez
      denemeBaslat();
      setA({ kind: "soru", sorular, i: 0, dogru: 0, secilen: null });
    } catch (e) {
      setA({ kind: "hata", message: e instanceof ApiError ? e.message : "sorular hazırlanamadı, bir daha dene." });
    }
  }

  function sec(i: number) {
    if (a.kind !== "soru" || a.secilen !== null) return;
    const q = a.sorular[a.i];
    setA({ ...a, secilen: i, dogru: a.dogru + (i === q.answer ? 1 : 0) });
  }

  function devam() {
    if (a.kind !== "soru") return;
    if (a.i + 1 < a.sorular.length) return setA({ ...a, i: a.i + 1, secilen: null });
    const basarili = a.dogru >= EKCAN_GEREKEN;
    if (basarili) denemeKazan(p.courseId, p.finalBoss, p.rovansTarih);
    setA({ kind: "sonuc", basarili, dogru: a.dogru });
  }

  const gec = (
    <button onClick={p.onBitti} className="border-[3px] border-line py-2.5 text-center font-mono text-sm text-dim">
      geç · rövanşa gir
    </button>
  );

  if (a.kind === "teklif" || a.kind === "yukleniyor" || a.kind === "hata") {
    return (
      <div className="pt-10 text-center">
        <div className="bob inline-block">
          <Boss color={p.color} size={112} />
        </div>
        <p className="mt-4 font-mono text-xs text-hlt">rövanştan önce · ek can</p>
        <p className="mt-2 text-2xl font-bold">ek canı hak et.</p>
        <p className="mt-3 leading-snug text-dim">
          yanlış yaptığın soruların zor hali: {EKCAN_SORU} soru, {EKCAN_GEREKEN}&apos;sini bilirsen altın kalp senin. süre yok.
        </p>
        <Kalpler n={p.birikmis} />
        <p className="mt-1 font-mono text-[11px] text-dim">
          altın kalpler birikir (en çok {EKCAN_MAX}); kırmızılar bitince devreye girer.
        </p>
        {a.kind === "hata" && <p className="mt-4 text-red">{a.message}</p>}
        <div className="mt-6 grid gap-3">
          <button
            onClick={basla}
            disabled={a.kind === "yukleniyor"}
            className="px-btn bg-hl py-3 font-bold text-on disabled:opacity-60"
          >
            {a.kind === "yukleniyor" ? "sorular hazırlanıyor…" : a.kind === "hata" ? "tekrar dene" : "ek canı dene ▸"}
          </button>
          {gec}
        </div>
      </div>
    );
  }

  if (a.kind === "soru") {
    const q = a.sorular[a.i];
    return (
      <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
        <div className="flex items-center justify-between font-mono text-xs text-dim">
          <span>ek can · zor</span>
          <span>
            soru {a.i + 1}/{a.sorular.length} · doğru {a.dogru}
          </span>
        </div>
        <p className="mt-6 text-xl leading-snug font-bold">{q.q}</p>
        <div className="mt-5 grid gap-3">
          {q.options.map((opt, i) => {
            let style = "bg-panel";
            if (a.secilen !== null) {
              if (i === q.answer) style = "bg-green text-bg border-green";
              else if (i === a.secilen) style = "bg-red text-bg border-red";
              else style = "bg-panel opacity-50";
            }
            return (
              <button key={i} onClick={() => sec(i)} className={`px-btn w-full px-4 py-3 text-left text-base font-medium ${style}`}>
                <span className="mr-3 font-mono text-xs opacity-70">{"abcd"[i]}</span>
                {opt}
              </button>
            );
          })}
        </div>
        {a.secilen !== null && (
          <div className="pop mt-4 border-[3px] border-line bg-panel p-3">
            {q.why && <p className="leading-snug">{q.why}</p>}
            {q.page && <p className="mt-1 font-mono text-[11px] text-dim">slayt · s. {q.page}</p>}
            <button onClick={devam} className="px-btn mt-3 w-full bg-hl py-2.5 font-bold text-on">
              {a.i + 1 < a.sorular.length ? "devam ▸" : "sonuç ▸"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pt-10 text-center">
      <div className={a.basarili ? "kizar inline-block" : "inline-block"}>
        <Boss color={a.basarili ? "#ff5454" : p.color} size={112} dim={!a.basarili} />
      </div>
      <p className="mt-4 font-mono text-xs text-dim">
        {a.dogru}/{EKCAN_SORU} doğru
      </p>
      {a.basarili ? (
        <>
          <p className="pop mt-2 text-3xl font-bold">
            <span className="hl">{p.boss} kızdı.</span>
          </p>
          <p className="mt-3 text-dim">ek can senin: altın kalp rövanşta seni bekliyor.</p>
          <Kalpler n={p.birikmis} />
        </>
      ) : (
        <>
          <p className="mt-2 text-3xl font-bold">ek can bu sefer yok.</p>
          <p className="mt-3 text-dim">yarın yeni {EKCAN_SORU} soruyla tekrar dene. rövanşa şimdi normal canla girebilirsin.</p>
        </>
      )}
      <div className="mt-8 grid gap-3">
        <button onClick={p.onBitti} className="px-btn bg-hl py-3 font-bold text-on">
          rövanşa gir ▸
        </button>
        <Link href="/" className="border-[3px] border-line py-2.5 text-center font-mono text-sm text-dim">
          sonra · haritaya dön
        </Link>
      </div>
    </div>
  );
}

function Kalpler({ n }: { n: number }) {
  return (
    <p className="mt-4 flex items-center justify-center gap-2" aria-label={`biriken ek can: ${n}/${EKCAN_MAX}`}>
      {Array.from({ length: EKCAN_MAX }, (_, i) => (
        <span key={i} className={`text-2xl leading-none ${i < n ? "altin-kalp" : "text-line"}`}>
          ♥
        </span>
      ))}
    </p>
  );
}
