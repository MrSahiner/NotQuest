"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NOT_MOD } from "@/components/CourseView";
import { ApiError, cacheDel, cacheGet, cacheSet, post } from "@/lib/client";
import { useCourses } from "@/lib/courses";
import { formulDuz } from "@/lib/formul";
import { Markdown } from "@/lib/md";
import { resolveTarget } from "@/lib/target";
import { getText } from "@/lib/textStore";

type State =
  | { kind: "loading"; done: number; total: number }
  | { kind: "ready"; text: string }
  | { kind: "error"; message: string; partial?: string };

export default function NotClient() {
  const sp = useSearchParams();
  const d = sp.get("d") ?? "";
  const b = sp.get("b") ?? "";
  const m = sp.get("m") ?? "";
  const router = useRouter();
  const courses = useCourses();
  const course = courses?.find((c) => c.id === d);
  const target = course ? resolveTarget(course, b) : null;
  const mod = NOT_MOD.find((x) => x.id === m) ?? NOT_MOD[0];
  const [state, setState] = useState<State>({ kind: "loading", done: 0, total: 1 });
  const [copied, setCopied] = useState(false);
  const run = useRef(0);
  const targetKey = target?.key ?? "";

  async function write(fresh: boolean) {
    if (!target) return;
    const id = ++run.current;
    const list = target.bolumler;
    const many = list.length > 1;
    const parts: string[] = [];
    setState({ kind: "loading", done: 0, total: list.length });
    // her hafta ayrı yazılıp birleşiyor; yazılanlar cihazda saklanıyor
    for (const [i, bolum] of list.entries()) {
      const key = `not:${bolum.id}:${mod.id}`;
      if (fresh) cacheDel(key);
      let note = cacheGet<string>(key);
      if (!note) {
        try {
          const text = await getText(bolum.id);
          if (!text) throw new ApiError(`${bolum.hafta}. haftanın metni cihazda yok, dosyayı yeniden yükle.`);
          const data = await post<{ not: string }>("/api/not", { text, mod: mod.id, baslik: bolum.baslik });
          note = data.not;
          cacheSet(key, note);
        } catch (e) {
          if (id !== run.current) return;
          const message = e instanceof ApiError ? e.message : "not yazılamadı, bir daha dene.";
          return setState({ kind: "error", message, partial: parts.join("\n\n") || undefined });
        }
      }
      if (id !== run.current) return;
      parts.push(many ? `# hafta ${bolum.hafta} · ${bolum.baslik}\n\n${note}` : note);
      setState({ kind: "loading", done: i + 1, total: list.length });
    }
    setState({ kind: "ready", text: parts.join("\n\n") });
  }

  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => write(false), 0); // ilk boyamadan sonra başlat
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, mod.id]);

  if (courses === null) return null;
  if (!course || !target) {
    return (
      <div className="pt-16 text-center">
        <p className="text-2xl font-bold">bu bölüm bulunamadı.</p>
        <Link href="/" className="px-btn mt-8 block bg-hl py-3 font-bold text-on">
          haritaya dön
        </Link>
      </div>
    );
  }

  const text = state.kind === "ready" ? state.text : state.kind === "error" ? (state.partial ?? "") : "";

  return (
    <article>
      <div className="flex items-center justify-between gap-3 font-mono text-xs text-dim print:hidden">
        <Link href="/" className="shrink-0 py-2 pr-4">
          ◂ harita
        </Link>
        <span className="truncate">ders notu · {target.label}</span>
      </div>

      <p className="mt-4 font-mono text-xs text-dim">
        {course.ders} · {target.label}
      </p>
      <h1 className="mt-1 text-3xl leading-tight font-bold tracking-tight">
        <span className="hl box-decoration-clone">{target.kind === "bolum" ? target.title : `${target.label} notu`}</span>
      </h1>

      <div className="mt-5 grid grid-cols-3 gap-2 print:hidden">
        {NOT_MOD.map((x) => (
          <button
            key={x.id}
            onClick={() => router.replace(`/not?d=${course.id}&b=${b}&m=${x.id}`)}
            className={`border-[3px] py-2 text-center ${x.id === mod.id ? "border-hlt text-hlt" : "border-line text-dim"}`}
          >
            <p className="font-bold">{x.label}</p>
            <p className="font-mono text-[10px]">{x.sub}</p>
          </button>
        ))}
      </div>

      {state.kind === "loading" && (
        <div className="mt-10" aria-live="polite">
          <div className="h-4 overflow-hidden border-[3px] border-ink bg-bg">
            {state.total > 1 ? (
              <div className="h-full bg-hl transition-[width]" style={{ width: `${(state.done / state.total) * 100}%` }} />
            ) : (
              <div className="scan h-full w-1/3 bg-boss" />
            )}
          </div>
          <p className="mt-3 font-mono text-sm">
            {mod.label} not yazılıyor{state.total > 1 ? ` · ${state.done}/${state.total} hafta` : "…"}
          </p>
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-8 border-[3px] border-red bg-panel p-4 print:hidden">
          <p className="font-bold">{state.message}</p>
          <button onClick={() => write(false)} className="px-btn mt-4 w-full bg-hl py-2.5 font-bold text-on">
            tekrar dene
          </button>
        </div>
      )}

      {text && (
        <div className="mt-8">
          <Markdown text={text} />
        </div>
      )}

      {state.kind === "ready" && (
        <div className="mt-10 grid grid-cols-2 gap-3 print:hidden">
          <button
            onClick={async () => {
              try {
                // eski notlarda kalmış $...$ formüller de düz metin kopyalansın
                await navigator.clipboard.writeText(formulDuz(state.text));
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {}
            }}
            className="px-btn bg-panel py-3 font-bold"
          >
            {copied ? "kopyalandı ✓" : "kopyala"}
          </button>
          <button onClick={() => yazdir(`${course.ders} - ${target.label} - ${mod.label} not`)} className="px-btn bg-hl py-3 font-bold text-on">
            pdf indir
          </button>
          <button
            onClick={() => write(true)}
            className="col-span-2 font-mono text-xs text-dim underline underline-offset-4"
          >
            yeniden yaz
          </button>
        </div>
      )}
    </article>
  );
}

/** Tarayıcı pdf dosyasına sayfa başlığını ad olarak verir; her not "notquest.pdf" olmasın diye geçici olarak değişir. */
function yazdir(ad: string) {
  const eski = document.title;
  document.title = ad.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  const geriAl = () => {
    document.title = eski;
    window.removeEventListener("afterprint", geriAl);
  };
  window.addEventListener("afterprint", geriAl);
  window.print();
  // afterprint gelmeyen tarayıcılar için
  setTimeout(geriAl, 60_000);
}
