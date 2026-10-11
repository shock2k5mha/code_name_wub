/**
 * Shell around every page: header, centered content, footer.
 * `children` is whichever route is open (home, library, builder, …).
 */

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WUB Hub — Universus fan play hub",
  description:
    "Card library, deck builder, and shareable lists for UniVersus. Card images are linked from UVS Ultra.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-white/10 px-4 py-6 text-center text-xs text-zinc-500">
          Fan hub prototype. Card data and images are loaded from UVS Ultra.
        </footer>
      </body>
    </html>
  );
}
