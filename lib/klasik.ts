// Klasik soru modu: yazılı cevap, yapay zeka puanlaması. Savaş kuralları tek yerde.
// Boss'un canı soru başına 60; her cevap puanı kadar vurur. Yani ortalama 60 alan boss'u devirir.
// 40'ın altındaki cevap bir can götürür (3 can). Sorular biter ve boss ayaktaysa kaybedersin.

export const KLASIK = [
  { id: "kolay", label: "kolay", sub: "tanımla", adet: 4 },
  { id: "orta", label: "orta", sub: "açıkla", adet: 5 },
  { id: "zor", label: "zor", sub: "yorumla", adet: 5 },
] as const;

export type KlasikZorluk = (typeof KLASIK)[number];

export const CAN_SORU_BASI = 60;
export const ISKA = 40; // bu puanın altı bir can götürür
export const TAM_ISABET = 70;
export const KLASIK_CAN = 3;

/** Vize/final'de bir soru fazla. */
export const adetFor = (z: KlasikZorluk, big: boolean) => z.adet + (big ? 1 : 0);

export type KlasikSoru = { q: string; cevap: string; noktalar: string[]; page: string };
export type Durum = "var" | "kismen" | "yok";
export type Puan = { puan: number; noktalar: Durum[]; hata: string; geri: string };

export function etiket(puan: number): string {
  if (puan >= TAM_ISABET) return "tam isabet";
  if (puan >= ISKA) return "sıyırdı";
  return "ıskaladın · bir can gitti";
}
