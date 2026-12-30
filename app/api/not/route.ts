// Bölümün metninden ders notu yazar. Üç mod:
// ozet = 1–2 sayfa, sınav sabahı tekrarı · kapsamli = her konu sıfırdan, örnek ve tablolarla
// tum = slayttaki her başlık sırayla, sayfa numarasıyla, atlamadan.
// Çıktı sade markdown: ## başlık, ### alt başlık, - madde, **kalın**, | tablo |.

import { checkQuota } from "@/lib/quota";
import { cleanText, errorResponse, generate, hasEnoughText, readBody, str } from "@/lib/ai";
import { formulDuz } from "@/lib/formul";

export const maxDuration = 60;

const MODLAR = {
  ozet: `ÖZET not yaz (en fazla ~500 kelime):
- "## ana kavramlar": en önemli 6–10 kavram, her biri tek satırlık tanımla.
- "## sınavda mutlaka bil": sınavda çıkma ihtimali en yüksek 5–8 madde.
Kısa ve net ol; sınav sabahı 5 dakikada okunacak.`,
  kapsamli: `KAPSAMLI not yaz:
- Her konu için "## konu adı" başlığı aç ve konuyu hiç bilmeyen birine anlatır gibi sıfırdan açıkla.
- Gerektiğinde kısa örnekler ver; benzer kavramları karşılaştırırken markdown tablo kullan.
- Her konunun sonunda "**sık yapılan hata:**" ile başlayan bir satır ekle.
- Klasik (yazılı) sınava çalışan bir öğrencinin bu notla çalışabileceği kadar ayrıntılı ol.`,
  tum: `TÜM KONULAR notu yaz:
- Slayttaki her başlığı sırayla, hiçbirini atlamadan "## başlık (s. N)" şeklinde yaz.
- Her başlığın altında o sayfadaki bilgileri 2–5 maddede topla.
- Amaç hiçbir konuyu kaçırmamak; yorum ekleme, slayta sadık kal.`,
} as const;
type Mod = keyof typeof MODLAR;

function prompt(mod: Mod, baslik: string) {
  return `Aşağıda bir üniversite dersinin slaytından çıkarılmış metin var. [s.N] işaretleri sayfa numarasını gösterir.
${baslik ? `Bölüm: ${baslik}.\n` : ""}
${MODLAR[mod]}

Biçim kuralları:
- Sadece şu markdown öğelerini kullan: "## " ve "### " başlıklar, "- " maddeler, **kalın**, tablo (| a | b |).
- Belge başlığı (# ) yazma, giriş ya da kapanış cümlesi yazma; doğrudan nota başla.
- Önemli yerlerde sayfa numarasını parantezle ver: (s. 12).
- Sadece metindeki bilgileri kullan, metinde olmayan bilgi uydurma.
- Türkçe yaz ve Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) koru.
- Formül ve sembolleri LaTeX ($...$, \\frac gibi) kullanmadan düz metinle yaz: S = 1 - W, x², H₂O, a/b, ≤.`;
}

export async function POST(req: Request) {
  const body = await readBody<{ text?: unknown; mod?: unknown; baslik?: unknown }>(req);
  if (!body) return Response.json({ error: "istek okunamadı." }, { status: 400 });
  const text = cleanText(body.text);
  if (!hasEnoughText(text, 150)) return Response.json({ error: "bu bölümde not çıkacak kadar metin yok." }, { status: 400 });
  const mod: Mod = body.mod === "kapsamli" || body.mod === "tum" ? body.mod : "ozet";

  const limited = checkQuota(req, "not");
  if (limited) return limited;

  try {
    const raw = await generate("not", prompt(mod, str(body.baslik, 80)), text);
    const not = formulDuz(raw).replace(/^```(?:markdown|md)?\s*/i, "").replace(/```\s*$/, "").trim();
    if (not.length < 80) return Response.json({ error: "yapay zeka notu yazamadı, bir daha dene." }, { status: 502 });
    return Response.json({ mod, not });
  } catch (e) {
    return errorResponse(e);
  }
}
