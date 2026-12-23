"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import Boss from "@/components/Boss";
import HpBar from "@/components/HpBar";
import { recordWin, useSeri } from "@/lib/seri";

export type BattleQuestion = {
  q: string;
  options: string[];
  answer: number; // doğru şıkkın indeksi
  why?: string; // doğru cevabın açıklaması
  page?: string; // slayttaki sayfası
};

type Props = {
  title: string; // bölüm adı
  boss: string; // canavarın adı
  color: string;
  questions: BattleQuestion[];
  hp?: number; // boss canı (varsayılan: soru sayısı)
  final?: boolean;
  label?: string; // üstteki etiket: "bölüm", "hafta 3", "vize"…
  backHref?: string;
  onWin?: () => void;
  zor?: boolean; // zor zorlukta: yenince kalkan kazandırır (gün 17 oylaması)
  winText?: string;
  onNewQuestions?: () => void; // "yeni sorular" (yapay zekayla yeniden üret)
  onLose?: (wrong: BattleQuestion[]) => void; // yanlış yapılan sorular (rövanş için)
  loseActions?: ReactNode; // yenilince "tekrar savaş" yerine gösterilir
  recycle?: boolean; // rövanş: doğru bilinen soru da sıranın sonuna döner, boss canı soru sayısından fazla olabilir
  ekCan?: number; // rövanşta biriken altın kalpler: kırmızılar bitince devreye girer (ek can oylamaları)
  onEkCanHarca?: () => void; // bir altın kalp gidince hemen kaydedilir
};

const HEARTS = 3;
type Phase = "play" | "won" | "lost";

