import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";

export const metadata: Metadata = {
  title: "HK Flat Value Finder",
  description: "Find the best value flats in Hong Kong",
};

function Navbar() {
  return (
    <nav className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#050510]/70 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-slate-700 to-slate-500 flex items-center justify-center text-white text-sm font-bold shadow-lg shadow-slate-700/20">
            HK
          </div>
          <span className="font-semibold text-lg tracking-tight text-white/90 group-hover:text-white transition">
            Flat Finder
          </span>
        </Link>
        <div className="flex items-center gap-1">
          {[
            { href: "/", label: "屋苑" },
            { href: "/listings", label: "放盤" },
            { href: "/ranking", label: "筍盤排名" },
            { href: "/compare", label: "比較" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-4 py-2 text-sm text-white/60 hover:text-white hover:bg-white/[0.05] rounded-lg transition-all"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen bg-mesh text-white antialiased">
        <Navbar />
        <main className="max-w-7xl mx-auto px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
