// Bölümün (ya da vize/final için birden çok haftanın) metninden boss savaşı soruları üretir.
// Zorluk: kolay = tanım ve hatırlama, orta = ayırt etme ve yorum, zor = senaryo ve birleştirme.

import { checkQuota } from "@/lib/quota";
import { cleanText, errorResponse, extractJson, generate, hasEnoughText, readBody, str } from "@/lib/ai";

export const maxDuration = 60;

const ZORLUK = {
  kolay: "kolay: tanım ve hatırlama soruları. Doğru cevap slayttaki ifadeye yakın olsun, yanlış şıklar açıkça farklı olsun.",
  orta: "orta: iki kavramı ayırt etme ve kısa bir örnek üzerinden yorumlama. Yanlış şıklar aynı konudan, inandırıcı olsun.",
  zor: "zor: kısa senaryolar, birden fazla konuyu birleştiren sorular ve güçlü çeldiriciler. Ezberle değil, anlayarak çözülsün.",
} as const;
type Zorluk = keyof typeof ZORLUK;

const SCHEMA = {
  type: "object",
  properties: {
    sorular: {
      type: "array",
      items: {
        type: "object",
        properties: {
          soru: { type: "string" },
          siklar: { type: "array", items: { type: "string" } },
          dogru: { type: "integer" },
          aciklama: { type: "string" },
          sayfa: { type: "string" },
        },
        required: ["soru", "siklar", "dogru", "aciklama", "sayfa"],
      },
    },
  },
  required: ["sorular"],
};

function prompt(zorluk: Zorluk, adet: number, baslik: string, konular: string[], odak: string[]) {
  return `Aşağıda bir üniversite dersinin slaytından çıkarılmış metin var. [s.N] işaretleri sayfa numarasını gösterir.
${baslik ? `Bölüm: ${baslik}.` : ""}${konular.length ? ` Alt konular: ${konular.join(", ")}.` : ""}

Bu metinden sınava hazırlanan bir öğrenci için ${adet} adet çoktan seçmeli soru yaz.
Zorluk: ${ZORLUK[zorluk]}
${odak.length ? `\nÖğrenci şu soruları yanlış yaptı:\n${odak.map((q) => `- ${q}`).join("\n")}\nSoruları bu kavramlardan yaz: aynı kavramı başka bir açıdan sor, aynı soru cümlesini ve aynı şıkları kullanma.\n` : ""}
Her soru için:
- soru: soru cümlesi, en fazla 25 kelime
- siklar: tam 4 şık, her biri en fazla 8 kelime, birbirinden farklı
- dogru: doğru şıkkın sırası (0, 1, 2 ya da 3). Doğru şıkların yeri sorular arasında karışık olsun.
- aciklama: doğru cevabın neden doğru olduğunu söyleyen tek cümle, en fazla 25 kelime
- sayfa: cevabın geçtiği sayfa, örneğin "14"

Kurallar:
- Her sorunun tek bir kesin doğru cevabı olsun; cevap metinde açıkça geçsin. Metinde olmayan bilgiyle soru yazma.
- Sorular bölümün farklı alt konularına dağılsın, aynı şeyi iki kez sorma.
- "Hepsi", "hiçbiri" gibi şıklar kullanma.
- Her şey Türkçe ve küçük harfle; Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) koru.
- Sadece JSON döndür.`;
}

type Soru = { q: string; options: string[]; answer: number; why: string; page: string };

function toSoru(v: unknown): Soru | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const options = (Array.isArray(o.siklar) ? o.siklar : []).map((s: unknown) => str(s, 90)).filter(Boolean);
  const answer = Number(o.dogru);
  const q = str(o.soru, 240);
  // tek doğru şık kontrolü: 4 farklı şık, geçerli indeks
  if (!q || options.length !== 4 || new Set(options).size !== 4) return null;
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  return { q, options, answer, why: str(o.aciklama, 240), page: str(o.sayfa, 12) };
}

export async function POST(req: Request) {
  const body = await readBody<{
    text?: unknown;
    zorluk?: unknown;
    adet?: unknown;
    baslik?: unknown;
    konular?: unknown;
    odak?: unknown;
  }>(
    req,
  );
  if (!body) return Response.json({ error: "istek okunamadı." }, { status: 400 });
  const text = cleanText(body.text);
  if (!hasEnoughText(text, 150)) return Response.json({ error: "bu bölümde soru çıkacak kadar metin yok." }, { status: 400 });
  const zorluk: Zorluk = body.zorluk === "kolay" || body.zorluk === "zor" ? body.zorluk : "orta";
  const adet = Math.min(12, Math.max(3, Number(body.adet) || 6));
  const baslik = str(body.baslik, 80);
  const konular = (Array.isArray(body.konular) ? body.konular : []).map((k: unknown) => str(k, 60)).filter(Boolean).slice(0, 12);
  // ek can denemesi: yanlış yapılan soruların kavramlarından yeni sorular (gün 22 oylaması)
  const odak = (Array.isArray(body.odak) ? body.odak : []).map((k: unknown) => str(k, 240)).filter(Boolean).slice(0, 6);

  const limited = checkQuota(req, "soru");
  if (limited) return limited;

  try {
    const raw = await generate("soru", prompt(zorluk, adet, baslik, konular, odak), text, SCHEMA);
    const obj = extractJson(raw) as Record<string, unknown> | null;
    const list = Array.isArray(obj?.sorular) ? obj.sorular : Array.isArray(obj) ? obj : [];
    const seen = new Set<string>();
    const sorular = list
      .map(toSoru)
      .filter((s): s is Soru => s !== null && !seen.has(s.q) && !!seen.add(s.q))
      .slice(0, adet);
    if (sorular.length < 3) {
      return Response.json({ error: "yapay zeka yeterli soru çıkaramadı, bir daha dene." }, { status: 502 });
    }
    return Response.json({ zorluk, sorular });
  } catch (e) {
    return errorResponse(e);
  }
}
