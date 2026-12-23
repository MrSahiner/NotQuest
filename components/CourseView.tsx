"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Boss from "@/components/Boss";
import {
  bolumColor,
  bossBolumler,
  deleteBolum,
  deleteCourse,
  nextHafta,
  setVize,
  type Bolum,
  type Course,
} from "@/lib/courses";
import { KLASIK, adetFor } from "@/lib/klasik";
import { clearCourseEkCan } from "@/lib/ekcan";
import { clearCourseRovans, ROVANS_DONUS, useRovans } from "@/lib/rovans";

export const ZORLUK = [
  { id: "kolay", label: "kolay", hp: 3, sub: "tanım" },
  { id: "orta", label: "orta", hp: 5, sub: "yorum" },
  { id: "zor", label: "zor", hp: 7, sub: "senaryo" },
] as const;

export const NOT_MOD = [
  { id: "ozet", label: "özet", sub: "1–2 sayfa" },
  { id: "kapsamli", label: "kapsamlı", sub: "sıfırdan" },
  { id: "tum", label: "tüm konular", sub: "atlamadan" },
] as const;

type Sheet = { kind: "bolum"; index: number } | { kind: "vize" } | { kind: "final" } | null;

// Bir dersin haritası: her hafta bir durak, sonda vize ve final.
export default function CourseView({ course }: { course: Course }) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const topicCount = course.bolumler.reduce((n, b) => n + b.konular.length, 0);
  const done = course.temiz;
  const vizeList = bossBolumler(course, "vize");
  const vizeRovans = useRovans(course.id, "vize");
  const finalRovans = useRovans(course.id, "final");

  return (
    <section>
      <p className="truncate font-mono text-xs text-dim">dersim</p>
      <h2 className="pop mt-2 text-3xl leading-tight font-bold tracking-tight">
        <span className="hl box-decoration-clone">{course.ders}</span>
      </h2>
      {course.ozet && <p className="mt-3 text-dim">{course.ozet}</p>}

      <div className="mt-5 grid grid-cols-3 border-[3px] border-line bg-panel text-center">
        {[
          [course.bolumler.length, "hafta"],
          [topicCount, "konu"],
          [done.length, "yenilen boss"],
        ].map(([n, l], i) => (
          <div key={l} className={`py-3 ${i > 0 ? "border-l-[3px] border-line" : ""}`}>
            <p className="text-2xl font-bold">{n}</p>
            <p className="font-mono text-[11px] text-dim">{l}</p>
          </div>
        ))}
      </div>

      <ol className="relative mt-6">
        <div className="absolute top-8 bottom-8 left-[27px] w-[3px] bg-line" aria-hidden />
        {course.bolumler.map((b, i) => {
          const cleared = done.includes(b.id);
          return (
            <li key={b.id} className="pop relative py-3" style={{ animationDelay: `${120 + i * 90}ms` }}>
              <button onClick={() => setSheet({ kind: "bolum", index: i })} className="flex w-full gap-4 text-left">
                <div
                  className={`relative z-10 grid h-14 w-14 shrink-0 place-items-center border-[3px] bg-bg ${
                    cleared ? "border-green" : "border-line"
                  }`}
                >
                  <Boss color={bolumColor(i)} size={32} />
                </div>
                <div className="min-w-0 flex-1 border-[3px] border-line bg-panel p-3 active:border-hlt">
                  <p className="font-mono text-[11px] text-dim">
                    hafta {b.hafta}
                    {b.sayfalar ? ` · s. ${b.sayfalar}` : ""}
                    {b.canavar ? ` · ${b.canavar}` : ""}
                  </p>
                  <p className="mt-0.5 text-lg leading-snug font-bold">{b.baslik}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {b.konular.map((k) => (
                      <li key={k} className="border-2 border-line px-2 py-0.5 font-mono text-[11px] text-ink/85">
                        {k}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-right font-mono text-[11px]">
                    {cleared ? <span className="text-green">yenildi ✓</span> : <span className="text-hlt">savaş ▸</span>}
                  </p>
                </div>
              </button>
            </li>
          );
        })}

        <li className="relative py-3">
          <Link href="/yukle" className="flex items-center gap-4">
            <div className="relative z-10 grid h-14 w-14 shrink-0 place-items-center border-[3px] border-dashed border-line bg-bg text-2xl text-dim">
              ＋
            </div>
            <p className="font-mono text-sm text-dim">{nextHafta(course)}. haftayı ekle</p>
          </Link>
        </li>

        <BossNode
          title="vize"
          sub={vizeList.length ? `final boss · ${weeksLabel(vizeList)}` : "final boss · haftalarını seç"}
          cleared={done.includes("vize")}
          rovans={!!vizeRovans}
          onClick={() => setSheet({ kind: "vize" })}
          color="#ff5454"
        />
        <BossNode
          title="final"
          sub="final boss · tüm haftalar"
          cleared={done.includes("final")}
          rovans={!!finalRovans}
          onClick={() => setSheet({ kind: "final" })}
          color="#b15cff"
        />
      </ol>

      <button
        onClick={() => {
          if (confirm(`"${course.ders}" dersini ve bütün haftalarını silmek istiyor musun?`)) {
            clearCourseRovans(course.id);
            clearCourseEkCan(course.id);
            deleteCourse(course.id);
          }
        }}
        className="mt-6 font-mono text-xs text-dim underline underline-offset-4"
      >
        bu dersi sil
      </button>

      {sheet?.kind === "bolum" && course.bolumler[sheet.index] && (
        <BolumSheet course={course} bolum={course.bolumler[sheet.index]} index={sheet.index} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === "vize" && <VizeSheet course={course} onClose={() => setSheet(null)} />}
      {sheet?.kind === "final" && <FinalSheet course={course} onClose={() => setSheet(null)} />}
    </section>
  );
}

function weeksLabel(list: Bolum[]) {
  const w = list.map((b) => b.hafta).sort((a, b) => a - b);
  const contiguous = w.every((n, i) => i === 0 || n === w[i - 1] + 1);
  return contiguous && w.length > 1 ? `${w[0]}–${w[w.length - 1]}. haftalar` : `${w.join(", ")}. hafta`;
}

function BossNode({
  title,
  sub,
  cleared,
  rovans,
  onClick,
  color,
}: {
  title: string;
  sub: string;
  cleared: boolean;
  rovans: boolean;
  onClick: () => void;
  color: string;
}) {
  return (
    <li className="relative py-3">
      <button onClick={onClick} className="flex w-full items-center gap-4 text-left">
        <div className={`relative z-10 grid h-14 w-14 shrink-0 place-items-center border-[3px] bg-bg ${cleared ? "border-green" : "border-hlt"}`}>
          <Boss color={color} size={40} className="bob" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] text-dim">{sub}</p>
          <p className="text-lg font-bold text-hlt">
            {title} {cleared && <span className="font-mono text-xs text-green">yenildi ✓</span>}
            {rovans && <span className="ml-1 border-2 border-red px-1.5 py-0.5 align-middle font-mono text-[10px] text-red">rövanş hazır</span>}
          </p>
        </div>
        <span className="font-mono text-xs text-hlt">▸</span>
      </button>
    </li>
  );
}

function SheetFrame({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/70" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className="pop max-h-[88dvh] w-full max-w-md overflow-y-auto border-t-[3px] border-ink bg-panel px-5 pt-5 pb-[max(env(safe-area-inset-bottom),1.25rem)]"
      >
        {children}
      </div>
    </div>
  );
}

function SheetHead({ color, small, title, extra, onClose }: { color: string; small: string; title: string; extra?: string; onClose: () => void }) {
  return (
    <div className="flex items-start gap-4">
      <div className="grid h-20 w-20 shrink-0 place-items-center border-[3px] border-line bg-bg">
        <Boss color={color} size={52} className="bob" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] text-dim">{small}</p>
        <h3 className="mt-0.5 text-2xl leading-tight font-bold">{title}</h3>
        {extra && <p className="mt-1 font-mono text-xs text-hlt">{extra}</p>}
      </div>
      <button onClick={onClose} aria-label="kapat" className="-mt-1 -mr-1 p-2 font-mono text-lg text-dim">
        ✕
      </button>
    </div>
  );
}

function ZorlukLinks({ href }: { href: (z: string) => string }) {
  return (
    <>
      <p className="mt-5 font-mono text-xs text-dim">savaş · zorluk seç</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {ZORLUK.map((z) => (
          <Link key={z.id} href={href(z.id)} className="px-btn bg-bg py-2.5 text-center">
            <p className="font-bold">{z.label}</p>
            <p className="font-mono text-[10px] text-dim">
              {z.hp} can · {z.sub}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}

function KlasikLinks({ href, big = false }: { href: (z: string) => string; big?: boolean }) {
  return (
    <>
      <p className="mt-5 font-mono text-xs text-dim">klasik soru · yazılı cevap, yapay zeka puanlar</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {KLASIK.map((z) => (
          <Link key={z.id} href={href(z.id)} className="border-[3px] border-line bg-bg py-2.5 text-center">
            <p className="font-bold">{z.label}</p>
            <p className="font-mono text-[10px] text-dim">
              {adetFor(z, big)} soru · {z.sub}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}

function RovansLink({ courseId, boss }: { courseId: string; boss: "vize" | "final" }) {
  const r = useRovans(courseId, boss);
  if (!r) return null;
  return (
    <Link
      href={`/savas?d=${courseId}&b=${boss}&z=${r.zorluk}&r=1`}
      className="px-btn mt-5 block border-red bg-bg p-3"
    >
      <p className="font-mono text-[11px] text-red">rövanş hazır · seni yenmişti</p>
      <p className="mt-0.5 font-bold">
        yanlış yaptığın {r.sorular.length} soruyla savaş ▸
      </p>
      <p className="font-mono text-[10px] text-dim">{ROVANS_DONUS}</p>
    </Link>
  );
}

function NotLinks({ href }: { href: (m: string) => string }) {
  return (
    <>
      <p className="mt-5 font-mono text-xs text-dim">ders notu çıkar</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {NOT_MOD.map((m) => (
          <Link key={m.id} href={href(m.id)} className="border-[3px] border-line bg-bg py-2.5 text-center">
            <p className="font-bold">{m.label}</p>
            <p className="font-mono text-[10px] text-dim">{m.sub}</p>
          </Link>
        ))}
      </div>
    </>
  );
}

function BolumSheet({ course, bolum, index, onClose }: { course: Course; bolum: Bolum; index: number; onClose: () => void }) {
  return (
    <SheetFrame label={bolum.baslik} onClose={onClose}>
      <SheetHead
        color={bolumColor(index)}
        small={`hafta ${bolum.hafta}${bolum.sayfalar ? ` · s. ${bolum.sayfalar}` : ""}`}
        title={bolum.baslik}
        extra={bolum.canavar ? `boss: ${bolum.canavar}` : undefined}
        onClose={onClose}
      />
      {bolum.ozet && <p className="mt-4 leading-relaxed">{bolum.ozet}</p>}

      <p className="mt-5 font-mono text-xs text-dim">bu haftadaki konular</p>
      <ol className="mt-2 border-[3px] border-line bg-bg">
        {bolum.konular.map((k, i) => (
          <li key={k} className={`flex gap-3 px-3 py-2.5 ${i > 0 ? "border-t-2 border-line" : ""}`}>
            <span className="font-mono text-xs leading-6 text-dim">{String(i + 1).padStart(2, "0")}</span>
            <span className="leading-6">{k}</span>
          </li>
        ))}
      </ol>

      {bolum.metin ? (
        <>
          <ZorlukLinks href={(z) => `/savas?d=${course.id}&b=${bolum.id}&z=${z}`} />
          <KlasikLinks href={(z) => `/klasik?d=${course.id}&b=${bolum.id}&z=${z}`} />
          <NotLinks href={(m) => `/not?d=${course.id}&b=${bolum.id}&m=${m}`} />
        </>
      ) : (
        <p className="mt-5 border-[3px] border-line bg-bg p-3 font-mono text-xs text-dim">
          bu harita eski sürümden, slayt metni cihazda kayıtlı değil. soru ve not için bu haftanın pdf&apos;ini yeniden yükle.
        </p>
      )}

      <button
        onClick={() => {
          if (confirm(`${bolum.hafta}. haftayı silmek istiyor musun?`)) {
            deleteBolum(course.id, bolum.id);
            onClose();
          }
        }}
        className="mt-6 font-mono text-xs text-dim underline underline-offset-4"
      >
        bu haftayı sil
      </button>
    </SheetFrame>
  );
}

function VizeSheet({ course, onClose }: { course: Course; onClose: () => void }) {
  const [picked, setPicked] = useState<number[]>(course.vize.length ? course.vize : course.bolumler.map((b) => b.hafta));
  const saved = course.vize.length > 0 && picked.join(",") === course.vize.join(",");
  const usable = course.bolumler.filter((b) => picked.includes(b.hafta) && b.metin);

  return (
    <SheetFrame label="vize" onClose={onClose}>
      <SheetHead color="#ff5454" small="final boss" title="vize" extra="vizede hangi haftalar var?" onClose={onClose} />
      {course.bolumler.length === 0 ? (
        <p className="mt-5 text-dim">önce en az bir hafta yükle.</p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-2">
            {course.bolumler.map((b) => {
              const on = picked.includes(b.hafta);
              return (
                <button
                  key={b.id}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== b.hafta) : [...p, b.hafta]))}
                  className={`border-[3px] px-3 py-2 text-left ${on ? "border-hlt bg-hl/5" : "border-line bg-bg"}`}
                >
                  <p className={`font-mono text-[11px] ${on ? "text-hlt" : "text-dim"}`}>hafta {b.hafta}</p>
                  <p className="max-w-[9rem] truncate text-sm font-bold">{b.baslik}</p>
                </button>
              );
            })}
          </div>
          {!saved ? (
            <button
              disabled={picked.length === 0}
              onClick={() => setVize(course.id, picked)}
              className="px-btn mt-5 w-full bg-hl py-3 font-bold text-on disabled:opacity-40"
            >
              vize kapsamını kaydet ({picked.length} hafta)
            </button>
          ) : usable.length ? (
            <>
              <RovansLink courseId={course.id} boss="vize" />
              <ZorlukLinks href={(z) => `/savas?d=${course.id}&b=vize&z=${z}`} />
              <KlasikLinks big href={(z) => `/klasik?d=${course.id}&b=vize&z=${z}`} />
            </>
          ) : (
            <p className="mt-5 font-mono text-xs text-dim">seçtiğin haftaların metni cihazda yok; pdf&apos;leri yeniden yükle.</p>
          )}
          {saved && usable.length > 0 && <NotLinks href={(m) => `/not?d=${course.id}&b=vize&m=${m}`} />}
        </>
      )}
    </SheetFrame>
  );
}

function FinalSheet({ course, onClose }: { course: Course; onClose: () => void }) {
  const usable = course.bolumler.filter((b) => b.metin);
  return (
    <SheetFrame label="final" onClose={onClose}>
      <SheetHead color="#b15cff" small="final boss · tüm haftalar" title="final" extra={`${course.bolumler.length} hafta`} onClose={onClose} />
      {usable.length ? (
        <>
          <RovansLink courseId={course.id} boss="final" />
          <ZorlukLinks href={(z) => `/savas?d=${course.id}&b=final&z=${z}`} />
          <KlasikLinks big href={(z) => `/klasik?d=${course.id}&b=final&z=${z}`} />
          <NotLinks href={(m) => `/not?d=${course.id}&b=final&m=${m}`} />
        </>
      ) : (
        <p className="mt-5 text-dim">önce en az bir hafta yükle.</p>
      )}
    </SheetFrame>
  );
}
