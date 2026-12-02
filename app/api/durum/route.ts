// Tanı ekranı: yapay zeka bağlantısı çalışıyor mu? (anahtarı göstermez)
// Telefonda <site>/api/durum adresini açınca tek satırlık sonuç döner.
import { connection } from "next/server";
import { ping } from "@/lib/ai";

export async function GET() {
  await connection(); // her istekte yeniden çalışsın, derlemede önbelleğe alınmasın
  const r = await ping();
  return Response.json({ yapayZeka: r.ok ? "çalışıyor" : "hata", ...r, zaman: new Date().toISOString() });
}
