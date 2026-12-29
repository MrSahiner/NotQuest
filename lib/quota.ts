// Cihaz başına günlük kullanım sınırı (kota).
// Tarayıcı her istekte kendi cihaz kimliğini (x-cihaz) gönderiyor; sunucu da IP + cihaz başına sayıyor.
// Not: sayaç sunucu belleğinde tutuluyor, yani Vercel'in her örneği kendi sayacını tutar ve
// örnek yeniden başlayınca sıfırlanır. İlk sürüm için yeterli bir fren; kalıcı sayaç
// (Upstash/Vercel KV) kullanıcı sayısı artınca eklenecek.

import type { Task } from "./ai";

// Slayt yükleme (harita) sınırsız; kota sadece üretilen içerikte.
type KotaTask = Exclude<Task, "harita">;

// Rakamlar ilk haftanın kullanımına göre ayarlanacak. Ortam değişkeniyle ezilebilir: KOTA_SORU=40 gibi.
const LIMITS: Record<KotaTask, number> = {
  soru: Number(process.env.KOTA_SORU) || 30,
  not: Number(process.env.KOTA_NOT) || 25,
  klasik: Number(process.env.KOTA_KLASIK) || 20, // klasik soru seti üretimi
  puan: Number(process.env.KOTA_PUAN) || 80, // her yazılı cevabın puanlanması ayrı bir istek
};

const counts = new Map<string, number>();
let day = "";

function today() {
  return new Date().toISOString().slice(0, 10);
}

function clientKey(req: Request): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "yerel";
  const device = (req.headers.get("x-cihaz") ?? "").slice(0, 64);
  return `${ip}|${device}`;
}

/** Kota doluysa 429 cevabı döndürür, değilse sayacı artırıp null döndürür. */
export function checkQuota(req: Request, task: KotaTask): Response | null {
  const d = today();
  if (d !== day) {
    counts.clear();
    day = d;
  }
  const key = `${task}|${clientKey(req)}`;
  const used = counts.get(key) ?? 0;
  if (used >= LIMITS[task]) {
    return Response.json(
      { error: "bugünkü hakkın doldu. yarın yeniden açılıyor.", kota: true },
      { status: 429, headers: { "x-kota-kalan": "0" } },
    );
  }
  counts.set(key, used + 1);
  return null;
}
