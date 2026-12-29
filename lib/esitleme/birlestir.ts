// Eşitlemenin saf mantığı: yerel veri ↔ kayıt dönüşümü ve birleştirme kuralları.
// Depolama, ağ ve tarayıcı yok; testler tests/birlestir.test.ts'te. Kararlar: docs/decisions/0001-hesap-esitleme.md
// Aynı kuralların sunucudaki karşılığı: supabase/migrations/*_hesap_esitleme.sql (kayit_oncesi)

import type { Bolum, Course } from "../courses";
import type { Rovans } from "../rovans";

export type Tur = "ders" | "bolum" | "vize" | "boss" | "gun" | "zor" | "rovans" | "icerik";

export type Kayit = {
  tur: Tur;
  anahtar: string;
  ust: string | null; // bağlı olduğu ders ya da bölüm
  veri: unknown;
  guncel: number; // değişikliğin yapıldığı an (ms)
  silindi: boolean;
};

export type YerelKayit = Kayit & { bekliyor: boolean }; // bekliyor: henüz sunucuya gönderilmedi

/** Günlükteki tek satır: güncelleme anı, gönderilmeyi bekliyor mu, silindi mi. */
export type Iz = { g: number; b?: 1; s?: 1 };
export type Izler = Record<string, Iz>;

export type YerelVeri = {
  dersler: Course[];
  gunler: string[];
  zorGunler: string[];
  rovanslar: Record<string, Rovans>;
  icerikler: Record<string, unknown>;
};

export const kimlik = (tur: Tur, anahtar: string) => `${tur}|${anahtar}`;

const KUME: Tur[] = ["boss", "gun", "zor"];
const KALICI_SILME: Tur[] = ["ders", "bolum"];
const SIRA: Tur[] = ["ders", "bolum", "vize", "boss", "gun", "zor", "rovans", "icerik"];

/** Kaydın bağlı olduğu ders ya da bölüm; anahtardan okunur ("ders:vize", "soru:bölüm:kolay"). Bölümünki `veri`den gelir. */
export function ustOf(tur: Tur, anahtar: string): string | null {
  if (tur === "vize") return anahtar;
  if (tur === "boss" || tur === "rovans") return anahtar.split(":")[0];
  if (tur === "icerik") return anahtar.split(":")[1] || null;
  return null;
}

/** Değişikliğin zamanı: şimdi, ama kaydın önceki zamanından mutlaka büyük (cihaz saati geri kalmış olabilir). */
export function yeniZaman(onceki: number | undefined, simdi: number): number {
  return Math.max(simdi, (onceki ?? 0) + 1);
}

const zaman = (tarih: string | undefined) => Date.parse(tarih ?? "") || 0;

/** Cihazdaki veriyi kayıtlara çevirir. Günlükte izi olmayan kayıt hiç gönderilmemiş sayılır (ilk giriş). */
export function kayitlaraCevir(y: YerelVeri, izler: Izler): Map<string, YerelKayit> {
  const out = new Map<string, YerelKayit>();
  const ekle = (tur: Tur, anahtar: string, veri: unknown, varsayilan: number, ust = ustOf(tur, anahtar)) => {
    const iz = izler[kimlik(tur, anahtar)];
    out.set(kimlik(tur, anahtar), {
      tur,
      anahtar,
      ust,
      veri,
      guncel: iz?.g ?? varsayilan,
      silindi: false,
      bekliyor: iz ? !!iz.b : true,
    });
  };

  const sahipler = new Set<string>();
  for (const c of y.dersler) {
    const t = zaman(c.tarih);
    sahipler.add(c.id);
    ekle("ders", c.id, { ders: c.ders, ozet: c.ozet, tarih: c.tarih }, t);
    if (c.vize.length || izler[kimlik("vize", c.id)]) ekle("vize", c.id, c.vize, t);
    for (const { id, ...veri } of c.bolumler) {
      sahipler.add(id);
      ekle("bolum", id, veri, t, c.id);
    }
    for (const b of c.temiz) ekle("boss", `${c.id}:${b}`, null, t);
  }
  for (const g of y.gunler) ekle("gun", g, null, 0);
  for (const g of y.zorGunler) ekle("zor", g, null, 0);
  // sahibi artık olmayan rövanş ve içerik (eski silmelerden kalanlar) hesaba taşınmaz
  for (const [k, r] of Object.entries(y.rovanslar)) if (sahipler.has(ustOf("rovans", k)!)) ekle("rovans", k, r, zaman(r.tarih));
  for (const [k, v] of Object.entries(y.icerikler)) if (sahipler.has(ustOf("icerik", k) ?? "")) ekle("icerik", k, v, 0);

  // Silme kayıtları yalnızca günlükte durur. Silinmiş rövanş yerelde yeniden açıldıysa izinde "s" kalmaz.
  for (const [id, iz] of Object.entries(izler)) {
    if (!iz.s) continue;
    const i = id.indexOf("|");
    const tur = id.slice(0, i) as Tur;
    const anahtar = id.slice(i + 1);
    out.set(id, { tur, anahtar, ust: ustOf(tur, anahtar), veri: null, guncel: iz.g, silindi: true, bekliyor: !!iz.b });
  }
  return out;
}

