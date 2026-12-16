"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section role="alert">
      <h1>Каталог недоступен</h1>
      <button className="action" onClick={reset}>Повторить загрузку</button>
    </section>
  );
}
