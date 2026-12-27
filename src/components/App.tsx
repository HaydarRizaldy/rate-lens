"use client";

import { useState, type ReactNode } from "react";
import { Checker } from "./Checker";
import { EMPTY_SHORTLIST, Shortlist } from "./Shortlist";
import { LensMark, LockIcon, MonitorIcon, MoonIcon, SunIcon } from "./icons";
import { usePrefs, type Theme } from "./prefs";

const THEMES: { value: Theme; icon: () => ReactNode; label: "themeLight" | "themeDark" | "themeSystem" }[] = [
  { value: "light", icon: SunIcon, label: "themeLight" },
  { value: "dark", icon: MoonIcon, label: "themeDark" },
  { value: "system", icon: MonitorIcon, label: "themeSystem" },
];

export function App() {
  const { t, lang, theme, setLang, setTheme } = usePrefs();
  const [view, setView] = useState<"single" | "shortlist">("single");
  const [shortlist, setShortlist] = useState(EMPTY_SHORTLIST);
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
      <div className="seg view-tabs" role="group" aria-label={t.viewGroup}>
        <button type="button" aria-pressed={view === "single"} onClick={() => setView("single")}>
          {t.tabSingle}
        </button>
        <button type="button" aria-pressed={view === "shortlist"} onClick={() => setView("shortlist")}>
          {t.tabShortlist}
        </button>
      </div>
      {/* The single check stays mounted (hidden) so its result and draft survive a switch; the shortlist's inputs live here. */}
      <div hidden={view !== "single"}>
        <Checker />
      </div>
      {view === "shortlist" && <Shortlist state={shortlist} onChange={setShortlist} />}
      <footer className="footer">
        {t.footer} <a href="/methodology">{t.howItWorks}</a>
        <p className="made-by">
          {t.madeBy} Haydar Rizaldy · <a href="https://haydarrizaldy.vercel.app">{t.portfolio}</a> ·{" "}
          <a href="https://github.com/HaydarRizaldy/rate-lens">GitHub</a> ·{" "}
          <a href="https://www.linkedin.com/in/haydar-rizaldy/">LinkedIn</a>
        </p>
      </footer>
    </main>
  );
}
