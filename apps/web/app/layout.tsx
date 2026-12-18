import type { Metadata } from "next";
import type { ReactNode } from "react";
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
          let mode, lang;
          try {
            mode = localStorage.getItem("assetlab-mode");
            lang = localStorage.getItem("assetlab-lang");
          } catch {}
          document.documentElement.lang = ["ru","en"].includes(lang)
            ? lang : /^en(-|$)/i.test(navigator.language) ? "en" : "ru";
          document.documentElement.dataset.mode = ["light","dark"].includes(mode)
            ? mode : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
