"use client";

import { bolumColor, bossBolumler, type Bolum, type Course } from "./courses";
import { getText, joinTexts } from "./textStore";

// Savaş ya da not ekranının hedefi: tek bir hafta, vize ya da final.
export type Target = {
  key: string; // önbellek anahtarı
  kind: "bolum" | "vize" | "final";
  title: string;
  label: string;
  boss: string;
  color: string;
  bolumler: Bolum[];
};

export function resolveTarget(course: Course, b: string): Target | null {
  if (b === "vize" || b === "final") {
    const list = bossBolumler(course, b).filter((x) => x.metin);
    if (!list.length) return null;
    const weeks = list.map((x) => x.hafta).join("-");
    return {
      key: `${course.id}:${b}:${weeks}`,
      kind: b,
      title: course.ders,
      label: b,
      boss: b === "vize" ? "vize" : "final boss",
      color: b === "vize" ? "#ff5454" : "#b15cff",
      bolumler: list,
    };
  }
  const i = course.bolumler.findIndex((x) => x.id === b);
  const bolum = course.bolumler[i];
  if (!bolum || !bolum.metin) return null;
  return {
    key: bolum.id,
    kind: "bolum",
    title: bolum.baslik,
    label: `hafta ${bolum.hafta}`,
    boss: bolum.canavar || "canavar",
    color: bolumColor(i),
    bolumler: [bolum],
  };
}

/** Hedefin slayt metnini cihazdan okur (vize/final'de haftalar eşit payla birleşir). */
export async function loadTargetText(t: Target): Promise<string> {
  const texts = await Promise.all(t.bolumler.map((b) => getText(b.id)));
  const ok = texts.filter((x): x is string => !!x);
  if (!ok.length) return "";
  if (ok.length === 1) return ok[0];
  return joinTexts(ok.map((x, i) => `[hafta ${t.bolumler[i].hafta}: ${t.bolumler[i].baslik}]\n${x}`));
}
