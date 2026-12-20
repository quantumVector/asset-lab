import type { ProductionModel } from "@assetlab/asset-schema/catalog";

export const labels = {
  ru: {
    open: "Открыть в 3D", previous: "Предыдущая модель", next: "Следующая модель", close: "Закрыть",
    out: "Отдалить", in: "Приблизить", reset: "Сбросить", wire: "Сетка", of: "из",
    expand: "На весь экран", shrink: "Свернуть", info: "Сведения", version: "Версия",
    triangles: "Треугольники", size: "GLB, байт", credit: "Атрибуция", license: "Лицензия",
    aiModel: "Модель ИИ", reasoningEffort: "Уровень рассуждений", versionPreparation: "Подготовка версии",
    unspecified: "Не указана", loading: "Загрузка модели…", preview: "Нет превью",
    error: "Не удалось открыть модель", unavailable: "3D недоступно", retry: "Повторить",
    lost: "Потеряно соединение с графическим процессором", scene: "3D-модель",
    help: "Вращение — перетаскивание или стрелки. Масштаб — колесо, щипок или клавиши + и −.",
    light: "Светлая тема", dark: "Тёмная тема", language: "Язык", theme: "Тема",
    title: "Модели", skip: "К содержанию", build: "Сборка", demo: "Демо",
    search: "Поиск моделей", clear: "Очистить поиск", all: "Все", category: "Категории",
    sort: "Сортировка", default: "По умолчанию", name: "По названию", count: "Меньше треугольников",
    more: "Показать ещё", resetFilters: "Сбросить фильтры", empty: "Пока нет моделей",
    noMatches: "Ничего не найдено", fetching: "Загружаем каталог…", failed: "Каталог недоступен",
    notFound: "Страница не найдена", back: "К каталогу",
    original: "Перевод недоступен. Показаны исходные данные.",
  },
  en: {
    open: "Open in 3D", previous: "Previous model", next: "Next model", close: "Close",
    out: "Zoom out", in: "Zoom in", reset: "Reset", wire: "Wireframe", of: "of",
    expand: "Fullscreen", shrink: "Exit fullscreen", info: "Details", version: "Version",
    triangles: "Triangles", size: "GLB, bytes", credit: "Attribution", license: "License",
    aiModel: "AI model", reasoningEffort: "Reasoning effort", versionPreparation: "Version preparation",
    unspecified: "Unspecified", loading: "Loading model…", preview: "Preview unavailable",
    error: "Could not open model", unavailable: "3D unavailable", retry: "Retry",
    lost: "Graphics context lost", scene: "3D model",
    help: "Drag or use arrow keys to rotate. Scroll, pinch or press + and − to zoom.",
    light: "Light mode", dark: "Dark mode", language: "Language", theme: "Theme",
    title: "Models", skip: "Skip to content", build: "Build", demo: "Demo",
    search: "Search models", clear: "Clear search", all: "All", category: "Categories",
    sort: "Sort by", default: "Default order", name: "Name", count: "Fewest triangles",
    more: "Show more", resetFilters: "Reset filters", empty: "No models yet",
    noMatches: "No matches", fetching: "Loading catalog…", failed: "Catalog unavailable",
    notFound: "Page not found", back: "Back to catalog",
    original: "Translation unavailable. Showing original text.",
  },
};
export type Language = keyof typeof labels;

export const reasoningEfforts = {
  ru: {
    none: { label: "Без рассуждений", description: "Ответ без отдельного этапа рассуждений." },
    minimal: { label: "Минимальный", description: "Самый малый объём вычислений на рассуждение." },
    low: { label: "Низкий", description: "Небольшой объём вычислений на рассуждение." },
    medium: { label: "Средний", description: "Умеренный объём вычислений на рассуждение перед ответом." },
    high: { label: "Высокий", description: "Больше вычислений на анализ задачи перед ответом." },
    xhigh: { label: "Очень высокий", description: "Больше вычислений на анализ задачи, чем при высоком уровне." },
  },
  en: {
    none: { label: "None", description: "The model answers without a separate reasoning step." },
    minimal: { label: "Minimal", description: "The smallest compute budget for reasoning." },
    low: { label: "Low", description: "A small compute budget for reasoning." },
    medium: { label: "Medium", description: "A moderate compute budget for reasoning before answering." },
    high: { label: "High", description: "More compute for analyzing the task before answering." },
    xhigh: { label: "Extra High", description: "More compute for analyzing the task than at High." },
  },
} satisfies Record<Language, Record<ProductionModel["reasoningEffort"], { label: string; description: string }>>;

export function checkLabels(ui: Record<Language, Record<string, string>>) {
  if (Object.keys(ui.ru).length !== Object.keys(ui.en).length ||
      Object.keys(ui.ru).some(key => !ui.ru[key]?.trim() || !ui.en[key]?.trim())) {
    throw new Error("UI translations");
  }
}

export const numbers = { ru: new Intl.NumberFormat("ru-RU"), en: new Intl.NumberFormat("en-US") };
const rules = { ru: new Intl.PluralRules("ru"), en: new Intl.PluralRules("en") };
const units = {
  models: { ru: ["модель", "модели", "моделей"], en: ["model", "models", "models"] },
  triangles: { ru: ["треугольник", "треугольника", "треугольников"], en: ["triangle", "triangles", "triangles"] },
};

export function quantity(value: number, lang: Language, unit: keyof typeof units) {
  const plural = rules[lang].select(value);
  return numbers[lang].format(value) + " " + units[unit][lang][plural === "one" ? 0 : plural === "few" ? 1 : 2];
}
export const triangles = (value: number, lang: Language) => quantity(value, lang, "triangles");
