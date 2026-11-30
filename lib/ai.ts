// Yapay zeka çağrısı tek yerden geçiyor. Model ya da sağlayıcı değiştirmek sadece ayar değişikliği:
// GEMINI_MODEL hepsi için varsayılan, GEMINI_MODEL_SORU / GEMINI_MODEL_NOT görev bazında ezer.
// Anahtar Vercel'deki GEMINI_API_KEY ortam değişkeninden gelir, tarayıcıya hiç gitmez.

export type Task = "harita" | "soru" | "not";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

function modelFor(task: Task): string {
  const env = process.env;
  const specific = task === "soru" ? env.GEMINI_MODEL_SORU : task === "not" ? env.GEMINI_MODEL_NOT : undefined;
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

/** Gemini'ye istek atar, düz metin cevabı döndürür. schema verilirse JSON ister. */
export async function generate(task: Task, prompt: string, text: string, schema?: object): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("sunucuda yapay zeka anahtarı ayarlı değil.", 500);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelFor(task)}:generateContent`;
  // Gemini'nin yapılandırılmış çıktı ayarı sürümler arasında değişti; sırayla deniyoruz.
  const configs: Array<Record<string, unknown> | undefined> = schema
    ? [
        { responseFormat: { text: { mimeType: "application/json", schema } } },
        { responseMimeType: "application/json", responseJsonSchema: schema },
        undefined,
      ]
    : [undefined];

  let lastError = "";
  for (const generationConfig of configs) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${prompt}\n\n---\n${text}` }] }],
        ...(generationConfig ? { generationConfig } : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const parts: Array<{ text?: string }> = data?.candidates?.[0]?.content?.parts ?? [];
      return parts.map((p) => p.text ?? "").join("");
    }
    lastError = `${res.status} ${(await res.text()).slice(0, 300)}`;
    // 400 = istek biçimi kabul edilmedi → bir sonraki ayarla dene. Diğer hatalarda dur.
    if (res.status !== 400) break;
  }
  console.error(`gemini hatası (${task}):`, lastError);
  if (lastError.startsWith("429")) throw new AiError("çok yoğunuz, biraz sonra tekrar dene.", 429);
  throw new AiError("yapay zekaya ulaşılamadı, bir daha dene.", 502);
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
    return JSON.parse(s.slice(start, end + 1));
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
