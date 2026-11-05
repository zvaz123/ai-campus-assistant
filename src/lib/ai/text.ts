/** Нормализация и токенизация текста для kk / ru / en. */

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[“”«»"'`’]/g, " ")
    .replace(/[^\p{L}\p{N}#№/\-\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set([
  // ru
  "и", "в", "во", "на", "по", "с", "со", "к", "ко", "о", "об", "от", "до", "за", "из", "у", "не", "ли", "же", "а", "но",
  "что", "как", "какой", "какая", "какие", "где", "когда", "это", "мне", "меня", "мой", "моя", "мои", "я", "ты", "вы",
  "нужно", "надо", "можно", "ли", "есть", "для", "при", "или", "ещё", "еще", "сколько", "почему", "зачем", "быть",
  "если", "будет", "буду", "будут", "кто", "чем", "чего", "его", "ее", "их", "мы", "он", "она", "они", "так", "уже",
  "только", "очень", "хочу", "хотел", "хотела", "подскажите", "подскажи", "скажите", "скажи", "пожалуйста", "расскажи",
  "расскажите", "узнать", "получить", "получу", "получил", "получила", "делать", "сделать", "там", "тут", "здесь",
  "взять", "найти", "попасть", "работает", "считается", "происходит", "случится", "бывает", "мой", "свой", "свою",
  // kk
  "және", "мен", "бен", "пен", "да", "де", "та", "те", "қалай", "қандай", "қайда", "неше", "бар", "жоқ", "үшін", "бұл",
  "маған", "менің", "сен", "сіз", "ма", "ме", "ба", "бе", "па", "пе", "керек", "кім", "не", "неге", "қашан", "болады",
  "болса", "алу", "аламын", "айтыңызшы", "айтып", "беріңізші", "өтінемін", "алсам", "алса", "алсаң", "қанша", "қалай",
  // en
  "the", "a", "an", "is", "are", "to", "of", "in", "on", "for", "and", "or", "my", "me", "i", "do", "does", "how", "what",
  "where", "when", "can", "should", "be", "with", "at", "it", "this", "that", "much", "many", "who", "which", "will",
  "if", "get", "please", "tell", "about", "there", "you", "your", "have", "has", "was", "were", "from", "by", "as",
  "not", "need", "want", "would", "could", "happens", "happen", "work", "works", "find", "take", "there",
]);

/** Слишком общие для этого корпуса основы: встречаются почти в каждом документе. */
const GENERIC_STEMS = new Set(["униве", "ску", "сқу", "sku", "вуза", "вузе"]);

export function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
    .map(stem)
    .filter((t) => !GENERIC_STEMS.has(t));
}

/** Грубый, но надёжный для малого корпуса префиксный стемминг. */
export function stem(token: string): string {
  if (/^\d+$/.test(token)) return token;
  return token.length > 5 ? token.slice(0, 5) : token;
}

/** Совпадение «с начала слова». Шаблон с `$` в конце — только целое слово. */
export function matchesPattern(normalizedText: string, pattern: string): boolean {
  const whole = pattern.endsWith("$");
  const p = (whole ? pattern.slice(0, -1) : pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${p}${whole ? "(?:$|[^\\p{L}\\p{N}])" : ""}`, "u");
  return re.test(normalizedText);
}
