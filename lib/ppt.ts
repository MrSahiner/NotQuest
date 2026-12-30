// Eski PowerPoint (.ppt, .pps: 97–2003) dosyalarının metnini çıkarır. Ek paket yok.
// Dosya bir OLE kabıdır (CFB); slaytlar içindeki "PowerPoint Document" akışında kayıt ağacı olarak durur.
// Kaynak: [MS-CFB] ve [MS-PPT] belgeleri.

export class PptError extends Error {}

/* ---------- OLE kabı (CFB) ---------- */

const OLE_IMZA = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZINCIR_SONU = 0xfffffffe;
const BOS = 0xffffffff;

export const oleMi = (d: Uint8Array) => d.length >= 512 && OLE_IMZA.every((b, i) => d[i] === b);

/** Kabın içindeki akışları ada göre döner. */
function oleAc(d: Uint8Array): (ad: string) => Uint8Array | null {
  if (!oleMi(d)) throw new PptError("dosya bozuk görünüyor.");
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const u32 = (o: number) => v.getUint32(o, true);
  const kaydirma = v.getUint16(0x1e, true);
  if (kaydirma !== 9 && kaydirma !== 12) throw new PptError("dosya bozuk görünüyor.");
  const sektor = 1 << kaydirma;
  const sektorBasi = (n: number) => (n + 1) * sektor;
  const miniSinir = u32(0x38);

  // FAT sektörlerinin listesi: başlıkta 109 tane, fazlası DIFAT zincirinde
  const fatSektorleri: number[] = [];
  for (let i = 0; i < 109; i++) fatSektorleri.push(u32(0x4c + i * 4));
  for (let s = u32(0x44), adim = 0; s < ZINCIR_SONU && adim < 10_000; adim++) {
    const o = sektorBasi(s);
    if (o + sektor > d.length) break;
    for (let i = 0; i < sektor / 4 - 1; i++) fatSektorleri.push(u32(o + i * 4));
    s = u32(o + sektor - 4);
  }
  const fat: number[] = [];
  for (const s of fatSektorleri) {
    if (s >= ZINCIR_SONU) continue;
    const o = sektorBasi(s);
    if (o + sektor > d.length) continue;
    for (let i = 0; i < sektor / 4; i++) fat.push(u32(o + i * 4));
  }

  /** Bir zinciri sırayla okur; döngüye giren bozuk zincirlerde durur. */
  function zincir(bas: number, tablo: number[], parca: number, oku: (n: number) => Uint8Array): Uint8Array {
    const parcalar: Uint8Array[] = [];
    const gorulen = new Set<number>();
    for (let s = bas; s < ZINCIR_SONU && s !== BOS && !gorulen.has(s); s = tablo[s] ?? ZINCIR_SONU) {
      gorulen.add(s);
      parcalar.push(oku(s));
    }
    const out = new Uint8Array(parcalar.length * parca);
    parcalar.forEach((p, i) => out.set(p, i * parca));
    return out;
  }
  const buyuk = (bas: number) =>
    zincir(bas, fat, sektor, (s) => {
      const o = sektorBasi(s);
      if (o + sektor > d.length) throw new PptError("dosya eksik ya da bozuk.");
      return d.subarray(o, o + sektor);
    });

  const dizin = buyuk(u32(0x30));
  const dv = new DataView(dizin.buffer, dizin.byteOffset, dizin.byteLength);
  type Giris = { ad: string; tur: number; bas: number; boy: number };
  const girisler: Giris[] = [];
  for (let o = 0; o + 128 <= dizin.length; o += 128) {
    const adBoy = Math.min(64, dv.getUint16(o + 0x40, true));
    const ad = new TextDecoder("utf-16le").decode(dizin.subarray(o, o + Math.max(0, adBoy - 2)));
    girisler.push({ ad, tur: dizin[o + 0x42], bas: dv.getUint32(o + 0x74, true), boy: dv.getUint32(o + 0x78, true) });
  }
  const kok = girisler.find((g) => g.tur === 5);
  if (!kok) throw new PptError("dosya bozuk görünüyor.");

  // küçük akışlar (miniSinir altı) kökün mini akışında 64 baytlık parçalar hâlinde durur
  const miniFat: number[] = [];
  const mf = buyuk(u32(0x3c) >= ZINCIR_SONU ? ZINCIR_SONU : u32(0x3c));
  for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(new DataView(mf.buffer, mf.byteOffset).getUint32(i, true));
  let miniAkis: Uint8Array | null = null;
  const MINI = 1 << v.getUint16(0x20, true);

  return (ad) => {
    const g = girisler.find((x) => x.tur === 2 && x.ad === ad);
    if (!g) return null;
    if (g.boy >= miniSinir) return buyuk(g.bas).subarray(0, g.boy);
    miniAkis ??= buyuk(kok.bas);
    const m = miniAkis;
    return zincir(g.bas, miniFat, MINI, (s) => m.subarray(s * MINI, (s + 1) * MINI)).subarray(0, g.boy);
  };
}

/* ---------- PowerPoint kayıtları ---------- */

