// Bölümlerin slayt metni cihazda, IndexedDB'de saklanıyor (localStorage'a sığmayacak kadar büyük olabilir).
// Böylece soru ya da not üretirken dosyayı yeniden yüklemek gerekmiyor.

const DB = "notquest";
const STORE = "metin";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  });
}

export async function putText(id: string, text: string) {
  await tx("readwrite", (s) => s.put(text, id));
}

/** Metnin yalnızca bu cihazdaki hali. */
export async function yerelMetin(id: string): Promise<string | null> {
  try {
    const v = await tx<unknown>("readonly", (s) => s.get(id));
    return typeof v === "string" ? v : null;
  } catch {
    return null;
  }
}

let kaynak: ((id: string) => Promise<string | null>) | null = null;

/** Metin cihazda yoksa nereden isteneceği (hesap varsa eşitleme verir). */
export function metinKaynagi(fn: (id: string) => Promise<string | null>) {
  kaynak = fn;
}

export async function getText(id: string): Promise<string | null> {
  return (await yerelMetin(id)) ?? (await kaynak?.(id).catch(() => null)) ?? null;
}

export async function metinIdleri(): Promise<string[]> {
  return (await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys())).map(String);
}

export async function metinleriSil() {
  try {
    await tx("readwrite", (s) => s.clear());
  } catch {
    // sessizce geç
  }
}

export async function deleteText(id: string) {
  try {
    await tx("readwrite", (s) => s.delete(id));
  } catch {
    // sessizce geç
  }
}

/** Metnin [s.N] işaretlerine göre verilen sayfa aralığını keser ("12–30", "12-30", "12"). */
export function slicePages(text: string, range: string): string {
  const nums = (range.match(/\d+/g) ?? []).map(Number);
  if (nums.length === 0) return text;
  const from = nums[0];
  const to = nums.length > 1 ? nums[nums.length - 1] : from;
  const parts = text.split(/(?=\[s\.\d+\])/);
  const picked = parts.filter((p) => {
    const m = p.match(/^\[s\.(\d+)\]/);
    if (!m) return false;
    const n = Number(m[1]);
    return n >= from && n <= to;
  });
  return picked.length ? picked.join("") : text;
}

/** Birden çok bölümün metnini, toplam sınırı aşmayacak şekilde eşit pay alarak birleştirir (vize/final). */
export function joinTexts(texts: string[], max = 400_000): string {
  const share = Math.floor(max / Math.max(1, texts.length));
  return texts.map((t) => t.slice(0, share)).join("\n\n");
}
