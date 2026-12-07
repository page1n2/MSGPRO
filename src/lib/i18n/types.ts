export type Language = "en" | "vi" | "zh-CN";

export interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string>) => string;
  isHydrated: boolean;
}
