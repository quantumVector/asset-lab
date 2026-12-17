import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Icon } from "./viewer/icons";
import "./globals.css";

export const metadata: Metadata = {
  title: "AssetLab — каталог моделей",
  icons: { icon: "data:," },
  description: "Библиотека оригинальных стилизованных 3D-моделей для игр.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `{
          let mode;
          try { mode = localStorage.getItem("assetlab-mode") } catch {}
          document.documentElement.dataset.mode = ["light","dark"].includes(mode)
            ? mode : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }` }} />
      </head>
      <body className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-12">
        <a href="#main" className="skip">К содержанию</a>
        <header className="flex items-center justify-between border-b py-7">
          <Link href="/" className="flex items-center gap-3 text-2xl font-bold tracking-tight">
            <Icon name="cube" />
            AssetLab
          </Link>
        </header>
        <main id="main" tabIndex={-1} className="grid flex-1 items-center py-12">
          {children}
        </main>
      </body>
    </html>
  );
}
