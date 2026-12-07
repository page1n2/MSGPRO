"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from "react";
import type { Language, LanguageContextType } from "./types";
import enTranslations from "./locales/en.json";
import viTranslations from "./locales/vi.json";
import zhCNTranslations from "./locales/zh-CN.json";
import materialsViMap from "./locales/materials-vi.json";

export type { Language };

const translations: Record<Language, Record<string, string>> = {
  en: enTranslations,
  vi: viTranslations,
  "zh-CN": zhCNTranslations,
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);
const LANGUAGE_STORAGE_KEY = "msg-mrp-language";
const TRANSLATABLE_ATTRIBUTES = ["placeholder", "title", "aria-label"] as const;

function normalized(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function replacePreservingSpace(original: string, translated: string) {
  const leading = original.match(/^\s*/)?.[0] || "";
  const trailing = original.match(/\s*$/)?.[0] || "";
  return `${leading}${translated}${trailing}`;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY) || localStorage.getItem('language');
    const initial: Language = stored === "vi" || stored === "zh-CN" ? stored : "en";
    setLanguageState(initial);
    document.documentElement.lang = initial;
    setIsHydrated(true);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    localStorage.setItem('language', lang);
    document.documentElement.lang = lang;
  }, []);

  const t = useCallback((key: string, params?: Record<string, string>): string => {
    let text = translations[language][key] || translations.en[key] || key;
    if (params) {
      Object.entries(params).forEach(([paramKey, value]) => {
        text = text.replace(new RegExp(`\\{${paramKey}\\}`, "g"), value);
      });
    }
    return text;
  }, [language]);

  // Compatibility layer for legacy screens that still render dictionary values
  // directly. It translates exact text and accessibility attributes without
  // changing business data, codes, quantities, Part/LOT/PO/WO identifiers.
  const automaticDictionary = useMemo(() => {
    const map = new Map<string, string>();
    const sourceLanguages = (Object.keys(translations) as Language[]).filter(
      (sourceLanguage) => sourceLanguage !== language
    );
    // Prioritize canonical navigation & common UI keys so duplicate VI labels do not clobber canonical EN headings
    const priorityPrefixes = ["sidebar.", "nav.", "common.", "inv.", "inventoryStatus.", "column.", "parts.", "header."];
    const allKeys = Object.keys(translations.en).sort((a, b) => {
      const pa = priorityPrefixes.findIndex((p) => a.startsWith(p));
      const pb = priorityPrefixes.findIndex((p) => b.startsWith(p));
      const ra = pa === -1 ? 99 : pa;
      const rb = pb === -1 ? 99 : pb;
      return ra - rb;
    });

    allKeys.forEach((key) => {
      const target = translations[language][key];
      for (const sourceLanguage of sourceLanguages) {
        const source = normalized(translations[sourceLanguage][key] || "");
        if (source && target && source !== target && !map.has(source)) {
          map.set(source, target);
        }
      }
    });

    // Bilingual material & warehouse names (Part / Warehouse EN <-> VI)
    const matEntries = Object.entries(materialsViMap as Record<string, string>);
    if (language === "vi") {
      for (const [enName, viName] of matEntries) {
        const src = normalized(enName);
        if (src && viName && !map.has(src)) map.set(src, viName);
      }
    } else if (language === "en") {
      for (const [enName, viName] of matEntries) {
        const src = normalized(viName);
        if (src && enName && !map.has(src)) map.set(src, enName);
      }
    }

    return map;
  }, [language]);

  useEffect(() => {
    if (!isHydrated || typeof document === "undefined") return;
    let applying = false;

    const translateTextNode = (node: Text) => {
      if (node.parentElement?.closest("[data-i18n-skip], script, style, code, pre")) return;
      const current = normalized(node.data);
      const translated = automaticDictionary.get(current);
      if (translated) node.data = replacePreservingSpace(node.data, translated);
    };

    const translateElement = (element: Element) => {
      if (element.closest("[data-i18n-skip]")) return;
      for (const attribute of TRANSLATABLE_ATTRIBUTES) {
        const currentValue = element.getAttribute(attribute);
        if (!currentValue) continue;
        const translated = automaticDictionary.get(normalized(currentValue));
        if (translated) element.setAttribute(attribute, translated);
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        translateTextNode(node as Text);
        node = walker.nextNode();
      }
    };

    const apply = (node: Node) => {
      if (applying) return;
      applying = true;
      try {
        if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text);
        else if (node.nodeType === Node.ELEMENT_NODE) translateElement(node as Element);
      } finally {
        applying = false;
      }
    };

    if (document.body) translateElement(document.body);
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData" || mutation.type === "attributes") {
          apply(mutation.target);
        }
        mutation.addedNodes.forEach(apply);
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRIBUTES],
    });
    return () => observer.disconnect();
  }, [automaticDictionary, isHydrated]);

  const contextValue = useMemo(() => ({ language, setLanguage, t, isHydrated }), [language, setLanguage, t, isHydrated]);
  return <LanguageContext.Provider value={contextValue}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within a LanguageProvider");
  return context;
}
