"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHesap } from "@/components/Esitleme";
import { HESAP_VAR } from "@/lib/esitleme/supabase";

const items = [
  { href: "/", label: "harita" },
  { href: "/yukle", label: "not yükle" },
  ...(HESAP_VAR ? [{ href: "/hesap", label: "hesap" }] : []),
];

export default function BottomNav() {
  const path = usePathname();
  const { asama } = useHesap();
  const uyari = asama === "dustu" || asama === "baska"; // eşitleme durdu, hesap ekranında karar bekliyor
  if (path.startsWith("/oyun") || path.startsWith("/savas")) return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 print:hidden border-t-[3px] border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-md">
        {items.map((it) => {
          const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              className={`flex-1 py-4 text-center font-mono text-sm ${active ? "text-hlt" : "text-dim"}`}
            >
              {active ? "▸ " : ""}
              {it.label}
              {it.href === "/hesap" && uyari && <span className="text-red"> !</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
