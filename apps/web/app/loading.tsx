"use client";

import { usePreferences } from "./gallery/preferences";

export default function Loading() {
  const { t } = usePreferences();
  return <p className="notice" role="status">{t.fetching}</p>;
}
