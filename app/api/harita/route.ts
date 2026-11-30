// Slayt metninden konu haritası çıkarır.
// mod "donem": tüm dönemin notu → 4–8 bölüm (her biri haritada bir durak).
// mod "hafta": tek haftanın slaytı → tek bölüm (haftanın başlığı, özeti, alt konuları, canavarı).

import { checkQuota } from "@/lib/quota";
import { cleanText, errorResponse, extractJson, generate, hasEnoughText, readBody, str } from "@/lib/ai";

export const maxDuration = 60;

const UNIT = {
  type: "object",
  properties: {
    baslik: { type: "string" },
    sayfalar: { type: "string" },
    ozet: { type: "string" },
    konular: { type: "array", items: { type: "string" } },
    canavar: { type: "string" },
  },
  required: ["baslik", "sayfalar", "ozet", "konular", "canavar"],
};

const SCHEMA_DONEM = {
  type: "object",
  properties: { ders: { type: "string" }, ozet: { type: "string" }, uniteler: { type: "array", items: UNIT } },
  required: ["ders", "ozet", "uniteler"],
};

const SCHEMA_HAFTA = {
  type: "object",
  properties: { ders: { type: "string" }, unite: UNIT },
  required: ["ders", "unite"],
};

const UNIT_RULES = `  - baslik: en fazla 4 kelime
  - sayfalar: kapsadığı sayfa aralığı, örneğin "1–12"
  - ozet: ne anlatıldığını söyleyen 1–2 cümle, en fazla 30 kelime
  - konular: 3 ile 6 arası alt konu, her biri en fazla 5 kelime
  - canavar: konuya gönderme yapan, tek ya da iki kelimelik eğlenceli bir canavar adı`;

const RULES = `Kurallar: her şey Türkçe ve küçük harfle yazılsın; Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) koru, ASCII'ye çevirme. Sadece metinde geçen konuları kullan, metinde olmayan bilgi ekleme. Sadece JSON döndür.`;

const PROMPT_DONEM = `Aşağıda bir üniversite dersinin slaytlarından ya da notlarından çıkarılmış metin var. [s.N] işaretleri sayfa numarasını gösterir.

Görevin bu dersi öğrenciler için bir konu haritasına ayırmak:
- ders: dersin adı (metinden çıkar, bulamazsan konuya uygun kısa bir ad yaz)
- ozet: dersin tamamını anlatan tek cümle, en fazla 15 kelime
- uniteler: dersin akışına göre 4 ile 8 arası bölüm. Her bölüm için:
${UNIT_RULES}

${RULES}`;

const PROMPT_HAFTA = `Aşağıda bir üniversite dersinin tek bir haftasına ait slayttan çıkarılmış metin var. [s.N] işaretleri sayfa numarasını gösterir.

Görevin bu haftayı öğrencinin konu haritasında tek bir durak olarak özetlemek:
- ders: dersin adı (metinden çıkar, bulamazsan konuya uygun kısa bir ad yaz)
- unite: bu haftanın kendisi:
${UNIT_RULES}

${RULES}`;

type Unit = { baslik: string; sayfalar: string; ozet: string; konular: string[]; canavar: string };

function toUnit(u: unknown): Unit | null {
  if (!u || typeof u !== "object") return null;
  const o = u as Record<string, unknown>;
  const unit = {
    baslik: str(o.baslik, 60),
    sayfalar: str(o.sayfalar, 20),
    ozet: str(o.ozet, 300),
    konular: (Array.isArray(o.konular) ? o.konular : []).map((k: unknown) => str(k, 60)).filter(Boolean).slice(0, 6),
    canavar: str(o.canavar, 30),
  };
  return unit.baslik ? unit : null;
}

export async function POST(req: Request) {
  const body = await readBody<{ text?: unknown; mod?: unknown }>(req);
  if (!body) return Response.json({ error: "istek okunamadı." }, { status: 400 });
  const text = cleanText(body.text);
  if (!hasEnoughText(text)) return Response.json({ error: "dosyada yeterli metin yok." }, { status: 400 });
  const hafta = body.mod === "hafta";

  const limited = checkQuota(req, "harita");
  if (limited) return limited;

  try {
    const raw = await generate("harita", hafta ? PROMPT_HAFTA : PROMPT_DONEM, text, hafta ? SCHEMA_HAFTA : SCHEMA_DONEM);
    const obj = extractJson(raw) as Record<string, unknown> | null;
    if (!obj) return Response.json({ error: "yapay zeka haritayı çıkaramadı, bir daha dene." }, { status: 502 });
    const ders = str(obj.ders, 80) || "dersim";

    if (hafta) {
      const unite = toUnit(obj.unite);
      if (!unite) return Response.json({ error: "yapay zeka haftayı özetleyemedi, bir daha dene." }, { status: 502 });
      return Response.json({ ders, unite });
    }

    const uniteler = (Array.isArray(obj.uniteler) ? obj.uniteler : [])
      .map(toUnit)
      .filter((u): u is Unit => u !== null)
      .slice(0, 8);
    if (uniteler.length === 0) {
      return Response.json({ error: "yapay zeka haritayı çıkaramadı, bir daha dene." }, { status: 502 });
    }
    return Response.json({ ders, ozet: str(obj.ozet, 160), uniteler });
  } catch (e) {
    return errorResponse(e);
  }
}