export default function BossBattle({
  title,
  boss,
  color,
  questions,
  hp: maxHpProp,
  final = false,
  label = "bölüm",
  backHref = "/",
  onWin,
  zor = false,
  winText,
  onNewQuestions,
  onLose,
  loseActions,
  recycle = false,
  ekCan = 0,
  onEkCanHarca,
}: Props) {
  const maxHp = recycle ? Math.max(1, maxHpProp ?? questions.length) : Math.min(maxHpProp ?? questions.length, questions.length);
  // yanlış bilinen soru sıranın sonuna geri döner
  const [queue, setQueue] = useState<BattleQuestion[]>(questions);
  const [hp, setHp] = useState(maxHp);
  const [hearts, setHearts] = useState(HEARTS);
  const [altin] = useState(ekCan); // savaş başındaki altın kalp sayısı (harcandıkça ekCan küçülür)
  const [gold, setGold] = useState(ekCan);
  const [picked, setPicked] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false); // yanlış cevapta açıklama okunuyor
  const [hit, setHit] = useState(0);
  const [hurt, setHurt] = useState(0);
  const [phase, setPhase] = useState<Phase>("play");
  const wrong = useRef<BattleQuestion[]>([]);

  const q = queue[0];

  function advance(correct: boolean) {
    setPicked(null);
    setWaiting(false);
    if (correct) {
      const next = hp - 1;
      setHp(next);
      setQueue((qs) => (recycle ? [...qs.slice(1), qs[0]] : qs.slice(1)));
      if (next <= 0) {
        recordWin(zor);
        onWin?.();
        setPhase("won");
      }
    } else {
      // önce kırmızı kalpler gider, sonra altınlar
      const red = hearts > 0 ? hearts - 1 : 0;
      const goldLeft = hearts > 0 ? gold : gold - 1;
      setHearts(red);
      if (goldLeft !== gold) {
        setGold(goldLeft);
        onEkCanHarca?.();
      }
      setQueue((qs) => [...qs.slice(1), qs[0]]);
      if (red + goldLeft <= 0) {
        onLose?.(wrong.current);
        setPhase("lost");
      }
    }
  }

  function answer(i: number) {
    if (picked !== null || phase !== "play") return;
    setPicked(i);
    const correct = i === q.answer;
    if (correct) {
      setHit((n) => n + 1);
      setTimeout(() => advance(true), 700);
    } else {
      wrong.current = [...wrong.current, q];
      setHurt((n) => n + 1);
      // açıklama varsa okusun diye bekle, yoksa kısa süre sonra devam
      if (q.why) setWaiting(true);
      else setTimeout(() => advance(false), 1300);
    }
  }

  function restart() {
    setQueue(questions);
    setHp(maxHp);
    setHearts(HEARTS);
    setGold(ekCan);
    setPicked(null);
    setWaiting(false);
    setPhase("play");
    wrong.current = [];
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <div className="flex items-center justify-between gap-3 font-mono text-xs text-dim">
        <Link href={backHref} className="shrink-0 py-2 pr-4">
          ◂ harita
        </Link>
        <span className="truncate">
          {label} · {title}
        </span>
      </div>

      <div className="mt-4 flex flex-col items-center">
        <div key={`h${hit}`} className={hit ? "shake" : ""}>
          <div className={phase === "won" ? "opacity-0 transition-opacity duration-700" : "bob"}>
            <Boss color={color} size={final ? 168 : 136} flash={picked !== null && picked === q?.answer} />
          </div>
        </div>
        <p className="mt-3 text-xl font-bold">{boss}</p>
        <div className="mt-3 w-full">
          <HpBar value={hp} max={maxHp} label="boss" />
        </div>
      </div>

      <div key={`p${hurt}`} className={`mt-4 flex items-center gap-2 ${hurt ? "shake" : ""}`}>
        <span className="font-mono text-xs text-dim">sen</span>
        {Array.from({ length: HEARTS }, (_, i) => (
          <span key={i} className={`text-xl leading-none ${i < hearts ? "text-red" : "text-line"}`}>
            ♥
          </span>
        ))}
        {Array.from({ length: altin }, (_, i) => (
          <span
            key={`g${i}`}
            className={`text-xl leading-none ${i < gold ? "altin-kalp" : "text-line"}`}
            aria-label={i < gold ? "ek can" : undefined}
          >
            ♥
          </span>
        ))}
      </div>

      {phase === "play" && q && (
        <div className="mt-5 flex flex-1 flex-col">
          <p className="text-xl leading-snug font-bold">{q.q}</p>
          <div className="mt-5 grid gap-3">
            {q.options.map((opt, i) => {
              let style = "bg-panel";
              if (picked !== null) {
                if (i === q.answer) style = "bg-green text-bg border-green";
                else if (i === picked) style = "bg-red text-bg border-red";
                else style = "bg-panel opacity-50";
              }
              return (
                <button
                  key={i}
                  onClick={() => answer(i)}
                  className={`px-btn w-full px-4 py-3 text-left text-base font-medium ${style}`}
                >
                  <span className="mr-3 font-mono text-xs opacity-70">{"abcd"[i]}</span>
                  {opt}
                </button>
              );
            })}
          </div>
          {waiting && (
            <div className="pop mt-4 border-[3px] border-line bg-panel p-3">
              <p className="leading-snug">{q.why}</p>
              {q.page && <p className="mt-1 font-mono text-[11px] text-dim">slayt · s. {q.page}</p>}
              <button onClick={() => advance(false)} className="px-btn mt-3 w-full bg-hl py-2.5 font-bold text-on">
                devam ▸
              </button>
            </div>
          )}
        </div>
      )}

      {phase !== "play" && (
        <div className="pop mt-8 text-center">
          <p className="text-4xl font-bold">
            {phase === "won" ? <span className="hl">{boss} yenildi.</span> : "canın bitti."}
          </p>
          <p className="mt-3 text-dim">
            {phase === "won"
              ? (winText ?? (final ? "sınava hazırsın." : "sıradaki bölüm açıldı."))
              : loseActions
                ? "boss bu eli aldı."
                : "yanlış bildiklerin bir sonraki denemede yine gelecek."}
          </p>
          {phase === "won" && <SeriSatiri zor={zor} />}
          <div className="mt-8 grid gap-3">
            {phase === "won" ? (
              <Link href={backHref} className="px-btn block bg-hl py-3 font-bold text-on">
                haritaya dön
              </Link>
            ) : (
              (loseActions ?? (
                <button onClick={restart} className="px-btn bg-hl py-3 font-bold text-on">
                  tekrar savaş
                </button>
              ))
            )}
            {onNewQuestions && (
              <button onClick={onNewQuestions} className="font-mono text-sm text-dim underline underline-offset-4">
                yeni sorularla savaş
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Kazanma ekranındaki seri satırı (klasik soru ekranı da kullanıyor). */
export function SeriSatiri({ zor = false }: { zor?: boolean }) {
  const seri = useSeri();
  if (!seri || seri.gun === 0) return null;
  return (
    <p className="mt-4 font-mono text-sm">
      <span className="text-hlt">seri: {seri.gun} gün</span>
      {seri.gun === 1 ? <span className="text-dim"> · yarın da bir boss yen, seri uzasın</span> : null}
      {zor && seri.kalkan === "hazir" ? <span className="text-dim"> · zor boss: kalkan hazır</span> : null}
    </p>
  );
}
