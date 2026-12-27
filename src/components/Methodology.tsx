"use client";

import { MethodologyEn } from "./MethodologyEn";
import { MethodologyId } from "./MethodologyId";
import { usePrefs } from "./prefs";

export function Methodology() {
  return usePrefs().lang === "id" ? <MethodologyId /> : <MethodologyEn />;
}
