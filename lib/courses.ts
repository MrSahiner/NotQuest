"use client";

// Ders → hafta yapısı. Her ders bir harita; her hafta (ya da dönem notundan çıkan her bölüm)
// haritada bir durak. Sonda iki final boss: vize (öğrencinin seçtiği haftalar) ve final (hepsi).
// Çalışma kopyası bu cihazda (localStorage + metinler IndexedDB'de). Hesap varsa değişiklikler isaretle() ile
// eşitleme günlüğüne düşer (lib/esitleme).

import { useSyncExternalStore } from "react";
import { cacheDelSahip } from "./client";
import { isaretle } from "./esitleme/gunluk";
import { deleteText } from "./textStore";

export type Bolum = {
  id: string;
  hafta: number; // haritadaki sıra; haftalık yüklemede hafta numarası
  baslik: string;
  sayfalar: string;
  ozet: string;
  konular: string[];
  canavar: string;
  dosya: string;
  metin: boolean; // metni cihazda kayıtlı mı (eski haritalarda yok)
};

export type Course = {
  id: string;
  ders: string;
  ozet: string;
  bolumler: Bolum[];
  vize: number[]; // vizeye giren haftalar (boşsa henüz seçilmedi)
  temiz: string[]; // yenilen boss'lar (bölüm id'leri, "vize", "final")
  tarih: string;
};

export const UNIT_COLORS = ["#5ad17a", "#4fa3ff", "#ff9f43", "#ff5ca8", "#4fd1c5", "#ffd166", "#9f7aea", "#f56565"];
export const bolumColor = (i: number) => UNIT_COLORS[i % UNIT_COLORS.length];

const KEY = "nq-courses-v1";
const OLD_KEY = "fb-maps-v1"; // Gün 4'teki konu haritaları
const listeners = new Set<() => void>();
let cache: { raw: string | null; list: Course[] } = { raw: null, list: [] };

type OldMap = {
  id: string;
  dosya: string;
  ders: string;
  ozet: string;
  tarih: string;
  uniteler: { baslik: string; sayfalar: string; ozet?: string; konular: string[]; canavar: string }[];
};

// Eski haritaları bir kereliğine derse çevir (metinleri kayıtlı olmadığı için soru üretmek için yeniden yükleme gerekir)
function migrate(): Course[] | null {
  try {
    const old = localStorage.getItem(OLD_KEY);
    if (!old || localStorage.getItem(KEY)) return null;
    const maps = JSON.parse(old) as OldMap[];
    const list: Course[] = maps.map((m) => ({
      id: m.id,
      ders: m.ders,
      ozet: m.ozet,
      vize: [],
      temiz: [],
      tarih: m.tarih,
      bolumler: m.uniteler.map((u, i) => ({
        id: `${m.id}-${i}`,
        hafta: i + 1,
        baslik: u.baslik,
        sayfalar: u.sayfalar,
        ozet: u.ozet ?? "",
        konular: u.konular,
        canavar: u.canavar,
        dosya: m.dosya,
        metin: false,
      })),
    }));
    localStorage.setItem(KEY, JSON.stringify(list));
    return list;
  } catch {
    return null;
  }
}

function read(): Course[] {
  let raw: string | null = null;
  try {
    migrate();
    raw = localStorage.getItem(KEY);
  } catch {
    return cache.list;
  }
  if (raw === cache.raw) return cache.list;
  let list: Course[] = [];
  try {
    list = raw ? JSON.parse(raw) : [];
  } catch {
    list = [];
  }
  cache = { raw, list };
  return list;
}

function write(list: Course[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    cache = { raw: cache.raw, list };
  }
  listeners.forEach((l) => l());
}

/** Eşitlemeden gelen dersler. Depolama doluysa hata fırlatır (eşitleme yarım kalmasın). */
export function dersleriDegistir(list: Course[]) {
  const raw = JSON.stringify(list);
  if (raw === localStorage.getItem(KEY)) return;
  localStorage.setItem(KEY, raw);
  listeners.forEach((l) => l());
}

