"use client";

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
export function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`nq-c:${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function cacheSet(key: string, value: unknown) {
  try {
    localStorage.setItem(`nq-c:${key}`, JSON.stringify(value));
  } catch {
    // depolama doluysa önbelleksiz devam
  }
}

export function cacheDel(key: string) {
  try {
    localStorage.removeItem(`nq-c:${key}`);
  } catch {}
}
