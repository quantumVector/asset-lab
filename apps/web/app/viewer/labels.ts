export const labels = {
  ru: {
    open: "Открыть в 3D", previous: "Предыдущая модель", next: "Следующая модель", close: "Закрыть",
    out: "Отдалить", in: "Приблизить", reset: "Сбросить", wire: "Сетка", of: "из",
    expand: "На весь экран", shrink: "Свернуть", info: "Сведения", version: "Версия",
    triangles: "Треугольники", size: "GLB, байт", credit: "Атрибуция", license: "Лицензия",
    unspecified: "Не указана", loading: "Загрузка модели…", preview: "Нет превью",
    error: "Не удалось открыть модель", unavailable: "3D недоступно", retry: "Повторить",
    lost: "Потеряно соединение с графическим процессором", scene: "3D-модель",
    help: "Вращение — перетаскивание или стрелки. Масштаб — колесо, щипок или клавиши + и −.",
    light: "Светлая тема", dark: "Тёмная тема", language: "Язык", theme: "Тема",
    title: "Просмотр модели", skip: "К содержанию", crate: "Ящики",
    original: "Название и описание на языке оригинала",
  },
  en: {
    open: "Open in 3D", previous: "Previous model", next: "Next model", close: "Close",
    out: "Zoom out", in: "Zoom in", reset: "Reset", wire: "Wireframe", of: "of",
    expand: "Fullscreen", shrink: "Exit fullscreen", info: "Details", version: "Version",
    triangles: "Triangles", size: "GLB, bytes", credit: "Attribution", license: "License",
    unspecified: "Unspecified", loading: "Loading model…", preview: "Preview unavailable",
    error: "Could not open model", unavailable: "3D unavailable", retry: "Retry",
    lost: "Graphics context lost", scene: "3D model",
    help: "Drag or use arrow keys to rotate. Scroll, pinch or press + and − to zoom.",
    light: "Light mode", dark: "Dark mode", language: "Language", theme: "Theme",
    title: "Model viewer", skip: "Skip to content", crate: "Crates",
    original: "Title and description in the original language",
  },
};
export type Language = keyof typeof labels;
export function triangles(value: number, lang: Language) {
  const plural = new Intl.PluralRules(lang).select(value);
  const unit = lang === "en" ? (plural === "one" ? "triangle" : "triangles")
    : plural === "one" ? "треугольник" : plural === "few" ? "треугольника" : "треугольников";
  return value.toLocaleString(lang === "ru" ? "ru-RU" : "en-US") + " " + unit;
}
