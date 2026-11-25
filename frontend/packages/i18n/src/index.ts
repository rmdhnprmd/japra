import en from "./en.json";
import id from "./id.json";

export type Locale = "en" | "id";

const dictionaries = { en, id } as const;

export function getPosMessages(locale: Locale = "id") {
  return dictionaries[locale];
}

