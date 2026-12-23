"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Boss from "@/components/Boss";
import BossBattle, { type BattleQuestion } from "@/components/BossBattle";
import { ZORLUK } from "@/components/CourseView";
import EkCanDenemesi from "@/components/EkCanDenemesi";
import { ApiError, cacheDel, cacheGet, cacheSet, post } from "@/lib/client";
import { markTemiz, useCourses } from "@/lib/courses";
import { denemeAcik, ekCanHarca, useEkCan } from "@/lib/ekcan";
import { CAN_CARPANI, clearRovans, ROVANS_DONUS, ROVANS_SIFAT, saveRovans, useRovans, type Rovans } from "@/lib/rovans";
import { loadTargetText, resolveTarget } from "@/lib/target";

const LOADING = ["slayt okunuyor", "sorular yazılıyor", "çeldiriciler hazırlanıyor", "boss ısınıyor"];

type State = { kind: "loading" } | { kind: "ready"; questions: BattleQuestion[]; round: number } | { kind: "error"; message: string };

export default function SavasClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const d = sp.get("d") ?? "";
  const b = sp.get("b") ?? "";
  const z = sp.get("z") ?? "";
  const courses = useCourses();
  const course = courses?.find((c) => c.id === d);
  const target = course ? resolveTarget(course, b) : null;
  const zorluk = ZORLUK.find((x) => x.id === z) ?? ZORLUK[1];
  const big = target?.kind !== "bolum";
  const hp = zorluk.hp + (big ? 2 : 0);
  const cacheKey = target ? `soru:${target.key}:${zorluk.id}` : "";
  const finalBoss = target && target.kind !== "bolum" ? target.kind : null;
  const rovans = useRovans(d, b === "final" ? "final" : "vize");
  const rematch = sp.get("r") === "1" && !!finalBoss;
  const [rematchRun, setRematchRun] = useState(0);
  const [kazanilan, setKazanilan] = useState<Rovans | null>(null);
  const ekCan = useEkCan();
  const [ekAsama, setEkAsama] = useState<"karar" | "deneme" | "savas">("karar"); // rövanştan önce ek can denemesi

  const [state, setState] = useState<State>({ kind: "loading" });
  const [tick, setTick] = useState(0);

  const load = useCallback(
    async (fresh: boolean) => {
      if (!target) return;
      if (fresh) cacheDel(cacheKey);
      const cached = cacheGet<BattleQuestion[]>(cacheKey);
      if (cached?.length) return setState((s) => ({ kind: "ready", questions: cached, round: s.kind === "ready" ? s.round + 1 : 0 }));
      setState({ kind: "loading" });
      try {
        const text = await loadTargetText(target);
        if (!text) return setState({ kind: "error", message: "bu haftanın slayt metni cihazda bulunamadı. pdf'i yeniden yükle." });
        const data = await post<{ sorular: BattleQuestion[] }>("/api/sorular", {
          text,
          zorluk: zorluk.id,
          adet: Math.min(12, hp + 2),
          baslik: target.kind === "bolum" ? target.title : `${target.label}: ${target.bolumler.map((x) => x.baslik).join(", ")}`,
          konular: target.bolumler.flatMap((x) => x.konular),
        });
        cacheSet(cacheKey, data.sorular);
        setState((s) => ({ kind: "ready", questions: data.sorular, round: s.kind === "ready" ? s.round + 1 : 0 }));
      } catch (e) {
        setState({ kind: "error", message: e instanceof ApiError ? e.message : "sorular hazırlanamadı, bir daha dene." });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cacheKey],
  );

  useEffect(() => {
    if (!target || rematch) return;
    const t = setTimeout(() => load(false), 0); // ilk boyamadan sonra başlat
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, rematch]);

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

  // Final boss yenerse: yanlış yapılan sorular rövanşa kalır, ne zaman girileceğini oyuncu seçer.
  const rovansUrl = (zz: string) => `/savas?d=${course.id}&b=${b}&z=${zz}&r=1`;
  const loseActions = finalBoss ? (
    <RovansKutusu
      count={rovans?.sorular.length ?? 0}
      onNow={() => {
        if (!rovans) return;
        router.replace(rovansUrl(rovans.zorluk));
        setRematchRun((n) => n + 1);
        setEkAsama("karar");
      }}
    />
  ) : undefined;

  if (rematch && finalBoss) {
    // Kazanınca rövanş silinir; kazanma ekranı "bekleyen rövanş yok"a dönmesin diye savaşılan rövanş tutulur.
    const aktif = rovans ?? kazanilan;
    if (!aktif) {
      return (
        <div className="pt-16 text-center">
          <Boss color={target.color} size={96} dim />
          <p className="mt-6 text-2xl font-bold">bekleyen rövanş yok.</p>
          <p className="mt-2 text-dim">bu boss&apos;u yendin ya da henüz seni yenmedi.</p>
          <Link href="/" className="px-btn mt-8 block bg-hl py-3 font-bold text-on">
            haritaya dön
          </Link>
        </div>
      );
    }
    const rz = ZORLUK.find((x) => x.id === aktif.zorluk) ?? zorluk;
    if (!ekCan) return null;
    if (ekAsama === "karar") {
      // Karar rövanşa girerken bir kez verilir; savaş sırasında kalp harcanınca ya da yenilince ekran denemeye dönmesin.
      setEkAsama(denemeAcik(ekCan, course.id, finalBoss, aktif.tarih) ? "deneme" : "savas");
      return null;
    }
    if (ekAsama === "deneme") {
      return (
        <EkCanDenemesi
          key={`e${rematchRun}`}
          courseId={course.id}
          finalBoss={finalBoss}
          rovansTarih={aktif.tarih}
          yanlislar={aktif.sorular}
          boss={target.boss}
          color={target.color}
          baslik={`${target.label}: ${target.bolumler.map((x) => x.baslik).join(", ")}`}
          konular={target.bolumler.flatMap((x) => x.konular)}
          loadText={() => loadTargetText(target)}
          birikmis={ekCan.can}
          onBitti={() => setEkAsama("savas")}
        />
      );
    }
    return (
      <BossBattle
        key={`r${rematchRun}`}
        title={target.title}
        boss={ROVANS_SIFAT ? `${ROVANS_SIFAT} ${target.boss}` : target.boss}
        color={target.color}
        questions={aktif.sorular}
        hp={Math.max(1, Math.round((rz.hp + 2) * CAN_CARPANI))}
        recycle
        ekCan={ekCan.can}
        onEkCanHarca={() => ekCanHarca()}
        final
        zor={rz.id === "zor"}
        label={`rövanş · ${rz.label}`}
        winText={finalBoss === "vize" ? "rövanşı aldın. vizeye hazırsın." : "rövanşı aldın. finale hazırsın."}
        onWin={() => {
          setKazanilan(aktif);
          clearRovans(course.id, finalBoss);
          markTemiz(course.id, finalBoss);
        }}
        onLose={(wrong) => saveRovans(course.id, finalBoss, wrong, rz.id)}
        loseActions={loseActions}
      />
    );
  }

  if (state.kind === "loading") {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center" aria-live="polite">
        <div className="bob">
          <Boss color={target.color} size={120} />
        </div>
        <p className="mt-6 text-xl font-bold">{target.boss} hazırlanıyor</p>
        <div className="mt-5 h-4 w-56 overflow-hidden border-[3px] border-ink bg-bg">
          <div className="scan h-full w-1/3 bg-boss" />
        </div>
        <p className="mt-3 font-mono text-sm text-dim">{LOADING[tick % LOADING.length]}…</p>
        <p className="mt-1 font-mono text-xs text-dim">
          {zorluk.label} · {hp} can
        </p>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="pt-16 text-center">
        <Boss color={target.color} size={96} dim />
        <p className="mt-6 text-xl font-bold">{state.message}</p>
        <button onClick={() => load(false)} className="px-btn mt-8 w-full bg-hl py-3 font-bold text-on">
          tekrar dene
        </button>
        <Link href="/" className="mt-4 block font-mono text-sm text-dim underline underline-offset-4">
          haritaya dön
        </Link>
      </div>
    );
  }

  return (
    <BossBattle
      key={state.round}
      title={target.title}
      boss={target.boss}
      color={target.color}
      questions={state.questions}
      hp={hp}
      final={big}
      zor={zorluk.id === "zor"}
      label={`${target.label} · ${zorluk.label}`}
      winText={target.kind === "vize" ? "vizeye hazırsın." : target.kind === "final" ? "finale hazırsın." : "sıradaki haftaya geç."}
      onWin={() => {
        if (finalBoss) clearRovans(course.id, finalBoss);
        markTemiz(course.id, finalBoss ?? target.bolumler[0].id);
      }}
      onLose={finalBoss ? (wrong) => saveRovans(course.id, finalBoss, wrong, zorluk.id) : undefined}
      loseActions={loseActions}
      onNewQuestions={() => load(true)}
    />
  );
}

function RovansKutusu({ count, onNow }: { count: number; onNow: () => void }) {
  return (
    <div className="border-[3px] border-red bg-panel p-4 text-left">
      <p className="font-mono text-xs text-red">rövanş hazır</p>
      <p className="mt-1 leading-snug">
        sadece yanlış yaptığın {count || ""} soruyla. <span className="font-bold">{ROVANS_DONUS}</span>.
      </p>
      <p className="mt-1 font-mono text-[11px] text-dim">ne zaman gireceğine sen karar ver; rövanş haritada bekler.</p>
      <div className="mt-4 grid gap-3">
        <button onClick={onNow} disabled={!count} className="px-btn bg-hl py-3 font-bold text-on disabled:opacity-40">
          şimdi rövanş ▸
        </button>
        <Link href="/" className="border-[3px] border-line py-2.5 text-center font-mono text-sm text-dim">
          sonra · haritaya dön
        </Link>
      </div>
    </div>
  );
}
