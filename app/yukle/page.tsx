"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { useCihazBagli } from "@/components/Esitleme";
import { BelgeError, extractText, KABUL, turHatasi } from "@/lib/belge";
import { ApiError, post } from "@/lib/client";
import {
  addBolumler,
  createCourse,
  nextHafta,
  setActiveCourse,
  useCourses,
  type Bolum,
} from "@/lib/courses";
import { putText, slicePages } from "@/lib/textStore";

const MAX_MB = 25;

type Step =
  | { kind: "idle" }
  | { kind: "reading"; done: number; total: number }
  | { kind: "thinking"; pages: number }
  | { kind: "error"; message: string };

type Unite = { baslik: string; sayfalar: string; ozet: string; konular: string[]; canavar: string };

const THINKING = ["konular ayrılıyor", "bölümler sıralanıyor", "canavarlar uyanıyor", "harita çiziliyor"];
const NEW = "__yeni";

export default function UploadPage() {
  const router = useRouter();
  const courses = useCourses() ?? [];
  const hesapli = useCihazBagli();
  const input = useRef<HTMLInputElement>(null);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [kapsam, setKapsam] = useState<"hafta" | "donem">("hafta");
  const [hafta, setHafta] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pickError, setPickError] = useState("");
  const [drag, setDrag] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [tick, setTick] = useState(0);

  // varsayılan: en son kullanılan ders, hiç ders yoksa yeni ders
  const selectedId = courseId ?? courses[0]?.id ?? NEW;
  const course = courses.find((c) => c.id === selectedId);
  const weekNo = hafta ?? nextHafta(course);
  const busy = step.kind === "reading" || step.kind === "thinking";

  useEffect(() => {
    if (step.kind !== "thinking") return;
    const t = setInterval(() => setTick((n) => n + 1), 1400);
    return () => clearInterval(t);
  }, [step.kind]);

  function pick(f: File | undefined) {
    setPickError("");
    setStep({ kind: "idle" });
    if (!f) return;
    const hata = turHatasi(f);
    if (hata) return setPickError(hata);
    if (f.size > MAX_MB * 1024 * 1024) return setPickError(`dosya ${MAX_MB} mb'tan büyük.`);
    setFile(f);
  }

  async function build() {
    if (!file || busy) return;
    const dosya = file.name.replace(/\.[a-z0-9]+$/i, "");
    let belge;
    try {
      setStep({ kind: "reading", done: 0, total: 0 });
      belge = await extractText(file, (done, total) => setStep({ kind: "reading", done, total }));
    } catch (e) {
      return setStep({
        kind: "error",
        message: e instanceof BelgeError ? e.message : "dosya açılamadı. bozuk ya da şifreli olabilir.",
      });
    }
    if (belge.chars < 300) {
      return setStep({
        kind: "error",
        message: "bu dosyada yeterli metin yok; taranmış ya da resimlerden oluşuyor olabilir. şimdilik metinli dosyalar çalışıyor.",
      });
    }

    setTick(0);
    setStep({ kind: "thinking", pages: belge.pages });
    try {
      if (kapsam === "hafta") {
        const data = await post<{ ders: string; unite: Unite }>("/api/harita", { text: belge.text, mod: "hafta" });
        const c = course ?? createCourse(data.ders);
        const b: Bolum = { id: crypto.randomUUID(), hafta: weekNo, dosya, metin: true, ...data.unite, sayfalar: data.unite.sayfalar || `1–${belge.pages}` };
        await putText(b.id, belge.text);
        addBolumler(c.id, [b], data.ders);
        setActiveCourse(c.id);
      } else {
        const data = await post<{ ders: string; ozet: string; uniteler: Unite[] }>("/api/harita", {
          text: belge.text,
          mod: "donem",
        });
        const c = course ?? createCourse(data.ders, data.ozet);
        const start = nextHafta(course);
        const bolumler: Bolum[] = [];
        for (const [i, u] of data.uniteler.entries()) {
          const b: Bolum = { id: crypto.randomUUID(), hafta: start + i, dosya, metin: true, ...u };
          await putText(b.id, slicePages(belge.text, u.sayfalar));
          bolumler.push(b);
        }
        addBolumler(c.id, bolumler, data.ders, data.ozet);
        setActiveCourse(c.id);
      }
      // Next bu sayfayı çıkınca silmiyor, gizleyip durumunu saklıyor. Sıfırlanmazsa geri dönünce
      // ekran son yüklemede kilitli kalır. Geçişle aynı anda yapılıyor ki boş form bir an görünmesin.
      startTransition(() => {
        router.push("/");
        setFile(null);
        setStep({ kind: "idle" });
        setCourseId(null);
        setHafta(null);
      });
    } catch (e) {
      setStep({ kind: "error", message: e instanceof ApiError ? e.message : "bir şeyler ters gitti, bir daha dene." });
    }
  }

  return (
    <>
      <header className="mb-8">
        <p className="font-mono text-xs text-dim">not yükle</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          notunu at,
          <br />
          <span className="hl">gerisini bırak.</span>
        </h1>
      </header>

      {/* 1. ders */}
      <p className="font-mono text-xs text-dim">1 · hangi ders?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {courses.map((c) => (
          <Chip key={c.id} on={selectedId === c.id} onClick={() => (setCourseId(c.id), setHafta(null))} disabled={busy}>
            {c.ders}
          </Chip>
        ))}
        <Chip on={selectedId === NEW} onClick={() => (setCourseId(NEW), setHafta(null))} disabled={busy}>
          ＋ yeni ders
        </Chip>
      </div>
      {selectedId === NEW && (
        <p className="mt-2 font-mono text-[11px] text-dim">dersin adını yapay zeka slayttan çıkaracak.</p>
      )}

      {/* 2. kapsam */}
      <p className="mt-7 font-mono text-xs text-dim">2 · ne yüklüyorsun?</p>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Option on={kapsam === "hafta"} onClick={() => setKapsam("hafta")} disabled={busy} title="bir haftanın slaytı" sub="haritaya tek durak eklenir" />
        <Option on={kapsam === "donem"} onClick={() => setKapsam("donem")} disabled={busy} title="tüm dönem notu" sub="bölümlere ayrılır" />
      </div>
      {kapsam === "hafta" && (
        <div className="mt-3 flex items-center justify-between border-[3px] border-line bg-panel px-4 py-2">
          <span className="font-bold">hafta</span>
          <div className="flex items-center gap-4">
            <button disabled={busy || weekNo <= 1} onClick={() => setHafta(weekNo - 1)} className="px-2 text-2xl text-dim" aria-label="önceki hafta">
              −
            </button>
            <span className="w-8 text-center text-2xl font-bold">{weekNo}</span>
            <button disabled={busy || weekNo >= 20} onClick={() => setHafta(weekNo + 1)} className="px-2 text-2xl text-dim" aria-label="sonraki hafta">
              ＋
            </button>
          </div>
        </div>
      )}
      {kapsam === "hafta" && course?.bolumler.some((b) => b.hafta === weekNo) && (
        <p className="mt-2 font-mono text-[11px] text-hlt">{weekNo}. hafta zaten var, yenisiyle değiştirilecek.</p>
      )}

      {/* 3. dosya */}
      <p className="mt-7 font-mono text-xs text-dim">3 · dosya</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files[0]);
        }}
        className={`mt-2 flex w-full flex-col items-center justify-center gap-2 border-[3px] border-dashed px-6 py-10 text-center ${
          drag ? "border-hlt bg-hl/5" : "border-line bg-panel"
        }`}
      >
        <span className="text-4xl leading-none">＋</span>
        <span className="text-lg font-bold">{kapsam === "hafta" ? "haftanın slaytı" : "dönemin notu"}</span>
        <span className="font-mono text-xs text-dim">pdf, powerpoint, word, odp, odt, txt, md · en fazla {MAX_MB} mb</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={KABUL}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <p className="mt-3 font-mono text-[11px] leading-relaxed text-dim">
        dosyanın kendisi yüklenmez; {hesapli ? "içindeki metin hesabında saklanır (diğer cihazlarında da açılsın diye) ve" : "sadece içindeki metin"}{" "}
        yapay zekaya (google gemini) gider. ücretsiz sürümde bu metin google&apos;ın hizmetini geliştirmek için kullanılabilir,
        o yüzden kişisel bilgi içeren dosya yükleme.
      </p>

      {pickError && <p className="mt-4 font-mono text-sm text-red">{pickError}</p>}

      {file && (
        <div className="pop mt-6 border-[3px] border-line bg-panel p-4">
          <p className="font-mono text-xs text-dim">seçilen dosya</p>
          <p className="mt-1 truncate text-lg font-bold">{file.name}</p>
          <p className="font-mono text-xs text-dim">{(file.size / 1024 / 1024).toFixed(1)} mb</p>

          {step.kind === "idle" || step.kind === "error" ? (
            <button onClick={build} className="px-btn mt-4 w-full bg-hl py-3 font-bold text-on">
              {kapsam === "hafta" ? `${weekNo}. haftayı haritaya ekle` : "bölümlere ayır"}
            </button>
          ) : (
            <Progress step={step} tick={tick} />
          )}

          {step.kind === "error" && <p className="mt-3 font-mono text-sm text-red">{step.message}</p>}
        </div>
      )}
    </>
  );
}

