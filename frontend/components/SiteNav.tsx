"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeButton } from "./ThemeButton";

const PAGES = [
  { href: "/", fr: "Question", ar: "سؤال" },
  { href: "/dossier", fr: "Dossier", ar: "ملف" },
  { href: "/document", fr: "Document", ar: "وثيقة" },
  { href: "/sources", fr: "Sources", ar: "مصادر" },
];

function NavLinks({ itemClass }: { itemClass: string }) {
  const pathname = usePathname();
  return PAGES.map(({ href, fr, ar }) => {
    const active = pathname === href;
    return (
      <li key={href} className="flex">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={`${itemClass} ${
            active
              ? "border-cachet font-medium text-cachet"
              : "border-transparent text-gris hover:text-encre"
          }`}
        >
          <span>{fr}</span>
          <span lang="ar" dir="rtl" aria-hidden className="text-[0.8125rem] leading-tight">
            {ar}
          </span>
        </Link>
      </li>
    );
  });
}

export function SiteHeader() {
  return (
    <header className="hidden shrink-0 border-b border-trait bg-feuille md:block">
      <div className="flex h-16 items-stretch justify-between px-6">
        <Link href="/" className="flex items-center text-lg font-semibold">
          DarijaConnect
        </Link>
        <div className="flex items-stretch gap-4">
          <nav aria-label="Navigation principale" className="flex">
            <ul className="flex items-stretch gap-2">
              <NavLinks itemClass="flex items-baseline gap-2 self-stretch border-b-[3px] px-3 pt-5" />
            </ul>
          </nav>
          <ThemeButton className="self-center" />
        </div>
      </div>
    </header>
  );
}

export function SiteNavMobile() {
  return (
    <nav
      aria-label="Navigation principale"
      className="shrink-0 border-t border-trait bg-feuille pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        <NavLinks itemClass="flex min-h-14 w-full flex-col items-center justify-center border-t-[3px] text-sm" />
      </ul>
    </nav>
  );
}
