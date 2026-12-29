"use client";

// Rövanş: final boss (vize ya da final) seni yenerse, sadece yanlış yaptığın sorularla yeniden savaşırsın.
// Oylamalar: gün 12 rövanş (4/4), gün 14 "sen seç" (6'ya 1): rövanş haritada bekler, ne zaman gireceğine sen karar verirsin.
// Gün 16 oylaması (rövanşta boss nasıl dönsün?): sonuç gelince sadece DONUS değişir; can, boss adı ve metinler ondan gelir.

import { useSyncExternalStore } from "react";
import type { BattleQuestion } from "@/components/BossBattle";
import { isaretle } from "./esitleme/gunluk";

export type Donus = "ayni" | "yarali" | "ofkeli";
export const DONUS: Donus = "ofkeli";

const DONUSLER: Record<Donus, { carpan: number; sifat: string; can: string }> = {
  ayni: { carpan: 1, sifat: "", can: "aynı canla" },
  yarali: { carpan: 0.5, sifat: "yaralı", can: "yarı canla" },
  ofkeli: { carpan: 2, sifat: "öfkeli", can: "iki kat canla" },
};

export const CAN_CARPANI = DONUSLER[DONUS].carpan;
/** Rövanştaki boss'un adının önüne gelen sıfat ("öfkeli final boss"); "aynı"da boş. */
export const ROVANS_SIFAT = DONUSLER[DONUS].sifat;
/** "boss öfkeli döner: iki kat canla" gibi kısa açıklama. */
export const ROVANS_DONUS = `boss ${ROVANS_SIFAT ? `${ROVANS_SIFAT} ` : "aynen "}döner · ${DONUSLER[DONUS].can}`;

export type Rovans = {
  sorular: BattleQuestion[];
  zorluk: string;
  tarih: string;
};

const KEY = "nq-rovans-v1";
const EVENT = "nq-rovans";
let cache: { raw: string | null; map: Record<string, Rovans> } = { raw: null, map: {} };

const keyOf = (courseId: string, boss: "vize" | "final") => `${courseId}:${boss}`;

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function readMap(): Record<string, Rovans> {
  const raw = readRaw();
  if (raw === cache.raw) return cache.map;
  let map: Record<string, Rovans> = {};
  try {
    map = raw ? JSON.parse(raw) : {};
  } catch {
    map = {};
  }
  cache = { raw, map };
  return map;
}

function writeMap(map: Record<string, Rovans>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // depolama doluysa rövanş saklanamaz
  }
}

/** Bekleyen bütün rövanşlar (eşitleme için). */
export function rovanslar(): Record<string, Rovans> {
  return readMap();
}

/** Eşitlemeden gelen rövanşlar. Depolama doluysa hata fırlatır. */
export function rovanslariDegistir(map: Record<string, Rovans>) {
  localStorage.setItem(KEY, JSON.stringify(map));
  window.dispatchEvent(new Event(EVENT));
}

export function rovanslariSil() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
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

export function getRovans(courseId: string, boss: "vize" | "final"): Rovans | null {
  return readMap()[keyOf(courseId, boss)] ?? null;
}

/** Yenilince yanlış yapılan soruları saklar (aynı soru bir kez). */
export function saveRovans(courseId: string, boss: "vize" | "final", sorular: BattleQuestion[], zorluk: string) {
  const uniq = sorular.filter((s, i) => sorular.findIndex((x) => x.q === s.q) === i);
  if (!uniq.length) return;
  writeMap({ ...readMap(), [keyOf(courseId, boss)]: { sorular: uniq, zorluk, tarih: new Date().toISOString() } });
  isaretle("rovans", [keyOf(courseId, boss)]);
}

export function clearRovans(courseId: string, boss: "vize" | "final") {
  const map = { ...readMap() };
  delete map[keyOf(courseId, boss)];
  writeMap(map);
  // burada rövanş yoksa bile silme kaydı düşer: başka cihazda bekleyen eski rövanş da kapansın
  isaretle("rovans", [keyOf(courseId, boss)], true);
}

/** Ders silinince rövanşları da gider. */
export function clearCourseRovans(courseId: string) {
  const map = Object.fromEntries(Object.entries(readMap()).filter(([k]) => !k.startsWith(`${courseId}:`)));
  writeMap(map);
}

/** Haritada göstermek için; sunucuda null. */
export function useRovans(courseId: string, boss: "vize" | "final"): Rovans | null {
  const map = useSyncExternalStore(subscribe, readMap, () => null);
  return map?.[keyOf(courseId, boss)] ?? null;
}
