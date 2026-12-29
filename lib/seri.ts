"use client";

// Seri: üst üste kaç gün boss yendiğin (gün 13 oylaması: seri, ligi 5'e 4 geçti).
// Bir gün kaçırınca ne olacağı gün 15 oylamasında: "kalkan" (bir günlük boşluğu kurtarır).
// Kalkanın nasıl kazanılacağı gün 17 oylamasında: "zor boss" kazandı (4'e 3, hediyeyi geçti).
// Zor zorlukta bir boss yenince 1 kalkan kazanılır (en fazla KALKAN_MAX tutulur), kaçırılan bir gün onu harcar.
// KALKAN_KURALI'ndan önceki günler eski kuralla (haftada bir kendiliğinden gelen kalkan) hesaplanır,
// böylece o güne kadar kurulmuş seriler bozulmaz; o haftanın kullanılmamış kalkanı yeni kurala devreder.
// Veri bu cihazda (hesap varsa eşitlenir): boss yendiğin günler ve zor boss yendiğin günler (yerel tarih). Seri ve kalkan bu iki
// listeden her seferinde hesaplanır, ayrıca saklanmaz.

import { useSyncExternalStore } from "react";
import { isaretle } from "./esitleme/gunluk";

export type Kacirma = "sifirla" | "kalkan";
export const KACIRMA: Kacirma = "kalkan";

/** Zor boss'la kalkan kuralının başladığı gün (yerel tarih). */
export const KALKAN_KURALI = "2026-12-12";
/** Aynı anda tutulabilecek en fazla kalkan. */
export const KALKAN_MAX = 1;

const KEY = "nq-seri-v1"; // boss yenilen günler
const ZOR_KEY = "nq-seri-zor-v1"; // zor boss yenilen günler
const EVENT = "nq-seri";

/** Yerel saate göre YYYY-AA-GG (gece yarısı Türkiye saatiyle döner, UTC'yle değil). */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fromKey(k: string): Date {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

/** Pazartesiyle başlayan haftanın anahtarı: o haftanın pazartesisi. */
function weekKey(d: Date): string {
  const back = (d.getDay() + 6) % 7; // pazartesi 0, pazar 6
  return dayKey(addDays(d, -back));
}

export type Seri = {
  gun: number; // serideki boss yenilen gün sayısı
  bugun: boolean; // bugün boss yenildi mi
  kalkan: "yok" | "hazir"; // elde kaçırılan bir günü kurtaracak kalkan var mı
};

/** Eski kural (KALKAN_KURALI'ndan önceki günler): her hafta bir kalkan kendiliğinden gelir. */
function hesaplaEski(set: Set<string>, kural: Kacirma, now: Date) {
  const bugun = set.has(dayKey(now));
  const kullanilan = new Set<string>();
  let cursor = bugun ? now : addDays(now, -1);
  let gun = 0;
  let bekleyen: string[] = []; // kalkanla geçilen ama arkasında henüz oynanmış gün bulunmayan haftalar

  for (let i = 0; i < 1000; i++) {
    if (set.has(dayKey(cursor))) {
      gun++;
      bekleyen.forEach((w) => kullanilan.add(w));
      bekleyen = [];
    } else {
      const w = weekKey(cursor);
      if (kural !== "kalkan" || kullanilan.has(w) || bekleyen.includes(w)) break;
      bekleyen.push(w); // bu boşluk ancak daha geride oynanmış bir gün varsa kalkan harcar
    }
    cursor = addDays(cursor, -1);
  }
  return { gun, bugun, haftaKalkani: kural === "kalkan" && !kullanilan.has(weekKey(now)) };
}

/** Boss yenilen günlerden seriyi hesaplar. Bugün henüz oynanmadıysa seri dünden sayılır, bozulmaz. */
export function hesapla(gunler: string[], zorGunler: string[] = [], kural: Kacirma = KACIRMA, now = new Date()): Seri {
  const set = new Set(gunler);
  const today = dayKey(now);
  const bugun = set.has(today);

  if (today < KALKAN_KURALI) {
    const e = hesaplaEski(set, kural, now);
    return { gun: e.gun, bugun, kalkan: e.haftaKalkani ? "hazir" : "yok" };
  }

  // Yeni kural başlarken durum: o güne kadarki seri ve o haftanın kullanılmamış kalkanı eski kuraldan gelir.
  const once = new Set(gunler.filter((d) => d < KALKAN_KURALI));
  const e = hesaplaEski(once, kural, fromKey(KALKAN_KURALI));
  let gun = e.gun;
  let kalkan = once.size > 0 && e.haftaKalkani ? Math.min(1, KALKAN_MAX) : 0;

  const zor = new Set(zorGunler);
  const son = bugun ? today : dayKey(addDays(now, -1)); // bugün henüz oynanmadıysa bugün boşluk sayılmaz
  for (let d = fromKey(KALKAN_KURALI); dayKey(d) <= son; d = addDays(d, 1)) {
    const k = dayKey(d);
    if (set.has(k)) {
      gun++;
      if (kural === "kalkan" && zor.has(k)) kalkan = Math.min(KALKAN_MAX, kalkan + 1);
    } else if (gun > 0) {
      if (kural === "kalkan" && kalkan > 0) kalkan--; // kalkan boşluğu kurtarır, seri sürer
      else gun = 0;
    }
  }

  return { gun, bugun, kalkan: kalkan > 0 ? "hazir" : "yok" };
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** İki listenin ham hali tek bir metinde: useSyncExternalStore değeri metinle karşılaştırır. */
function read(): string {
  return JSON.stringify([readKey(KEY), readKey(ZOR_KEY)]);
}

function parse(raw: string | null): string[] {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => (e.key === KEY || e.key === ZOR_KEY) && cb();
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, cb);
  };
}

