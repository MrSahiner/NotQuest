// Klasik (yazılı) soru seti üretir: gün 10 oylamasını 8'de 7 oyla klasik soru kazandı.
// Her soruyla birlikte örnek cevap ve puanlamada kullanılacak anahtar noktalar üretilir; böylece
// puanlama sırasında slaytın tamamı yeniden gönderilmez, sadece bu noktalar gider (/api/puanla).

import { checkQuota } from "@/lib/quota";
import { cleanText, errorResponse, extractJson, generate, hasEnoughText, readBody, str } from "@/lib/ai";
import type { KlasikSoru } from "@/lib/klasik";

export const maxDuration = 60;

const ZORLUK = {
  kolay: "kolay: bir kavramı tanımlatan ya da kısaca açıklatan sorular (\"... nedir, kısaca açıklayınız\").",
  orta: "orta: iki kavramı karşılaştırtan, bir şeyin nedenini ya da nasıl çalıştığını açıklatan sorular.",
  zor: "zor: kısa bir senaryo verip konuyu uygulatan, birden fazla konuyu birleştiren yorum soruları.",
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
          cevap: { type: "string" },
          noktalar: { type: "array", items: { type: "string" } },
          sayfa: { type: "string" },
        },
        required: ["soru", "cevap", "noktalar", "sayfa"],
      },
    },
  },
  required: ["sorular"],
};

function prompt(zorluk: Zorluk, adet: number, baslik: string, konular: string[]) {
  return `Aşağıda bir üniversite dersinin slaytından çıkarılmış metin var. [s.N] işaretleri sayfa numarasını gösterir.
${baslik ? `Bölüm: ${baslik}.` : ""}${konular.length ? ` Alt konular: ${konular.join(", ")}.` : ""}

Bu metinden yazılı (klasik) sınava hazırlanan bir öğrenci için ${adet} adet açık uçlu soru yaz.
Zorluk: ${ZORLUK[zorluk]}

Her soru için:
- soru: soru cümlesi, en fazla 30 kelime. Cevabı 2-5 cümlede yazılabilsin.
- cevap: tam puan alacak örnek cevap, 2-4 cümle, en fazla 70 kelime.
- noktalar: tam puan için cevapta bulunması gereken 2-4 anahtar nokta. Her biri en fazla 12 kelime, kendi başına anlaşılır
  ve birbirinden farklı olsun. Kelimesi kelimesine değil, fikir olarak aranacak.
- sayfa: cevabın geçtiği sayfa, örneğin "14"

Kurallar:
- Cevap metinde açıkça geçsin; metinde olmayan bilgiyle soru yazma.
- Sorular bölümün farklı alt konularına dağılsın, aynı şeyi iki kez sorma.
- Evet/hayır ile ya da tek kelimeyle cevaplanan soru yazma.
- Her şey Türkçe ve küçük harfle; Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) koru.
- Formül ve sembolleri LaTeX ($...$, \\frac gibi) kullanmadan düz metinle yaz: S = 1 - W, x², H₂O, a/b, ≤.
- Sadece JSON döndür.`;
}

function toSoru(v: unknown): KlasikSoru | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const q = str(o.soru, 300);
  const cevap = str(o.cevap, 600);
  const noktalar = [...new Set((Array.isArray(o.noktalar) ? o.noktalar : []).map((n: unknown) => str(n, 140)).filter(Boolean))].slice(0, 4);
  if (!q || !cevap || noktalar.length < 2) return null;
  return { q, cevap, noktalar, page: str(o.sayfa, 12) };
}

export async function POST(req: Request) {
  const body = await readBody<{ text?: unknown; zorluk?: unknown; adet?: unknown; baslik?: unknown; konular?: unknown }>(
    req,
  );
  if (!body) return Response.json({ error: "istek okunamadı." }, { status: 400 });
  const text = cleanText(body.text);
  if (!hasEnoughText(text, 150)) return Response.json({ error: "bu bölümde soru çıkacak kadar metin yok." }, { status: 400 });
  const zorluk: Zorluk = body.zorluk === "kolay" || body.zorluk === "zor" ? body.zorluk : "orta";
  const adet = Math.min(8, Math.max(3, Number(body.adet) || 5));
  const baslik = str(body.baslik, 80);
  const konular = (Array.isArray(body.konular) ? body.konular : []).map((k: unknown) => str(k, 60)).filter(Boolean).slice(0, 12);

  const limited = checkQuota(req, "klasik");
  if (limited) return limited;

  try {
    const raw = await generate("klasik", prompt(zorluk, adet, baslik, konular), text, SCHEMA);
    const obj = extractJson(raw) as Record<string, unknown> | null;
    const list = Array.isArray(obj?.sorular) ? obj.sorular : Array.isArray(obj) ? obj : [];
    const seen = new Set<string>();
    const sorular = list
      .map(toSoru)
      .filter((s): s is KlasikSoru => s !== null && !seen.has(s.q) && !!seen.add(s.q))
      .slice(0, adet);
    if (sorular.length < 3) {
      return Response.json({ error: "yapay zeka yeterli soru çıkaramadı, bir daha dene." }, { status: 502 });
    }
    return Response.json({ zorluk, sorular });
  } catch (e) {
    return errorResponse(e);
  }
}
