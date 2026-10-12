/** Top nav. These routes are linked from the home page too. */

import Link from "next/link";

// TODO: /cards and /builder still 404. /decks is a skeleton
// (app/decks/page.tsx and app/decks/[id]/page.tsx).
const links = [
  { href: "/cards", label: "Library" },
  { href: "/builder", label: "Deck builder" },
  { href: "/decks", label: "Decks" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-white/10 bg-black/40 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-4">
        <Link href="/" className="font-semibold tracking-tight text-amber-200">
          WUB Hub
        </Link>
        <nav className="flex gap-5 text-sm text-zinc-300">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-white">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
