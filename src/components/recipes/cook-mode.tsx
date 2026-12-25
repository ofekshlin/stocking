"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from "lucide-react";
import { cookRecipeAction } from "@/app/recipe-actions";
import { useDemoStore } from "@/components/demo-store";

/** Kitchen mode (SHL-125): large steps, keeps the screen awake, reads steps aloud. */
export function CookMode({ recipeId, title, steps, ingredients, servings }: { recipeId: string; title: string; steps: string[]; ingredients: string[]; servings: number | null }) {
  const [idx, setIdx] = useState(-1); // -1 = ingredients overview
  const [awake, setAwake] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const lockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const acquire = async () => {
      try {
        if (!nav.wakeLock) return;
        const lock = await nav.wakeLock.request("screen");
        if (cancelled) void lock.release();
        else {
          lockRef.current = lock;
          setAwake(true);
        }
      } catch {
        setAwake(false);
      }
    };
    void acquire();
    const onVis = () => { if (document.visibilityState === "visible") void acquire(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      void lockRef.current?.release();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const current = idx < 0 ? "מצרכים: " + ingredients.join(", ") : steps[idx] ?? "";

  const speak = (text: string) => {
    if (!("speechSynthesis" in window)) {
      showToast("הדפדפן לא תומך בהקראה");
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "he-IL";
    u.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const stop = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
        <Link href={"/recipes/" + recipeId} className="btn btn-secondary btn-sm">→ חזרה למתכון</Link>
        <span className={"chip " + (awake ? "ok" : "neutral")}>{awake ? "המסך נשאר דלוק" : "השארת מסך דלוק לא נתמכת כאן"}</span>
      </div>
      <div className="card col" style={{ gap: 14, padding: 20, minHeight: 320 }}>
        <div className="row-between">
          <div className="fw7 fs14">{title}{servings ? " · " + servings + " מנות" : ""}</div>
          <span className="chip primary">{idx < 0 ? "מצרכים" : "שלב " + (idx + 1) + " מתוך " + steps.length}</span>
        </div>
        {idx < 0 ? (
          <ul className="col" style={{ gap: 6, fontSize: 20, paddingInlineStart: 20, margin: 0 }}>
            {ingredients.map((i, k) => <li key={k}>{i}</li>)}
          </ul>
        ) : (
          <div style={{ fontSize: 26, lineHeight: 1.5, fontWeight: 600 }}>{steps[idx]}</div>
        )}
        <div className="row-between" style={{ marginTop: "auto", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary" disabled={idx < 0} onClick={() => { stop(); setIdx((i) => i - 1); }}><ChevronRight size={16} strokeWidth={1.85} aria-hidden /> הקודם</button>
          <button type="button" className="btn btn-soft" onClick={() => (speaking ? stop() : speak(current))}>
            {speaking ? <VolumeX size={16} strokeWidth={1.85} aria-hidden /> : <Volume2 size={16} strokeWidth={1.85} aria-hidden />} {speaking ? "עצירת הקראה" : "הקראה"}
          </button>
          {idx < steps.length - 1 ? (
            <button type="button" className="btn btn-primary" onClick={() => { stop(); setIdx((i) => i + 1); }}>הבא <ChevronLeft size={16} strokeWidth={1.85} aria-hidden /></button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending}
              onClick={() => {
                const fd = new FormData();
                fd.set("recipeId", recipeId);
                if (servings) fd.set("servings", String(servings));
                start(async () => showToast((await cookRecipeAction(fd)).message));
              }}
            >
              סיימתי – עדכן מלאי
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
