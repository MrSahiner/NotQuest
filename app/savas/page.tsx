import { Suspense } from "react";
import SavasClient from "./SavasClient";

// Yüklenen derslerin boss savaşı. Veriler cihazda olduğu için ekran tarayıcıda kuruluyor.
export default function SavasPage() {
  return (
    <Suspense fallback={null}>
      <SavasClient />
    </Suspense>
  );
}
