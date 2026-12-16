import Link from "next/link";

export default function NotFound() {
  return (
    <section>
      <p className="caption mb-5">Ошибка 404</p>
      <h1>Страница не найдена</h1>
      <Link href="/" className="action">К каталогу</Link>
    </section>
  );
}
