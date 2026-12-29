import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HESAP_VAR } from "@/lib/esitleme/supabase";
import HesapClient from "./HesapClient";

export const metadata: Metadata = { title: "hesap", referrer: "no-referrer" };

// Hesap: giriş, eşitleme durumu, çıkış ve hesap silme. Oturum tarayıcıda olduğu için ekran orada kuruluyor.
export default function HesapPage() {
  if (!HESAP_VAR) notFound();
  return <HesapClient />;
}
