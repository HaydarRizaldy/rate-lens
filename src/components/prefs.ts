"use client";

import { useSyncExternalStore } from "react";
import type { Lang } from "@/lib/format";
import { STRINGS } from "@/lib/i18n";

export type Theme = "system" | "light" | "dark";
type Prefs = { lang: Lang; theme: Theme };

const DEFAULTS: Prefs = { lang: "en", theme: "system" };
export const STORAGE = { lang: "rl-lang", theme: "rl-theme" } as const;

let state: Prefs | null = null;
const listeners = new Set<() => void>();

function readStored(): Prefs {
  try {
    const lang = localStorage.getItem(STORAGE.lang);
    const theme = localStorage.getItem(STORAGE.theme);
    return {
      lang: lang === "id" ? "id" : "en",
      theme: theme === "light" || theme === "dark" ? theme : "system",
    };
  } catch {
    return DEFAULTS;
  }
}

function apply(p: Prefs) {
  const root = document.documentElement;
  root.lang = p.lang;
  if (p.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = p.theme;
}

function update(next: Partial<Prefs>) {
  state = { ...(state ?? readStored()), ...next };
  apply(state);
  try {
    localStorage.setItem(STORAGE.lang, state.lang);
    if (state.theme === "system") localStorage.removeItem(STORAGE.theme);
    else localStorage.setItem(STORAGE.theme, state.theme);
  } catch {
    // Storage blocked (private mode): the choice still applies until the page is closed.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Interface language and theme, remembered in this browser only. The prerendered page starts as English + system theme. */
export function usePrefs() {
  const prefs = useSyncExternalStore(
    subscribe,
    () => (state ??= readStored()),
    () => DEFAULTS,
  );
  return {
    ...prefs,
    t: STRINGS[prefs.lang],
    setLang: (lang: Lang) => update({ lang }),
    setTheme: (theme: Theme) => update({ theme }),
  };
}

/** Runs before first paint (inlined in <head>) so a saved dark/light choice never flashes the other theme. */
export const PREFS_BOOT_SCRIPT = `try{var t=localStorage.getItem("${STORAGE.theme}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;if(localStorage.getItem("${STORAGE.lang}")==="id")document.documentElement.lang="id"}catch(e){}`;
