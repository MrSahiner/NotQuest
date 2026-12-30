// Yüklenen belgenin metnini tarayıcıda çıkarır. Dosyanın kendisi cihazdan çıkmaz, sadece metni gider.
// pdf → lib/pdf.ts · ppt, pps → lib/ppt.ts · pptx, docx, odp, odt → zip içindeki xml · txt, md → düz metin

import { extractPdfText } from "./pdf";
import { oleMi, pptMetni, PptError } from "./ppt";

export type BelgeMetni = { pages: number; text: string; chars: number };
type Ilerleme = (done: number, total: number) => void;

/** Kullanıcıya olduğu gibi gösterilebilecek hata. */
export class BelgeError extends Error {}

// Yapay zekaya giden metnin üst sınırı (~100 bin token). Daha uzun notlarda her sayfanın
// başından eşit pay alınır: başlıklar sayfa başında olduğu için hiçbir bölüm kaybolmaz.
const MAX_CHARS = 400_000;
// Sayfa bilgisi olmayan belgelerde (düz metin, bazı word dosyaları) bir sayfa kabaca bu kadar karakter.
const SAYFA_CHARS = 2_500;
// Açılınca devasa olan bozuk/kötü niyetli zip'lere karşı: okunan xml'lerin toplam boyutu.
const MAX_XML = 150 * 1024 * 1024;

const UZANTILAR = ["pdf", "pptx", "ppsx", "ppt", "pps", "docx", "odp", "odt", "txt", "md"];
const ESKI: Record<string, string> = { doc: "docx" };

/** Dosya seçicinin accept değeri. Bazı telefonlar uzantıyı tanımadığı için MIME türleri de var. */
export const KABUL = [
  ...UZANTILAR.map((u) => `.${u}`),
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.oasis.opendocument.text",
  "text/plain",
  "text/markdown",
].join(",");

function uzanti(file: File): string {
  const u = file.name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase() ?? "";
  return !u && file.type === "application/pdf" ? "pdf" : u;
}

/** Tür desteklenmiyorsa kullanıcıya gösterilecek mesajı, destekleniyorsa null döner. */
export function turHatasi(file: File): string | null {
  const u = uzanti(file);
  if (UZANTILAR.includes(u)) return null;
  if (Object.hasOwn(ESKI, u)) return `.${u} eski bir biçim. dosyayı açıp .${ESKI[u]} ya da pdf olarak kaydet, onu yükle.`;
  return "bu dosya türü okunamıyor. pdf, powerpoint (ppt, pptx), word (docx), odp, odt, txt ya da md yükle.";
}

export async function extractText(file: File, onPage?: Ilerleme): Promise<BelgeMetni> {
  const u = uzanti(file);
  const sayfalar = u === "pdf" ? await extractPdfText(file, onPage) : await oku(u, new Uint8Array(await file.arrayBuffer()), onPage);
  return birlestir(sayfalar.map(temizle));
}

async function oku(u: string, data: Uint8Array, onPage?: Ilerleme): Promise<string[]> {
  if (u === "txt" || u === "md") return sayfalaraBol(metinCoz(data));

  if ((u === "ppt" || u === "pps") && oleMi(data)) {
    try {
      return await pptMetni(data, onPage);
    } catch (e) {
      throw e instanceof PptError ? new BelgeError(e.message) : e;
    }
  }
  // Office, parola konan dosyayı zip değil eski OLE kabına koyar
  if (data[0] === 0xd0 && data[1] === 0xcf) {
    throw new BelgeError("dosya şifreli ya da eski biçimde. parolasını kaldırıp yeniden kaydet, sonra yükle.");
  }
  const zip = await zipAc(data);
  if (u === "docx") return docx(zip);
  if (u === "odt") return odt(zip);
  if (u === "odp") return odp(zip);
  return pptx(zip, onPage);
}

/* ---------- ortak ---------- */

function temizle(t: string): string {
  return t.replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Sayfaları [s.N] işaretleriyle tek metinde birleştirir. */
function birlestir(sayfalar: string[]): BelgeMetni {
  const pages = sayfalar.length;
  const total = sayfalar.reduce((n, t) => n + t.length + 12, 0);
  const share = total > MAX_CHARS ? Math.max(0, Math.floor(MAX_CHARS / Math.max(1, pages)) - 12) : Infinity;
  const text = sayfalar
    .map((t, i) => (t ? `[s.${i + 1}]\n${t.slice(0, share)}\n` : ""))
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_CHARS);
  return { pages, text, chars: text.length };
}