type Kayit = { tur: number; ornek: number; bas: number; boy: number; cocuklar: Kayit[] | null };

const T = {
  Document: 0x03e8,
  Slide: 0x03ee,
  SlideAtom: 0x03ef,
  Notes: 0x03f0,
  SlidePersistAtom: 0x03f3,
  OutlineTextRefAtom: 0x0f9e,
  TextCharsAtom: 0x0fa0,
  TextBytesAtom: 0x0fa8,
  SlideListWithText: 0x0ff0,
  UserEditAtom: 0x0ff5,
  CurrentUserAtom: 0x0ff6,
  PersistDirectoryAtom: 0x1772,
  SpContainer: 0xf004,
  OEPlaceholderAtom: 0x0bc3,
} as const;

// slayt numarası, tarih, alt bilgi ve üst bilgi kutuları ders metni değil
const ATLA_YER_TUTUCU = new Set([0x07, 0x08, 0x09, 0x0a]);
const NOT_GOVDESI = 0x0c;
const SIFRELI_ISARET = 0xf3d1c4df;

/** d içinde [bas, son) aralığındaki kayıtları ağaç olarak okur. */
function kayitlar(d: Uint8Array, bas: number, son: number, derinlik = 0): Kayit[] {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const out: Kayit[] = [];
  let o = bas;
  while (o + 8 <= son) {
    const ilk = v.getUint16(o, true);
    const tur = v.getUint16(o + 2, true);
    const boy = v.getUint32(o + 4, true);
    const govde = o + 8;
    if (govde + boy > son) break; // yarım kalmış kayıt
    const kap = (ilk & 0xf) === 0xf && derinlik < 32;
    out.push({ tur, ornek: ilk >> 4, bas: govde, boy, cocuklar: kap ? kayitlar(d, govde, govde + boy, derinlik + 1) : null });
    o = govde + boy;
  }
  return out;
}

function* gez(k: Kayit[]): Generator<Kayit> {
  for (const r of k) {
    yield r;
    if (r.cocuklar) yield* gez(r.cocuklar);
  }
}

function metinAtomu(d: Uint8Array, r: Kayit): string | null {
  const ham = d.subarray(r.bas, r.bas + r.boy);
  let t: string;
  if (r.tur === T.TextCharsAtom) t = new TextDecoder("utf-16le").decode(ham);
  // her bayt bir UTF-16 karakterinin alt baytı (Latin-1); Türkçe harfli metinler TextCharsAtom'da durur
  else if (r.tur === T.TextBytesAtom) t = Array.from(ham, (c) => String.fromCharCode(c)).join("");
  else return null;
  // \r paragraf sonu, \v satır sonu
  return t.replace(/[\r\v]/g, "\n");
}

/** Slayt listesi: sıradaki her slaydın kimliği ve listede onunla birlikte duran metinler. */
type ListeSlayt = { persist: number; kimlik: number; metinler: string[] };

function slaytListesi(d: Uint8Array, belge: Kayit, ornek: number): ListeSlayt[] {
  const liste = belge.cocuklar?.find((r) => r.tur === T.SlideListWithText && r.ornek === ornek);
  const out: ListeSlayt[] = [];
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  for (const r of liste?.cocuklar ?? []) {
    if (r.tur === T.SlidePersistAtom && r.boy >= 16) {
      out.push({ persist: v.getUint32(r.bas, true), kimlik: v.getUint32(r.bas + 12, true), metinler: [] });
    } else {
      const t = metinAtomu(d, r);
      if (t != null) out.at(-1)?.metinler.push(t);
    }
  }
  return out;
}

/** Bir şeklin yer tutucu türü (yoksa null). */
function yerTutucu(d: Uint8Array, sp: Kayit): number | null {
  for (const r of gez(sp.cocuklar ?? [])) if (r.tur === T.OEPlaceholderAtom && r.boy >= 5) return d[r.bas + 4];
  return null;
}

/**
 * Slayttaki metin kutularını çizim sırasıyla okur. Başlık ve gövde kutuları metni slayt listesinde
 * tutar (OutlineTextRefAtom ile işaret eder); serbest kutular metni kendi içinde tutar.
 */
function slaytMetni(d: Uint8Array, slayt: Kayit, liste: string[], sadece?: number): string[] {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const out: string[] = [];
  const kullanilan = new Set<number>();
  const sekil = (sp: Kayit) => {
    const yt = yerTutucu(d, sp);
    if (sadece != null ? yt !== sadece : yt != null && ATLA_YER_TUTUCU.has(yt)) return;
    for (const r of gez(sp.cocuklar ?? [])) {
      if (r.tur === T.OutlineTextRefAtom && r.boy >= 4) {
        const i = v.getUint32(r.bas, true);
        if (liste[i] != null && !kullanilan.has(i)) {
          kullanilan.add(i);
          out.push(liste[i]);
        }
      } else {
        const t = metinAtomu(d, r);
        if (t != null) out.push(t);
      }
    }
  };
  for (const r of gez(slayt.cocuklar ?? [])) if (r.tur === T.SpContainer) sekil(r);
  // eski dosyalar: listede olup çizimde işaret edilmeyen metinler
  if (sadece == null) liste.forEach((t, i) => !kullanilan.has(i) && out.push(t));
  return out;
}

