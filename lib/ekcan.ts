"use client";

// Ek can: rövanştan önce hak edilen altın kalp. Kurallar oylamalardan (gün 18-30):
// gün 18 ek can gelsin · gün 20 hak et (3 soru) · gün 21 rövanşta işe yarar (öfkeli boss'a)
// gün 22 yanlış yaptığın sorulardan · gün 23 bir hata hakkı (3'te 2 yeter) · gün 24 bilemezsen yarın yeni 3 soruyla
// gün 25 süresiz · gün 26 birikir, en çok 3 · gün 27 her rövanştan önce bir şans · gün 28 zor (final ayarı)
// gün 29 kazanınca boss kızar · gün 30 kalp altın, parıldar.
// Veri cihazda (localStorage); hesap ya da sunucu yok.

import { useSyncExternalStore } from "react";
import { dayKey } from "./seri";

export const EKCAN_MAX = 3;
export const EKCAN_SORU = 3;
export const EKCAN_GEREKEN = 2;

type Durum = {
  can: number; // biriken altın kalp
  denenen: Record<string, string>; // "dersId:boss" → ek canı kazanılan rövanşın tarihi (her rövanşa bir kalp)
  basarisiz: string; // bilinemeyen ya da yarıda bırakılan son denemenin günü; o gün yeni deneme yok, ertesi gün var
};

const KEY = "nq-ekcan-v1";
const EVENT = "nq-ekcan";
const BOS: Durum = { can: 0, denenen: {}, basarisiz: "" };
let cache: { raw: string | null; durum: Durum } = { raw: null, durum: BOS };

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function read(): Durum {
  const raw = readRaw();
  if (raw === cache.raw) return cache.durum;
  let durum = BOS;
  try {
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === "object") {
      durum = {
        can: Math.min(EKCAN_MAX, Math.max(0, Math.floor(Number(o.can) || 0))),
        denenen: o.denenen && typeof o.denenen === "object" ? o.denenen : {},
        basarisiz: typeof o.basarisiz === "string" ? o.basarisiz : "",
      };
    }
  } catch {
    durum = BOS;
  }
  cache = { raw, durum };
  return durum;
}

function write(durum: Durum) {
  try {
    localStorage.setItem(KEY, JSON.stringify(durum));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // depolama kapalıysa ek can tutulmaz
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

const rovansKey = (courseId: string, boss: "vize" | "final") => `${courseId}:${boss}`;

/** Bu rövanştan önce ek can denemesi açık mı? Kalpler doluysa, bugün bilinemediyse ya da bu rövanşın kalbi alındıysa kapalı. */
export function denemeAcik(d: Durum, courseId: string, boss: "vize" | "final", rovansTarih: string, now = new Date()) {
  if (d.can >= EKCAN_MAX) return false;
  if (d.basarisiz === dayKey(now)) return false;
  return d.denenen[rovansKey(courseId, boss)] !== rovansTarih;
}

/** Deneme başlarken gün kapanır: yarıda bırakıp sayfayı yenilemek aynı gün yeni şans vermez. */
export function denemeBaslat(now = new Date()) {
  write({ ...read(), basarisiz: dayKey(now) });
}

/** Deneme kazanılınca bir altın kalp (en çok 3) ve gün yeniden açılır; bu rövanş için ikinci kalp yok. */
export function denemeKazan(courseId: string, boss: "vize" | "final", rovansTarih: string) {
  const d = read();
  write({
    can: Math.min(EKCAN_MAX, d.can + 1),
    denenen: { ...d.denenen, [rovansKey(courseId, boss)]: rovansTarih },
    basarisiz: "",
  });
}

/** Rövanşta altın kalp gidince hemen düşülür; kullanılmayanlar sonraki rövanşa kalır. */
export function ekCanHarca(n = 1) {
  const d = read();
  write({ ...d, can: Math.max(0, d.can - n) });
}

/** Ders silinince o dersin deneme kayıtları gider; biriken kalpler oyuncunundur, kalır. */
export function clearCourseEkCan(courseId: string) {
  const d = read();
  write({ ...d, denenen: Object.fromEntries(Object.entries(d.denenen).filter(([k]) => !k.startsWith(`${courseId}:`))) });
}

/** Sunucuda null (cihaz verisi henüz okunmadı). */
export function useEkCan(): Durum | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
