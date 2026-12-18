"use client";

import Link from "next/link";
import { usePreferences } from "./gallery/preferences";

export default function NotFound() {
  const { t } = usePreferences();
  return <main className="notice">
    <p className="caption">404</p>
    <h1>{t.notFound}</h1>
    <Link href="/" className="action">{t.back}</Link>
  </main>;
}
