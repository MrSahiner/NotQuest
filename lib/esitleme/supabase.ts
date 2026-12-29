// Supabase istemcisi. Yalnızca gerekince yüklenir: hesap kullanmayanın sayfasına kütüphane inmez.
// Buradaki anahtar herkese açık olandır (publishable); erişimi veritabanındaki RLS kuralları sınırlar.

import type { SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANAHTAR = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Ortam değişkenleri yoksa hesap özelliği hiç görünmez. */
export const HESAP_VAR = !!(URL && ANAHTAR);

export const OTURUM_KEY = "nq-oturum";

let istemci: Promise<SupabaseClient> | null = null;

export function supabase(): Promise<SupabaseClient> {
  istemci ??= import("@supabase/supabase-js")
    .then(({ createClient }) =>
      createClient(URL!, ANAHTAR!, {
        auth: { flowType: "pkce", storageKey: OTURUM_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      }),
    )
    .catch((e) => {
      istemci = null; // çevrimdışıyken yüklenemediyse sonra yeniden denensin
      throw e;
    });
  return istemci;
}
