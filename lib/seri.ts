"use client";

// Seri: üst üste kaç gün boss yendiğin (gün 13 oylaması: seri, ligi 5'e 4 geçti).
// Bir gün kaçırınca ne olacağı gün 15 oylamasında: şimdilik "kalkan" önde (haftada bir kurtarma hakkı).
// Oylama kapanınca sonuç farklıysa sadece KACIRMA değişir.
// Veri bu cihazda: boss yendiğin günlerin listesi (yerel tarih). Seri bu listeden her seferinde hesaplanır,
// kalkanın ayrıca saklanmasına gerek yok.

import { useSyncExternalStore } from "react";

export type Kacirma = "sifirla" | "kalkan";
export const KACIRMA: Kacirma = "kalkan";

const KEY = "nq-seri-v1";
const EVENT = "nq-seri";

/** Yerel saate göre YYYY-AA-GG (gece yarısı Türkiye saatiyle döner, UTC'yle değil). */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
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
  kalkan: "yok" | "hazir" | "kullanildi"; // bu haftanın kurtarma hakkı
};

/** Boss yenilen günlerden seriyi hesaplar. Bugün henüz oynanmadıysa seri dünden sayılır, bozulmaz. */
export function hesapla(gunler: string[], kural: Kacirma = KACIRMA, now = new Date()): Seri {
  const set = new Set(gunler);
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

  const buHafta = weekKey(now);
  const kalkan = kural !== "kalkan" ? "yok" : kullanilan.has(buHafta) ? "kullanildi" : "hazir";
  return { gun, bugun, kalkan };
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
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
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, cb);
  };
}

/** Bugünü boss yenilen günlere ekler. */
export function recordWin(now = new Date()) {
  const list = parse(read());
  const today = dayKey(now);
  if (list.includes(today)) return;
  try {
    // son bir yıl yeter; liste sonsuza kadar büyümesin
    const next = [...list, today].sort().slice(-400);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // depolama kapalıysa seri tutulmaz
  }
}

/** Seri; sunucuda null (cihaz verisi henüz okunmadı). */
export function useSeri(): Seri | null {
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, read, () => undefined);
  return raw === undefined ? null : hesapla(parse(raw));
}
