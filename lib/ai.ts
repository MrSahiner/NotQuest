// Yapay zeka çağrısı tek yerden geçiyor. Model ya da sağlayıcı değiştirmek sadece ayar değişikliği:
// GEMINI_MODEL hepsi için varsayılan, GEMINI_MODEL_SORU / GEMINI_MODEL_NOT görev bazında ezer
// (klasik soru üretimi ve puanlama da GEMINI_MODEL_SORU'yu kullanır).
// Anahtar Vercel'deki GEMINI_API_KEY ortam değişkeninden gelir, tarayıcıya hiç gitmez.
import { formulDuzDerin } from "./formul";

export type Task = "harita" | "soru" | "not" | "klasik" | "puan";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

function modelFor(task: Task): string {
  const env = process.env;
  const specific =
    task === "soru" || task === "klasik" || task === "puan" ? env.GEMINI_MODEL_SORU : task === "not" ? env.GEMINI_MODEL_NOT : undefined;
  return specific || env.GEMINI_MODEL || DEFAULT_MODEL;
}

export class AiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Model bulunamazsa ya da kotası dolarsa denenecek yedek modeller (GEMINI_YEDEK_MODELLER ile değiştirilebilir).
const FALLBACK_MODELS = (process.env.GEMINI_YEDEK_MODELLER || "gemini-flash-lite-latest,gemini-flash-latest")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Google'ın hata gövdesinden okunabilir kısa mesaj (anahtar ya da proje bilgisi içermez). */
function googleMessage(body: string): string {
  try {
    const e = JSON.parse(body)?.error;
    return [e?.status, e?.message].filter(Boolean).join(": ").slice(0, 200);
  } catch {
    return body.slice(0, 200);
  }
}

type Attempt = { ok: true; text: string } | { ok: false; status: number; message: string };

async function once(model: string, key: string, body: unknown): Promise<Attempt> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
  });
  if (res.ok) {
    const data = await res.json();
    const parts: Array<{ text?: string }> = data?.candidates?.[0]?.content?.parts ?? [];
    return { ok: true, text: parts.map((p) => p.text ?? "").join("") };
  }
  return { ok: false, status: res.status, message: googleMessage(await res.text()) };
}

/** Gemini'ye istek atar, düz metin cevabı döndürür. schema verilirse JSON ister.
 *  Geçici hatalarda (5xx) bekleyip yeniden dener, model bulunamazsa takma adlara geçer. */
export async function generate(task: Task, prompt: string, text: string, schema?: object): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("sunucuda yapay zeka anahtarı ayarlı değil.", 500);

  const contents = [{ role: "user", parts: [{ text: `${prompt}\n\n---\n${text}` }] }];
  // Gemini'nin yapılandırılmış çıktı ayarı sürümler arasında değişti; sırayla deniyoruz.
  const configs: Array<Record<string, unknown> | undefined> = schema
    ? [
        { responseMimeType: "application/json", responseJsonSchema: schema },
        { responseFormat: { text: { mimeType: "application/json", schema } } },
        { responseMimeType: "application/json" },
        undefined,
      ]
    : [undefined];

  const models = [modelFor(task), ...FALLBACK_MODELS.filter((m) => m !== modelFor(task))];
  let last: Attempt = { ok: false, status: 0, message: "" };

  for (const model of models) {
    for (const generationConfig of configs) {
      const body = { contents, ...(generationConfig ? { generationConfig } : {}) };
      for (let retry = 0; retry < 3; retry++) {
        last = await once(model, key, body);
        if (last.ok) return last.text;
        if (last.status >= 500 && retry < 2) {
          await sleep(1200 * (retry + 1)); // geçici hata: bekle, tekrar dene
          continue;
        }
        break;
      }
      // 400 ve istek biçimiyle ilgiliyse bir sonraki ayarla dene; anahtar hatasıysa dur
      const keyProblem = /api key|API_KEY|permission|PERMISSION_DENIED|billing/i.test(last.message);
      if (last.status === 400 && !keyProblem) continue;
      break;
    }
    // "model yok" (404) ya da bu modelin ücretsiz kotası dolduysa (429) sıradaki modele geç:
    // ücretsiz limitler model başına ayrı sayılıyor.
    if (!last.ok && (last.status === 404 || last.status === 429)) continue;
    break;
  }

  console.error(`gemini hatası (${task}, ${modelFor(task)}):`, last.status, last.message);
  if (last.status === 429) throw new AiError("çok yoğunuz, biraz sonra tekrar dene.", 429);
  if (/api key|API_KEY/i.test(last.message)) throw new AiError("yapay zeka anahtarı geçersiz (sunucu ayarı).", 502);
  if (/PERMISSION_DENIED|billing/i.test(last.message)) throw new AiError("yapay zeka hesabında izin/fatura sorunu var (sunucu ayarı).", 502);
  throw new AiError(`yapay zekaya ulaşılamadı (hata ${last.status || "bağlantı"}), bir daha dene.`, 502);
}

/** Kısa bir deneme isteği: /api/durum için. */
export async function ping(): Promise<{ ok: boolean; model: string; status?: number; message?: string }> {
  const key = process.env.GEMINI_API_KEY;
  const model = modelFor("harita");
  if (!key) return { ok: false, model, message: "GEMINI_API_KEY ayarlı değil" };
  const r = await once(model, key, { contents: [{ role: "user", parts: [{ text: "sadece 'tamam' yaz" }] }] });
  return r.ok ? { ok: true, model } : { ok: false, model, status: r.status, message: r.message };
}

/** Model cevabındaki JSON'u ayıklar (kod bloğu ya da öndeki/arkadaki metinle gelse bile). */
export function extractJson(raw: string): unknown {
  const s = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = s.search(/[[{]/);
  if (start < 0) return null;
  const open = s[start];
  const end = s.lastIndexOf(open === "{" ? "}" : "]");
  if (end < 0) return null;
  try {
    // LaTeX formüller ($S = 1 - W$) ekranda ham kalmasın
    return formulDuzDerin(JSON.parse(s.slice(start, end + 1)));
  } catch {
    return null;
  }
}

export const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Hata cevabı: AiError'ın durum koduyla, diğerlerinde 502. */
export function errorResponse(e: unknown) {
  if (e instanceof AiError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "bir şeyler ters gitti, bir daha dene." }, { status: 502 });
}

/** İstek gövdesinden metni okur; çok kısaysa hata cevabı döndürür. */
export async function readBody<T extends Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as T) : null;
  } catch {
    return null;
  }
}

export const MAX_CHARS = 400_000;

export function cleanText(v: unknown): string {
  return typeof v === "string" ? v.slice(0, MAX_CHARS) : "";
}

export function hasEnoughText(text: string, min = 200) {
  return text.replace(/\[s\.\d+\]/g, "").trim().length >= min;
}
