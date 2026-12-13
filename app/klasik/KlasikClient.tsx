"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Boss from "@/components/Boss";
import { SeriSatiri } from "@/components/BossBattle";
import HpBar from "@/components/HpBar";
import { ApiError, cacheDel, cacheGet, cacheSet, post } from "@/lib/client";
import { useCourses } from "@/lib/courses";
import {
  adetFor,
  CAN_SORU_BASI,
  etiket,
  ISKA,
  KLASIK,
  KLASIK_CAN,
  TAM_ISABET,
  type Durum,
  type KlasikSoru,
  type Puan,
} from "@/lib/klasik";
import { recordWin } from "@/lib/seri";
import { loadTargetText, resolveTarget } from "@/lib/target";

const LOADING = ["slayt okunuyor", "sorular yazılıyor", "örnek cevaplar hazırlanıyor", "hoca kalemini açıyor"];

type State = { kind: "loading" } | { kind: "ready"; sorular: KlasikSoru[]; round: number } | { kind: "error"; message: string };

export default function KlasikClient() {
  const sp = useSearchParams();
  const d = sp.get("d") ?? "";
  const b = sp.get("b") ?? "";
  const z = sp.get("z") ?? "";
  const courses = useCourses();
  const course = courses?.find((c) => c.id === d);
  const target = course ? resolveTarget(course, b) : null;
  const zorluk = KLASIK.find((x) => x.id === z) ?? KLASIK[1];
  const big = target?.kind !== "bolum";
  const adet = adetFor(zorluk, big);
  const cacheKey = target ? `klasik:${target.key}:${zorluk.id}` : "";

  const [state, setState] = useState<State>({ kind: "loading" });
  const [tick, setTick] = useState(0);

  const load = useCallback(
    async (fresh: boolean) => {
      if (!target) return;
      if (fresh) cacheDel(cacheKey);
      const cached = cacheGet<KlasikSoru[]>(cacheKey);
      if (cached?.length) return setState((s) => ({ kind: "ready", sorular: cached, round: s.kind === "ready" ? s.round + 1 : 0 }));
      setState({ kind: "loading" });
      try {
        const text = await loadTargetText(target);
        if (!text) return setState({ kind: "error", message: "bu haftanın slayt metni cihazda bulunamadı. pdf'i yeniden yükle." });
        const data = await post<{ sorular: KlasikSoru[] }>("/api/klasik", {
          text,
          zorluk: zorluk.id,
          adet,
          baslik: target.kind === "bolum" ? target.title : `${target.label}: ${target.bolumler.map((x) => x.baslik).join(", ")}`,
          konular: target.bolumler.flatMap((x) => x.konular),
        });
        cacheSet(cacheKey, data.sorular);
        setState((s) => ({ kind: "ready", sorular: data.sorular, round: s.kind === "ready" ? s.round + 1 : 0 }));
      } catch (e) {
        setState({ kind: "error", message: e instanceof ApiError ? e.message : "sorular hazırlanamadı, bir daha dene." });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cacheKey],
  );

  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => load(false), 0); // ilk boyamadan sonra başlat
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    if (state.kind !== "loading") return;
    const t = setInterval(() => setTick((n) => n + 1), 1300);
    return () => clearInterval(t);
  }, [state.kind]);

  if (courses === null) return null;
  if (!course || !target) {
    return (
      <div className="pt-16 text-center">
        <p className="text-2xl font-bold">bu bölüm bulunamadı.</p>
        <p className="mt-2 text-dim">silinmiş ya da metni bu cihazda kayıtlı değil.</p>
        <Link href="/" className="px-btn mt-8 block bg-hl py-3 font-bold text-on">
          haritaya dön
        </Link>
      </div>
    );
  }

  if (state.kind === "loading") {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center" aria-live="polite">
        <div className="bob">
          <Boss color={target.color} size={120} />
        </div>
        <p className="mt-6 font-mono text-sm text-hlt">{LOADING[tick % LOADING.length]}…</p>
        <p className="mt-2 font-mono text-xs text-dim">
          klasik · {zorluk.label} · {adet} soru
        </p>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="pt-16 text-center">
        <Boss color={target.color} size={96} dim />
        <p className="mt-6 text-xl font-bold">{state.message}</p>
        <button onClick={() => load(true)} className="px-btn mt-8 w-full bg-hl py-3 font-bold text-on">
          tekrar dene
        </button>
        <Link href="/" className="mt-4 block font-mono text-sm text-dim underline underline-offset-4">
          haritaya dön
        </Link>
      </div>
    );
  }

  return (
    <KlasikSavas
      key={state.round}
      sorular={state.sorular}
      title={target.title}
      boss={target.boss}
      color={target.color}
      big={big}
      label={`klasik · ${target.label} · ${zorluk.label}`}
      zor={zorluk.id === "zor"}
      onNew={() => load(true)}
    />
  );
}

