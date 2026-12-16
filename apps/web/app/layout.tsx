import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AssetLab — каталог моделей",
  icons: { icon: "data:," },
  description: "Библиотека оригинальных стилизованных 3D-моделей для игр.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-12">
        <a href="#main" className="skip">К содержанию</a>
        <header className="flex items-center justify-between border-b py-7">
          <Link href="/" className="flex items-center gap-3 text-2xl font-bold tracking-tight">
            <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32" fill="var(--accent)">
              <path d="M16 1 30 9 16 17 2 9ZM2 12l13 7.5V31L2 23.5ZM18 20l12-7v5l-12 7Zm0 8 12-7v3l-12 7Z" />
            </svg>
            AssetLab
          </Link>
          <span className="caption">3D / Каталог</span>
        </header>
        <main id="main" tabIndex={-1} className="grid flex-1 items-center py-12">
          {children}
        </main>
      </body>
    </html>
  );
}
