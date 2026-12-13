"use client";

import { useSyncExternalStore } from "react";
import { TEMA_EVENT, TEMA_KEY, TEMA_RENGI, type Tema } from "@/lib/tema";

const LIGHT = "(prefers-color-scheme: light)";

/** Şu an görünen tema: seçim varsa o, yoksa telefonun ayarı. */
function etkin(): Tema {
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "acik" || t === "koyu") return t;
  return matchMedia(LIGHT).matches ? "acik" : "koyu";
}

function subscribe(cb: () => void) {
  const mq = matchMedia(LIGHT);
  mq.addEventListener("change", cb);
  window.addEventListener(TEMA_EVENT, cb);
  return () => {
    mq.removeEventListener("change", cb);
    window.removeEventListener(TEMA_EVENT, cb);
  };
}

function sec(t: Tema) {
  document.documentElement.setAttribute("data-theme", t);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", TEMA_RENGI[t]));
  try {
    localStorage.setItem(TEMA_KEY, t);
  } catch {
    // depolama kapalıysa seçim yalnızca bu sayfada geçerli
  }
  window.dispatchEvent(new Event(TEMA_EVENT));
}

const SECENEKLER: { id: Tema; label: string }[] = [
  { id: "acik", label: "açık" },
  { id: "koyu", label: "koyu" },
];

/** Açık / koyu tema düğmesi (ana sayfanın üstünde). */
export default function TemaSecici() {
  const tema = useSyncExternalStore<Tema | null>(subscribe, etkin, () => null);
  return (
    <div role="group" aria-label="tema" className="flex border-[3px] border-line font-mono text-[11px] leading-none">
      {SECENEKLER.map((s) => {
        const aktif = tema === s.id;
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={aktif}
            onClick={() => sec(s.id)}
            className={`px-2.5 py-1.5 ${aktif ? "bg-hl text-on" : "text-dim"}`}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
