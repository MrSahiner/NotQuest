// Eşitleme günlüğü: bu cihaz hangi hesaba bağlı, hangi kayıt gönderilmeyi bekliyor, sunucudan en son nereye kadar okundu.
// Cihaz bir hesaba bağlı değilse günlük yoktur ve isaretle() hiçbir şey yapmaz: hesapsız kullanım eskisi gibi.

import { kimlik, yeniZaman, type Izler, type Tur } from "./birlestir";

export const GUNLUK_KEY = "nq-esitleme-v1";
export const DEGISTI = "nq-esitleme-degisti";

export type Gunluk = {
  hesap: string; // kullanıcı id'si
  eposta: string; // maskeli; başka biri girerse "bu cihaz kimin" diye göstermek için
  cihaz: string; // sunucuya yazarken kullanılan ad; her bağlanışta yeni
  imlec: number;
  izler: Izler;
  metinler: string[]; // metni hesapta olduğu bilinen bölümler
};

export function gunlukOku(): Gunluk | null {
  try {
    const raw = localStorage.getItem(GUNLUK_KEY);
    return raw ? (JSON.parse(raw) as Gunluk) : null;
  } catch {
    return null;
  }
}

/** Depolama doluysa hata fırlatır. */
export function gunlukYaz(g: Gunluk) {
  localStorage.setItem(GUNLUK_KEY, JSON.stringify(g));
}

export function gunlukSil() {
  localStorage.removeItem(GUNLUK_KEY);
}

export function yeniGunluk(hesap: string, eposta: string): Gunluk {
  return { hesap, eposta: maskele(eposta), cihaz: crypto.randomUUID(), imlec: 0, izler: {}, metinler: [] };
}

export function maskele(eposta: string): string {
  const [ad, alan] = eposta.split("@");
  return alan ? `${ad.slice(0, 1)}***@${alan}` : "";
}

/** Yerelde değişen ya da silinen kayıtları gönderilecekler arasına yazar. */
export function isaretle(tur: Tur, anahtarlar: string[], silindi = false) {
  const g = gunlukOku();
  if (!g || !anahtarlar.length) return;
  for (const a of anahtarlar) {
    const id = kimlik(tur, a);
    g.izler[id] = { g: yeniZaman(g.izler[id]?.g, Date.now()), b: 1, ...(silindi && { s: 1 as const }) };
  }
  try {
    gunlukYaz(g);
  } catch {
    // depolama doluysa iz yazılamaz; yeni kayıtlar izsiz de gönderilir
  }
  window.dispatchEvent(new Event(DEGISTI));
}