type Phase = "yaz" | "puanlaniyor" | "sonuc" | "won" | "lost";

function KlasikSavas({
  sorular,
  title,
  boss,
  color,
  big,
  label,
  zor,
  onNew,
}: {
  sorular: KlasikSoru[];
  title: string;
  boss: string;
  color: string;
  big: boolean;
  label: string;
  zor: boolean; // zor zorlukta: yenince kalkan kazandırır (gün 17 oylaması)
  onNew: () => void;
}) {
  const maxHp = sorular.length * CAN_SORU_BASI;
  const [i, setI] = useState(0);
  const [hp, setHp] = useState(maxHp);
  const [hearts, setHearts] = useState(KLASIK_CAN);
  const [phase, setPhase] = useState<Phase>("yaz");
  const [cevap, setCevap] = useState("");
  const [sonuc, setSonuc] = useState<Puan | null>(null);
  const [hata, setHata] = useState("");
  const [puanlar, setPuanlar] = useState<number[]>([]);
  const [hit, setHit] = useState(0);
  const [hurt, setHurt] = useState(0);
  const [run, setRun] = useState(0);
  const sending = useRef(false);

  const q = sorular[i];
  const ortalama = puanlar.length ? Math.round(puanlar.reduce((a, x) => a + x, 0) / puanlar.length) : 0;

  function uygula(p: Puan) {
    setSonuc(p);
    setPuanlar((list) => [...list, p.puan]);
    if (p.puan > 0) {
      setHp((h) => Math.max(0, h - p.puan));
      setHit((n) => n + 1);
    }
    if (p.puan < ISKA) {
      setHearts((h) => h - 1);
      setHurt((n) => n + 1);
    }
    setPhase("sonuc");
  }

  async function gonder(bos = false) {
    if (sending.current || phase !== "yaz") return;
    setHata("");
    if (bos) {
      return uygula({ puan: 0, noktalar: q.noktalar.map(() => "yok"), hata: "", geri: "sorun değil, örnek cevabı oku; bir dahakine yazarsın." });
    }
    sending.current = true;
    setPhase("puanlaniyor");
    try {
      const p = await post<Puan>("/api/puanla", { soru: q.q, cevap: q.cevap, noktalar: q.noktalar, ogrenci: cevap });
      uygula(p);
    } catch (e) {
      setHata(e instanceof ApiError ? e.message : "cevap puanlanamadı, bir daha dene.");
      setPhase("yaz");
    } finally {
      sending.current = false;
    }
  }

  function devam() {
    if (hp <= 0) {
      recordWin(zor);
      return setPhase("won");
    }
    if (hearts <= 0 || i + 1 >= sorular.length) return setPhase("lost");
    setI(i + 1);
    setCevap("");
    setSonuc(null);
    setPhase("yaz");
  }

  function tekrar() {
    setI(0);
    setHp(maxHp);
    setHearts(KLASIK_CAN);
    setCevap("");
    setSonuc(null);
    setHata("");
    setPuanlar([]);
    setPhase("yaz");
    setRun((n) => n + 1);
  }

  const bitti = phase === "won" || phase === "lost";
  const sonSoru = i + 1 >= sorular.length;

  return (
    <div key={run} className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <div className="flex items-center justify-between gap-3 font-mono text-xs text-dim">
        <Link href="/" className="shrink-0 py-2 pr-4">
          ◂ harita
        </Link>
        <span className="truncate">
          {label} · {title}
        </span>
      </div>

      <div className="mt-4 flex flex-col items-center">
        <div key={`h${hit}`} className={hit ? "shake" : ""}>
          <div className={phase === "won" ? "opacity-0 transition-opacity duration-700" : "bob"}>
            <Boss color={color} size={big ? 140 : 112} flash={phase === "sonuc" && (sonuc?.puan ?? 0) >= TAM_ISABET} />
          </div>
        </div>
        <p className="mt-3 text-xl font-bold">{boss}</p>
        <div className="mt-3 w-full">
          <HpBar value={hp} max={maxHp} label="boss" />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div key={`p${hurt}`} className={`flex items-center gap-2 ${hurt ? "shake" : ""}`}>
          <span className="font-mono text-xs text-dim">sen</span>
          {Array.from({ length: KLASIK_CAN }, (_, k) => (
            <span key={k} className={`text-xl leading-none ${k < hearts ? "text-red" : "text-line"}`}>
              ♥
            </span>
          ))}
        </div>
        {!bitti && (
          <span className="font-mono text-xs text-dim">
            soru {i + 1}/{sorular.length}
          </span>
        )}
      </div>

      {!bitti && q && (
        <div className="mt-5 flex flex-1 flex-col">
          <p className="text-xl leading-snug font-bold">{q.q}</p>

          {(phase === "yaz" || phase === "puanlaniyor") && (
            <>
              <label htmlFor="cevap" className="sr-only">
                cevabın
              </label>
              <textarea
                id="cevap"
                value={cevap}
                onChange={(e) => setCevap(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) gonder();
                }}
                disabled={phase === "puanlaniyor"}
                maxLength={1500}
                rows={6}
                placeholder="cevabını kendi cümlelerinle yaz…"
                className="mt-4 w-full resize-y border-[3px] border-line bg-panel p-3 text-base leading-relaxed outline-none placeholder:text-dim focus:border-hlt disabled:opacity-60"
              />
              <div className="mt-1 flex justify-between font-mono text-[11px] text-dim">
                <span>{phase === "puanlaniyor" ? "hoca okuyor…" : "2-5 cümle yeter"}</span>
                <span>{cevap.length}/1500</span>
              </div>
              {hata && <p className="mt-2 font-mono text-xs text-red">{hata}</p>}
              <button
                onClick={() => gonder()}
                disabled={phase === "puanlaniyor" || cevap.trim().length < 4}
                className="px-btn mt-4 w-full bg-hl py-3 font-bold text-on disabled:opacity-40"
              >
                {phase === "puanlaniyor" ? "puanlanıyor…" : "cevabı gönder ▸"}
              </button>
              <button
                onClick={() => gonder(true)}
                disabled={phase === "puanlaniyor"}
                className="mt-3 font-mono text-sm text-dim underline underline-offset-4 disabled:opacity-40"
              >
                bilmiyorum, cevabı göster
              </button>
            </>
          )}

          {phase === "sonuc" && sonuc && <SonucKarti soru={q} sonuc={sonuc} />}
          {phase === "sonuc" && (
            <button onClick={devam} className="px-btn mt-4 w-full bg-hl py-3 font-bold text-on">
              {hp <= 0 ? "boss düştü ▸" : hearts <= 0 ? "sonucu gör ▸" : sonSoru ? "sonucu gör ▸" : "sıradaki soru ▸"}
            </button>
          )}
        </div>
      )}

      {bitti && (
        <div className="pop mt-8 text-center">
          <p className="text-4xl font-bold">
            {phase === "won" ? <span className="hl">{boss} yenildi.</span> : hearts <= 0 ? "canın bitti." : "boss ayakta kaldı."}
          </p>
          <p className="mt-3 text-dim">
            ortalama puanın <span className="font-bold text-ink">{ortalama}</span>
            {phase === "won" ? ". yazılıya hazırsın." : `. boss'u devirmek için ortalama ${CAN_SORU_BASI} lazım.`}
          </p>
          {phase === "won" && <SeriSatiri zor={zor} />}
          <div className="mt-8 grid gap-3">
            {phase === "won" ? (
              <Link href="/" className="px-btn block bg-hl py-3 font-bold text-on">
                haritaya dön
              </Link>
            ) : (
              <button onClick={tekrar} className="px-btn bg-hl py-3 font-bold text-on">
                aynı sorularla tekrar
              </button>
            )}
            <button onClick={onNew} className="font-mono text-sm text-dim underline underline-offset-4">
              yeni sorularla savaş
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const DURUM: Record<Durum, { isaret: string; renk: string }> = {
  var: { isaret: "✓", renk: "text-green" },
  kismen: { isaret: "~", renk: "text-hlt" },
  yok: { isaret: "✗", renk: "text-red" },
};

function SonucKarti({ soru, sonuc }: { soru: KlasikSoru; sonuc: Puan }) {
  const renk = sonuc.puan >= TAM_ISABET ? "text-green" : sonuc.puan >= ISKA ? "text-hlt" : "text-red";
  return (
    <div className="pop mt-4 border-[3px] border-line bg-panel p-4" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className={`text-4xl leading-none font-bold ${renk}`}>
          {sonuc.puan}
          <span className="text-base text-dim">/100</span>
        </p>
        <p className={`font-mono text-xs ${renk}`}>{etiket(sonuc.puan)}</p>
      </div>

      <ul className="mt-4 grid gap-1.5">
        {soru.noktalar.map((n, k) => {
          const d = DURUM[sonuc.noktalar[k] ?? "yok"];
          return (
            <li key={k} className="flex gap-2 leading-snug">
              <span className={`w-4 shrink-0 font-mono font-bold ${d.renk}`}>{d.isaret}</span>
              <span>{n}</span>
            </li>
          );
        })}
      </ul>

      {sonuc.hata && <p className="mt-3 leading-snug text-red">{sonuc.hata}</p>}
      {sonuc.geri && <p className="mt-3 leading-snug text-dim">{sonuc.geri}</p>}

      <details className="mt-3 border-t-2 border-line pt-3" open={sonuc.puan < TAM_ISABET}>
        <summary className="cursor-pointer font-mono text-xs text-hlt">örnek cevap</summary>
        <p className="mt-2 leading-relaxed">{soru.cevap}</p>
        {soru.page && <p className="mt-1 font-mono text-[11px] text-dim">slayt · s. {soru.page}</p>}
      </details>
    </div>
  );
}
