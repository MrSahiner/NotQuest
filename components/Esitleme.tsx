"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { DEGISTI, gunlukOku } from "@/lib/esitleme/gunluk";
import { baslat, durumDinle, durumOku, ekranDegisti, ilkDurum } from "@/lib/esitleme/motor";

/** Oturum ve eşitleme durumu. */
export function useHesap() {
  return useSyncExternalStore(durumDinle, durumOku, ilkDurum);
}

function bagliDinle(cb: () => void) {
  const birak = durumDinle(cb);
  window.addEventListener("storage", cb);
  window.addEventListener(DEGISTI, cb);
  return () => {
    birak();
    window.removeEventListener("storage", cb);
    window.removeEventListener(DEGISTI, cb);
  };
}

/** Bu cihaz bir hesaba bağlı mı (yüklenen metin hesapta da saklanacak mı). */
export function useCihazBagli(): boolean {
  return useSyncExternalStore(
    bagliDinle,
    () => gunlukOku() !== null,
    () => false,
  );
}

// Eşitlemeyi başlatır. Cihaz bir hesaba bağlı değilse hesap ekranına girilene kadar hiçbir şey yüklenmez.
export default function Esitleme() {
  const yol = usePathname();
  useEffect(() => {
    ekranDegisti(yol);
    if (yol === "/hesap" || gunlukOku()) baslat();
  }, [yol]);
  return null;
}
