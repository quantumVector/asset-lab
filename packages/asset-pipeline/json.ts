// JSON.parse проверяет грамматику, но теряет повторные поля. В исходном тексте
// после разбора двоеточие за строкой однозначно отличает ключ от значения.
export function parseJson(source: string) {
  const value = JSON.parse(source);
  const objects: Set<string>[] = [];
  for (const [token, colon] of source.matchAll(/"[^"\\]*(?:\\.[^"\\]*)*"(\s*:)?|[{}]/g)) {
    if (token === "{") objects.push(new Set());
    else if (token === "}") objects.pop();
    else if (colon) {
      const key: string = JSON.parse(token.slice(0, -colon.length));
      const fields = objects.at(-1)!;
      if (fields.has(key)) throw new SyntaxError("Повтор ключа JSON " + key);
      fields.add(key);
    }
  }
  return value;
}
