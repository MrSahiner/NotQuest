"use client";

import { isaretle } from "./esitleme/gunluk";

// Tarayıcıdan API çağrıları: cihaz kimliği (kota için) + üretilen içeriğin cihazda önbelleği.

function deviceId(): string {
  try {
    let id = localStorage.getItem("nq-cihaz");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("nq-cihaz", id);
    }
    return id;
  } catch {
    return "";
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public kota = false,
  ) {
    super(message);
  }
}

export async function post<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cihaz": deviceId() },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("internet bağlantısı yok gibi görünüyor.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "bir şeyler ters gitti.", !!data.kota);
  return data as T;
}

// Üretilen sorular ve notlar localStorage'da: aynı bölümü tekrar açınca yeni yapay zeka çağrısı yok.
const ONBELLEK = "nq-c:";

export function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(ONBELLEK + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function cacheSet(key: string, value: unknown) {
  try {
    localStorage.setItem(ONBELLEK + key, JSON.stringify(value));
    isaretle("icerik", [key]);
  } catch {
    // depolama doluysa önbelleksiz devam
  }
}

export function cacheDel(key: string) {
  try {
    localStorage.removeItem(ONBELLEK + key);
  } catch {}
}

function onbellekAnahtarlari(): string[] {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(ONBELLEK))
    .map((k) => k.slice(ONBELLEK.length));
}

/** Verilen ders ve bölümlere ait soru ve notları siler (anahtar "tür:ders ya da bölüm id'si:..."). */
export function cacheDelSahip(ids: string[]) {
  try {
    onbellekAnahtarlari()
      .filter((k) => ids.includes(k.split(":")[1]))
      .forEach(cacheDel);
  } catch {}
}

/** Bütün soru ve notlar (eşitleme için). */
export function cacheHepsi(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of onbellekAnahtarlari()) {
    const v = cacheGet<unknown>(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

// localStorage küçük (bazı telefonlarda 2,5 milyon karakter): başka cihazdan gelen içerik derslere yer bıraksın
const ONBELLEK_SINIRI = 1_500_000;

/** Eşitlemeden gelen soru ve notlar. Sığmayan atlanır, gerekince yeniden üretilir. */
export function cacheEkle(gelen: Record<string, unknown>) {
  let dolu = onbellekAnahtarlari().reduce((n, k) => n + (localStorage.getItem(ONBELLEK + k)?.length ?? 0), 0);
  for (const [k, v] of Object.entries(gelen)) {
    const raw = JSON.stringify(v);
    if (dolu + raw.length > ONBELLEK_SINIRI) continue;
    try {
      localStorage.setItem(ONBELLEK + k, raw);
      dolu += raw.length;
    } catch {
      return;
    }
  }
}