/** Aynı kaydın iki hali: sunucudan gelen mi geçerli? */
export function uzakKazanir(yerel: YerelKayit | undefined, uzak: Kayit): boolean {
  if (!yerel) return true;
  if (KUME.includes(uzak.tur)) return true; // küme: var olan var; gönderilmesine de gerek kalmaz
  if (KALICI_SILME.includes(uzak.tur) && yerel.silindi !== uzak.silindi) return uzak.silindi;
  if (!yerel.bekliyor) return true;
  return uzak.guncel >= yerel.guncel;
}

export type Birlesim = {
  kayitlar: Map<string, YerelKayit>;
  olenler: Set<string>; // silinmiş ders ve bölümlerin id'leri: metinleri ve içerikleri de temizlenir
};

/** Yerel kayıtlarla sunucudan gelenleri birleştirir. Girdileri değiştirmez. */
export function birlestir(yerel: Map<string, YerelKayit>, uzak: Kayit[]): Birlesim {
  const kayitlar = new Map(yerel);
  for (const u of uzak) {
    if (!SIRA.includes(u.tur)) continue; // daha yeni sürümün yazdığı bilinmeyen tür
    const id = kimlik(u.tur, u.anahtar);
    if (uzakKazanir(kayitlar.get(id), u)) kayitlar.set(id, { ...u, bekliyor: false });
  }

  const olenler = new Set<string>();
  for (const k of kayitlar.values()) if (k.silindi && KALICI_SILME.includes(k.tur)) olenler.add(k.anahtar);
  for (const k of kayitlar.values()) if (k.tur === "bolum" && k.ust && olenler.has(k.ust)) olenler.add(k.anahtar);
  for (const [id, k] of kayitlar) {
    const kendisi = k.silindi && KALICI_SILME.includes(k.tur);
    if (!kendisi && ((k.ust && olenler.has(k.ust)) || (k.tur === "bolum" && olenler.has(k.anahtar)))) kayitlar.delete(id);
  }
  return { kayitlar, olenler };
}

/** Birleşen kayıtlardan cihazdaki veri. Dersler son güncellenen başta, bölümler hafta sırasında. */
export function veriyeCevir(kayitlar: Map<string, YerelKayit>): YerelVeri {
  const y: YerelVeri = { dersler: [], gunler: [], zorGunler: [], rovanslar: {}, icerikler: {} };
  const dersler = new Map<string, Course>();
  const canli = [...kayitlar.values()].filter((k) => !k.silindi);
  for (const k of canli) {
    if (k.tur !== "ders") continue;
    const v = k.veri as Pick<Course, "ders" | "ozet" | "tarih">;
    dersler.set(k.anahtar, { id: k.anahtar, ders: v.ders, ozet: v.ozet, bolumler: [], vize: [], temiz: [], tarih: v.tarih });
  }
  for (const k of canli) {
    const ders = k.ust ? dersler.get(k.ust) : undefined;
    if (k.tur === "bolum") ders?.bolumler.push({ id: k.anahtar, ...(k.veri as Omit<Bolum, "id">) });
    else if (k.tur === "vize" && ders) ders.vize = k.veri as number[];
    else if (k.tur === "boss") ders?.temiz.push(k.anahtar.slice(k.ust!.length + 1));
    else if (k.tur === "gun") y.gunler.push(k.anahtar);
    else if (k.tur === "zor") y.zorGunler.push(k.anahtar);
    else if (k.tur === "rovans") y.rovanslar[k.anahtar] = k.veri as Rovans;
    else if (k.tur === "icerik") y.icerikler[k.anahtar] = k.veri;
  }
  for (const c of dersler.values()) c.bolumler.sort((a, b) => a.hafta - b.hafta || (a.id < b.id ? -1 : 1));
  y.dersler = [...dersler.values()].sort((a, b) => zaman(b.tarih) - zaman(a.tarih));
  y.gunler.sort();
  y.zorGunler.sort();
  return y;
}

export function izlereCevir(kayitlar: Map<string, YerelKayit>): Izler {
  const izler: Izler = {};
  for (const [id, k] of kayitlar) izler[id] = { g: k.guncel, ...(k.bekliyor && { b: 1 as const }), ...(k.silindi && { s: 1 as const }) };
  return izler;
}

/** Gönderilecekler: önce dersler, sonra bölümler (diğer cihaz bölümü derssiz görmesin). */
export function bekleyenler(kayitlar: Map<string, YerelKayit>): YerelKayit[] {
  return [...kayitlar.values()].filter((k) => k.bekliyor).sort((a, b) => SIRA.indexOf(a.tur) - SIRA.indexOf(b.tur));
}

/** İstek başına sınırlı parçalar (kayıt sayısı ve yaklaşık boyut). */
export function parcala<T>(liste: T[], boyut: (t: T) => number, enCok = 200, enBuyuk = 500_000): T[][] {
  const out: T[][] = [];
  let toplam = 0;
  for (const t of liste) {
    const n = boyut(t);
    const son = out[out.length - 1];
    if (!son || son.length >= enCok || toplam + n > enBuyuk) {
      out.push([t]);
      toplam = n;
    } else {
      son.push(t);
      toplam += n;
    }
  }
  return out;
}

/** Postgres'in kabul etmediği karakterleri (boş karakter, yarım kalmış emoji) temizler; pdf metninde çıkabiliyor. */
export function temizMetin(s: string): string {
  return s.replace(/\u0000/g, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
}

export function temizVeri(v: unknown): unknown {
  if (typeof v === "string") return temizMetin(v);
  if (Array.isArray(v)) return v.map(temizVeri);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, temizVeri(x)]));
  return v;
}
