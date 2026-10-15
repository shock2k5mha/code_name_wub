/** Top nav. These routes are linked from the home page too. */

import { Suspense } from "react";
import Link from "next/link";
import { AccountMenu } from "@/components/AccountMenu";

const links = [
  { href: "/cards", label: "Library" },
  { href: "/builder", label: "Deck builder" },
  { href: "/play", label: "Play" },
  { href: "/decks", label: "Decks" },
  { href: "/trading", label: "Trading" },
];

export function SiteHeader() {
  return (
    <header className="relative z-40 border-b border-white/10 bg-black/40 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-4">
        <Link href="/" className="font-semibold tracking-tight text-amber-200">
          Project Infinity
        </Link>
        <div className="flex items-center gap-6">
          <nav className="flex gap-5 text-sm text-zinc-300">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white">
                {link.label}
              </Link>
            ))}
          </nav>
          <Suspense fallback={<span className="text-sm text-zinc-500">Account</span>}>
            <AccountMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
