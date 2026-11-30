import { Suspense } from "react";
import NotClient from "./NotClient";

// Ders notu: tek hafta ya da vize/final kapsamındaki bütün haftalar. Veriler cihazda, ekran tarayıcıda kuruluyor.
export default function NotPage() {
  return (
    <Suspense fallback={null}>
      <NotClient />
    </Suspense>
  );
}
