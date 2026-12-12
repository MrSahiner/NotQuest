import { Suspense } from "react";
import KlasikClient from "./KlasikClient";

// Klasik soru: yazılı cevap, yapay zeka puanlaması. Veriler cihazda olduğu için ekran tarayıcıda kuruluyor.
export default function KlasikPage() {
  return (
    <Suspense fallback={null}>
      <KlasikClient />
    </Suspense>
  );
}