function ekle(key: string, day: string): boolean {
  const list = parse(readKey(key));
  if (list.includes(day)) return false;
  // son bir yıl yeter; liste sonsuza kadar büyümesin
  localStorage.setItem(key, JSON.stringify([...list, day].sort().slice(-400)));
  return true;
}

/** Boss yenilen günler ve zor günler (eşitleme için). */
export function seriGunleri() {
  return { gunler: parse(readKey(KEY)), zorGunler: parse(readKey(ZOR_KEY)) };
}

/** Eşitlemeden gelen günler. */
export function seriGunleriniDegistir(gunler: string[], zorGunler: string[]) {
  localStorage.setItem(KEY, JSON.stringify(gunler.slice(-400)));
  localStorage.setItem(ZOR_KEY, JSON.stringify(zorGunler.slice(-400)));
  window.dispatchEvent(new Event(EVENT));
}

export function seriSil() {
  [KEY, ZOR_KEY].forEach((k) => localStorage.removeItem(k));
  window.dispatchEvent(new Event(EVENT));
}

/** Bugünü boss yenilen günlere ekler; zor boss'sa kalkan için zor günlere de. */
export function recordWin(zor = false, now = new Date()) {
  const today = dayKey(now);
  try {
    const a = ekle(KEY, today);
    const b = zor && ekle(ZOR_KEY, today);
    if (a) isaretle("gun", [today]);
    if (b) isaretle("zor", [today]);
    if (a || b) window.dispatchEvent(new Event(EVENT));
  } catch {
    // depolama kapalıysa seri tutulmaz
  }
}

/** Seri; sunucuda null (cihaz verisi henüz okunmadı). */
export function useSeri(): Seri | null {
  const raw = useSyncExternalStore<string | undefined>(subscribe, read, () => undefined);
  if (raw === undefined) return null;
  const [gunler, zorGunler] = JSON.parse(raw) as [string | null, string | null];
  return hesapla(parse(gunler), parse(zorGunler));
}
