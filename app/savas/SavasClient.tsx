"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Boss from "@/components/Boss";
import BossBattle, { type BattleQuestion } from "@/components/BossBattle";
import { ZORLUK } from "@/components/CourseView";
import { ApiError, cacheDel, cacheGet, cacheSet, post } from "@/lib/client";
import { markTemiz, useCourses } from "@/lib/courses";
import { loadTargetText, resolveTarget } from "@/lib/target";

const LOADING = ["slayt okunuyor", "sorular yazılıyor", "çeldiriciler hazırlanıyor", "boss ısınıyor"];

type State = { kind: "loading" } | { kind: "ready"; questions: BattleQuestion[]; round: number } | { kind: "error"; message: string };

export default function SavasClient() {
  const sp = useSearchParams();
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
        <Link href="/" className="px-btn mt-8 block bg-hl py-3 font-bold text-bg">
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
        <button onClick={() => load(false)} className="px-btn mt-8 w-full bg-hl py-3 font-bold text-bg">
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
      label={`${target.label} · ${zorluk.label}`}
      winText={target.kind === "vize" ? "vizeye hazırsın." : target.kind === "final" ? "finale hazırsın." : "sıradaki haftaya geç."}
      onWin={() => markTemiz(course.id, target.kind === "bolum" ? target.bolumler[0].id : target.kind)}
      onNewQuestions={() => load(true)}
    />
  );
}
