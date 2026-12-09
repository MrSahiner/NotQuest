"use client";

import { useSeri } from "@/lib/seri";

// Ana sayfadaki seri göstergesi: üst üste kaç gün boss yendin, bu haftanın kalkanı duruyor mu.
export default function SeriRozet() {
  const seri = useSeri();
  if (!seri) return <div className="mt-4 h-[46px]" />; // cihaz verisi okunuyor
  const kalkan = seri.kalkan === "hazir" ? "kalkan hazır" : seri.kalkan === "kullanildi" ? "kalkan bu hafta kullanıldı" : null;

  return (
    <div className="mt-4 flex items-center gap-3 border-[3px] border-line bg-panel px-3 py-2">
      <p className={`text-2xl leading-none font-bold ${seri.gun ? "text-hl" : "text-dim"}`}>{seri.gun}</p>
      <div className="min-w-0 font-mono text-[11px] leading-tight">
        <p>{seri.gun ? "günlük seri" : "seri yok · bugün bir boss yen, başlasın"}</p>
        <p className="text-dim">
          {seri.gun ? (seri.bugun ? "bugünkü boss yenildi ✓" : "bugün henüz boss yenmedin") : ""}
          {seri.gun && kalkan ? ` · ${kalkan}` : ""}
        </p>
      </div>
    </div>
  );
}