/** Kalıcı nesne kimliği → akıştaki konum. Hızlı kaydedilmiş dosyalarda birden çok düzenleme zinciri vardır. */
function kaliciDizin(d: Uint8Array, kullanici: Uint8Array | null): { harita: Map<number, number>; belge: number } | null {
  if (!kullanici || kullanici.length < 20) return null;
  const kv = new DataView(kullanici.buffer, kullanici.byteOffset, kullanici.byteLength);
  if (kv.getUint16(2, true) !== T.CurrentUserAtom) return null;
  if (kv.getUint32(12, true) === SIFRELI_ISARET) throw new PptError("dosya şifreli. parolasını kaldırıp yeniden kaydet, sonra yükle.");
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);

  const duzenlemeler: { dizin: number; belge: number }[] = [];
  const gorulen = new Set<number>();
  for (let o = kv.getUint32(16, true); o > 0 || duzenlemeler.length === 0; ) {
    if (gorulen.has(o) || o + 28 > d.length || v.getUint16(o + 2, true) !== T.UserEditAtom) break;
    gorulen.add(o);
    duzenlemeler.push({ dizin: v.getUint32(o + 20, true), belge: v.getUint32(o + 24, true) });
    o = v.getUint32(o + 16, true);
  }
  if (!duzenlemeler.length) return null;

  const harita = new Map<number, number>();
  // en eskiden en yeniye: yeni kayıt eskisini ezer
  for (const { dizin } of duzenlemeler.reverse()) {
    if (dizin + 8 > d.length || v.getUint16(dizin + 2, true) !== T.PersistDirectoryAtom) continue;
    const son = Math.min(d.length, dizin + 8 + v.getUint32(dizin + 4, true));
    for (let o = dizin + 8; o + 4 <= son; ) {
      const bilgi = v.getUint32(o, true);
      const ilk = bilgi & 0xfffff;
      const adet = bilgi >>> 20;
      o += 4;
      for (let i = 0; i < adet && o + 4 <= son; i++, o += 4) harita.set(ilk + i, v.getUint32(o, true));
    }
  }
  return { harita, belge: duzenlemeler[0].belge };
}

/** Akıştaki konumda duran tek kaydı (alt kayıtlarıyla) okur. */
function kayitAt(d: Uint8Array, o: number | undefined, tur: number): Kayit | null {
  if (o == null || o + 8 > d.length) return null;
  const r = kayitlar(d, o, Math.min(d.length, o + 8 + new DataView(d.buffer, d.byteOffset).getUint32(o + 4, true)))[0];
  return r?.tur === tur ? r : null;
}

type Ilerleme = (done: number, total: number) => void;

/** Her slayt için bir sayfa metni; konuşmacı notu varsa sayfanın sonuna eklenir. */
export async function pptMetni(data: Uint8Array, onPage?: Ilerleme): Promise<string[]> {
  const akis = oleAc(data);
  if (akis("EncryptedSummary")) throw new PptError("dosya şifreli. parolasını kaldırıp yeniden kaydet, sonra yükle.");
  const d = akis("PowerPoint Document");
  if (!d) throw new PptError("bu dosya bir powerpoint sunusu değil. pdf olarak kaydedip yükle.");

  const dizin = kaliciDizin(d, akis("Current User"));
  const belge = dizin
    ? kayitAt(d, dizin.harita.get(dizin.belge), T.Document)
    : kayitlar(d, 0, d.length).find((r) => r.tur === T.Document) ?? null;
  if (!belge) throw new PptError("sunu okunamadı. pdf olarak kaydedip yükle.");

  const slaytlar = slaytListesi(d, belge, 0);
  const notlar = new Map(slaytListesi(d, belge, 2).map((n) => [n.kimlik, n]));
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);

  const out: string[] = [];
  for (const [i, s] of slaytlar.entries()) {
    const slayt = dizin ? kayitAt(d, dizin.harita.get(s.persist), T.Slide) : null;
    let metin = (slayt ? slaytMetni(d, slayt, s.metinler) : s.metinler).join("\n");

    const atom = slayt?.cocuklar?.find((r) => r.tur === T.SlideAtom && r.boy >= 20);
    const notId = atom ? v.getUint32(atom.bas + 16, true) : 0;
    const n = notId ? notlar.get(notId) : undefined;
    const notSayfasi = n && dizin ? kayitAt(d, dizin.harita.get(n.persist), T.Notes) : null;
    const not = notSayfasi && n ? slaytMetni(d, notSayfasi, n.metinler, NOT_GOVDESI).join("\n").trim() : "";
    if (not) metin += `\nkonuşmacı notu: ${not}`;

    out.push(metin);
    onPage?.(i + 1, slaytlar.length);
    if (i % 10 === 9) await new Promise((r) => setTimeout(r));
  }
  return out;
}
