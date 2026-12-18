"use client";

import { usePreferences } from "./gallery/preferences";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = usePreferences();
  return <main className="notice">
    <h1 role="alert"><span aria-hidden="true">⚠</span> {t.failed}</h1>
    <button className="action" onClick={reset}>{t.retry}</button>
  </main>;
}
