"use client";

import type { ReactNode } from "react";
import { Checker } from "./Checker";
import { LensMark, LockIcon, MonitorIcon, MoonIcon, SunIcon } from "./icons";
import { usePrefs, type Theme } from "./prefs";

const THEMES: { value: Theme; icon: () => ReactNode; label: "themeLight" | "themeDark" | "themeSystem" }[] = [
  { value: "light", icon: SunIcon, label: "themeLight" },
  { value: "dark", icon: MoonIcon, label: "themeDark" },
  { value: "system", icon: MonitorIcon, label: "themeSystem" },
];

export function App() {
  const { t, lang, theme, setLang, setTheme } = usePrefs();
  return (
    <main className="page">
      <header className="header">
        <div className="brand">
          <span className="brand-mark">
            <LensMark />
          </span>
          <div>
            <h1>RateLens</h1>
            <p>{t.tagline}</p>
          </div>
        </div>
        <div className="toolbar">
          <span className="badge">
            <LockIcon />
            {t.privacy}
          </span>
          <div className="seg compact" role="group" aria-label={t.langGroup}>
            <button type="button" aria-pressed={lang === "en"} aria-label="English" onClick={() => setLang("en")}>
              EN
            </button>
            <button type="button" aria-pressed={lang === "id"} aria-label="Bahasa Indonesia" onClick={() => setLang("id")}>
              ID
            </button>
          </div>
          <div className="seg compact icons" role="group" aria-label={t.themeGroup}>
            {THEMES.map(({ value, icon: Icon, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                aria-label={t[label]}
                title={t[label]}
                onClick={() => setTheme(value)}
              >
                <Icon />
              </button>
            ))}
          </div>
        </div>
      </header>
      <Checker />
      <footer className="footer">{t.footer}</footer>
    </main>
  );
}