function Chip({ on, children, ...rest }: { on: boolean; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={`border-[3px] px-3 py-1.5 font-mono text-xs ${on ? "border-hlt text-hlt" : "border-line text-dim"}`}>
      {children}
    </button>
  );
}

function Option({ on, title, sub, ...rest }: { on: boolean; title: string; sub: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={`border-[3px] p-3 text-left ${on ? "border-hlt bg-hl/5" : "border-line bg-panel"}`}>
      <p className={`font-bold ${on ? "text-hlt" : ""}`}>{title}</p>
      <p className="mt-1 font-mono text-[11px] text-dim">{sub}</p>
    </button>
  );
}

function Progress({ step, tick }: { step: Step; tick: number }) {
  const reading = step.kind === "reading";
  const pct = reading && step.total > 0 ? Math.round((step.done / step.total) * 100) : 0;
  return (
    <div className="mt-4" aria-live="polite">
      <div className="h-4 overflow-hidden border-[3px] border-ink bg-bg">
        {reading ? (
          <div className="h-full bg-hl transition-[width] duration-150" style={{ width: `${pct}%` }} />
        ) : (
          <div className="scan h-full w-1/3 bg-boss" />
        )}
      </div>
      <p className="mt-3 font-mono text-sm">
        {reading
          ? step.total > 0
            ? `sayfalar okunuyor · ${step.done}/${step.total}`
            : "dosya açılıyor"
          : `${THINKING[tick % THINKING.length]}…`}
      </p>
      {step.kind === "thinking" && <p className="mt-1 font-mono text-xs text-dim">{step.pages} sayfa yapay zekada</p>}
    </div>
  );
}