/** Çıkışta: cihazdaki dersler gider (eski sürümün haritaları da; yoksa yeniden derse çevrilirler). */
export function dersleriSil() {
  [KEY, OLD_KEY, ACTIVE].forEach((k) => localStorage.removeItem(k));
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Dersler, son güncellenen başta. Sunucuda null (henüz okunmadı). */
export function useCourses(): Course[] | null {
  return useSyncExternalStore<Course[] | null>(subscribe, read, () => null);
}

// Ana sayfada en son hangi dersin açık olduğu
const ACTIVE = "nq-aktif";
export function setActiveCourse(id: string) {
  try {
    localStorage.setItem(ACTIVE, id);
  } catch {}
}
export function getActiveCourse(): string | null {
  try {
    return localStorage.getItem(ACTIVE);
  } catch {
    return null;
  }
}

export function getCourses(): Course[] {
  return read();
}

export function getCourse(id: string): Course | undefined {
  return read().find((c) => c.id === id);
}

function update(id: string, fn: (c: Course) => Course) {
  const list = read();
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) return;
  const next = [...list];
  next[i] = fn(list[i]);
  write(next);
}

/** Silinen bölümlerin (ya da dersin) slayt metni, soruları ve notları cihazda kalmasın. */
export function icerigiSil(ids: string[]) {
  ids.forEach((id) => deleteText(id));
  cacheDelSahip(ids);
}

export function createCourse(ders: string, ozet = ""): Course {
  const c: Course = { id: crypto.randomUUID(), ders, ozet, bolumler: [], vize: [], temiz: [], tarih: new Date().toISOString() };
  write([c, ...read()]);
  isaretle("ders", [c.id]);
  return c;
}

/** Derse bölümler ekler; aynı hafta numarası varsa yerine koyar. Ders en üste çıkar. */
export function addBolumler(courseId: string, bolumler: Bolum[], ders?: string, ozet?: string) {
  const list = read();
  const c = list.find((x) => x.id === courseId);
  if (!c) return;
  const replaced = new Set(bolumler.map((b) => b.hafta));
  const eskiler = c.bolumler.filter((b) => replaced.has(b.hafta)).map((b) => b.id);
  icerigiSil(eskiler);
  const merged = [...c.bolumler.filter((b) => !replaced.has(b.hafta)), ...bolumler].sort((a, b) => a.hafta - b.hafta);
  const updated: Course = {
    ...c,
    ders: c.bolumler.length === 0 && ders ? ders : c.ders,
    ozet: c.ozet || ozet || "",
    bolumler: merged,
    tarih: new Date().toISOString(),
  };
  write([updated, ...list.filter((x) => x.id !== courseId)]);
  isaretle("ders", [courseId]);
  isaretle("bolum", eskiler, true);
  isaretle("bolum", bolumler.map((b) => b.id));
}

export function nextHafta(c: Course | undefined): number {
  return c && c.bolumler.length ? Math.max(...c.bolumler.map((b) => b.hafta)) + 1 : 1;
}

export function setVize(courseId: string, haftalar: number[]) {
  update(courseId, (c) => ({ ...c, vize: [...new Set(haftalar)].sort((a, b) => a - b) }));
  isaretle("vize", [courseId]);
}

export function markTemiz(courseId: string, key: string) {
  update(courseId, (c) => (c.temiz.includes(key) ? c : { ...c, temiz: [...c.temiz, key] }));
  isaretle("boss", [`${courseId}:${key}`]);
}

export function renameCourse(courseId: string, ders: string) {
  update(courseId, (c) => ({ ...c, ders }));
  isaretle("ders", [courseId]);
}

export function deleteBolum(courseId: string, bolumId: string) {
  icerigiSil([bolumId]);
  update(courseId, (c) => ({ ...c, bolumler: c.bolumler.filter((b) => b.id !== bolumId) }));
  isaretle("bolum", [bolumId], true);
}

export function deleteCourse(courseId: string) {
  const c = getCourse(courseId);
  icerigiSil([courseId, ...(c?.bolumler.map((b) => b.id) ?? [])]);
  write(read().filter((x) => x.id !== courseId));
  isaretle("ders", [courseId], true);
}

/** Vize/final için hangi bölümlerin dahil olduğu. */
export function bossBolumler(c: Course, boss: "vize" | "final"): Bolum[] {
  if (boss === "final") return c.bolumler;
  return c.bolumler.filter((b) => c.vize.includes(b.hafta));
}