/** \f sayfa sonudur; arada kalan çok uzun parçalar satır sınırından yaklaşık sayfalara bölünür. */
function sayfalaraBol(metin: string): string[] {
  const out: string[] = [];
  for (const parca of metin.split("\f")) {
    let sayfa = "";
    for (const satir of parca.split("\n")) {
      if (sayfa && sayfa.length + satir.length > SAYFA_CHARS) {
        out.push(sayfa);
        sayfa = "";
      }
      sayfa += satir + "\n";
    }
    out.push(sayfa);
  }
  return out;
}

function metinCoz(data: Uint8Array): string {
  let metin: string;
  if (data[0] === 0xff && data[1] === 0xfe) metin = new TextDecoder("utf-16le").decode(data);
  else if (data[0] === 0xfe && data[1] === 0xff) metin = new TextDecoder("utf-16be").decode(data);
  else {
    try {
      metin = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      // eski Not Defteri dosyaları: Türkçe Windows kodlaması
      metin = new TextDecoder("windows-1254").decode(data);
    }
  }
  return metin.replace(/\r\n?/g, "\n");
}

/* ---------- zip + xml ---------- */

type Zip = (yol: string) => Document | null;

async function zipAc(data: Uint8Array): Promise<Zip> {
  const { unzipSync, strFromU8 } = await import("fflate");
  let toplam = 0;
  // sadece xml'ler açılıyor; resim ve videolara dokunulmuyor
  const dosyalar = unzipSync(data, {
    filter: (f) => {
      if (!/\.(xml|rels)$/i.test(f.name)) return false;
      toplam += f.originalSize;
      if (toplam > MAX_XML) throw new BelgeError("belge açılamayacak kadar büyük. bölüp yüklemeyi dene.");
      return true;
    },
  });
  return (yol) => {
    const ham = dosyalar[yol];
    if (!ham) return null;
    const doc = new DOMParser().parseFromString(strFromU8(ham), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error(`xml okunamadı: ${yol}`);
    return doc;
  };
}

function gerekli(zip: Zip, yol: string): Document {
  const doc = zip(yol);
  if (!doc) throw new Error(`belgede ${yol} yok`);
  return doc;
}

const hepsi = (kok: Document | Element, ad: string) => Array.from(kok.getElementsByTagNameNS("*", ad));

/** Önekten bağımsız öznitelik okur (r:id, text:c gibi). */
const oz = (el: Element, ad: string) => Array.from(el.attributes).find((a) => a.localName === ad)?.value;

/** Tablo satırı: hücreler tek satırda, aralarında | ile. */
function satir(tr: Element, yaz: (el: Element) => string): string {
  const hucreler = Array.from(tr.children).map((c) => yaz(c).replace(/\s+/g, " ").trim());
  return hucreler.filter(Boolean).join(" | ") + "\n";
}

/* ---------- word + powerpoint ---------- */

// Fallback: aynı metnin eski sürümler için kopyası · pPr/rPr: biçim bilgisi
const OOXML_ATLA = new Set(["Fallback", "pPr", "rPr", "tblPr", "tcPr", "sectPr"]);

/** w: ve a: etiketleri aynı adları kullandığı için ikisini de okur. sayfaSonu: hangi etiket \f sayılır. */
function ooxml(el: Element, sayfaSonu?: (el: Element) => boolean): string {
  const ad = el.localName;
  if (OOXML_ATLA.has(ad)) return "";
  if (sayfaSonu?.(el)) return "\f";
  if (ad === "t") return el.textContent ?? "";
  if (ad === "tab") return "\t";
  if (ad === "br" || ad === "cr") return "\n";
  if (ad === "noBreakHyphen") return "-";
  if (ad === "fld" && oz(el, "type") === "slidenum") return "";
  if (ad === "tr") {
    let kesme = "";
    const metin = satir(el, (h) => {
      const t = ooxml(h, sayfaSonu);
      if (t.includes("\f")) kesme = "\f"; // satırın ortasındaki sayfa sonu satırın önüne alınır
      return t;
    });
    return kesme + metin;
  }
  let out = "";
  for (const c of Array.from(el.children)) out += ooxml(c, sayfaSonu);
  return ad === "p" ? out + "\n" : out;
}

function docx(zip: Zip): string[] {
  const kok = gerekli(zip, "word/document.xml").documentElement;
  // Word kaydederken gerçek sayfa sonlarını da yazar. Yoksa (Google Docs gibi) elle konan sonlar kullanılır.
  const kayitli = hepsi(kok, "lastRenderedPageBreak").length > 0;
  const metin = ooxml(kok, (el) =>
    kayitli ? el.localName === "lastRenderedPageBreak" : el.localName === "br" && oz(el, "type") === "page",
  );
  return kayitli ? metin.split("\f") : sayfalaraBol(metin);
}

type Iliski = { id: string; tur: string; yol: string };

function iliskiler(zip: Zip, yol: string): Iliski[] {
  const i = yol.lastIndexOf("/");
  const doc = zip(`${yol.slice(0, i)}/_rels/${yol.slice(i + 1)}.rels`);
  if (!doc) return [];
  return hepsi(doc, "Relationship")
    .filter((r) => oz(r, "TargetMode") !== "External")
    .map((r) => ({
      id: oz(r, "Id") ?? "",
      tur: (oz(r, "Type") ?? "").split("/").pop() ?? "",
      // göreli yolu (../notesSlides/x.xml) zip içindeki tam yola çevir
      yol: decodeURIComponent(new URL(oz(r, "Target") ?? "", `http://x/${yol}`).pathname.slice(1)),
    }));
}

async function pptx(zip: Zip, onPage?: Ilerleme): Promise<string[]> {
  const ana = "ppt/presentation.xml";
  const rels = new Map(iliskiler(zip, ana).map((r) => [r.id, r.yol]));
  // slaytların sırası dosya adında değil bu listede
  const yollar = hepsi(gerekli(zip, ana), "sldId").map((s) => {
    const rid = Array.from(s.attributes).find((a) => a.localName === "id" && a.prefix)?.value;
    return rels.get(rid ?? "") ?? "";
  });

  const out: string[] = [];
  for (const [i, yol] of yollar.entries()) {
    const slayt = zip(yol);
    let metin = slayt ? ooxml(slayt.documentElement) : "";
    for (const r of slayt ? iliskiler(zip, yol) : []) {
      if (r.tur === "diagramData") {
        const smartArt = zip(r.yol);
        if (smartArt) metin += "\n" + ooxml(smartArt.documentElement);
      } else if (r.tur === "notesSlide") {
        const not = konusmaciNotu(zip(r.yol));
        if (not) metin += `\nkonuşmacı notu: ${not}`;
      }
    }
    out.push(metin);
    onPage?.(i + 1, yollar.length);
    // uzun sunumlarda ilerleme çubuğu çizilebilsin
    if (i % 10 === 9) await new Promise((r) => setTimeout(r));
  }
  return out;
}

/** Not sayfasının sadece not kutusu: sayfa no, tarih, üst bilgi alınmaz. */
function konusmaciNotu(doc: Document | null): string {
  if (!doc) return "";
  return hepsi(doc, "sp")
    .filter((sp) => hepsi(sp, "ph").some((ph) => oz(ph, "type") === "body"))
    .map((sp) => ooxml(sp))
    .join("\n")
    .trim();
}

/* ---------- libreoffice (odt, odp) ---------- */

const ODF_ATLA = new Set(["tracked-changes", "annotation", "page-number", "forms"]);

function odf(dugum: Node): string {
  if (dugum.nodeType === Node.TEXT_NODE) return (dugum.nodeValue ?? "").replace(/\s+/g, " ");
  if (!(dugum instanceof Element) || ODF_ATLA.has(dugum.localName)) return "";
  const ad = dugum.localName;
  if (ad === "s") return " ";
  if (ad === "tab") return "\t";
  if (ad === "line-break") return "\n";
  if (ad === "soft-page-break") return "\f";
  if (ad === "table-row") return satir(dugum, odf);
  let out = "";
  for (const c of Array.from(dugum.childNodes)) out += odf(c);
  if (ad === "notes" && out.trim()) return `\nkonuşmacı notu: ${out.trim()}\n`;
  return ad === "p" || ad === "h" ? out + "\n" : out;
}

function odt(zip: Zip): string[] {
  const govde = hepsi(gerekli(zip, "content.xml"), "body")[0];
  return govde ? sayfalaraBol(odf(govde)) : [];
}

function odp(zip: Zip): string[] {
  return hepsi(gerekli(zip, "content.xml"), "page").map((p) => odf(p).replace(/\f/g, "\n"));
}
