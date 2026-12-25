"use client";

import { useRef, useState, useTransition } from "react";
import { Check, Mic, Send } from "lucide-react";
import { applyCommandAction, previewCommandAction } from "@/app/command-actions";
import type { CommandPreview } from "@/lib/command-runner";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const EXAMPLES = ["השתמשתי ב־2 ביצים", "קניתי חלב עד יום שלישי", "תוסיף 3 עגבניות לרשימה", "כמה חלב יש?", "עדכן תוקף של חלב למחר"];

export function CommandPanel() {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<CommandPreview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [pending, start] = useTransition();
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const runPreview = (value: string, productId?: string | null) => {
    start(async () => {
      const r = await previewCommandAction(value, productId);
      if (r.ok && r.preview) {
        setPreview(r.preview);
        setMessage(null);
      } else {
        setMessage(r.message ?? "משהו השתבש");
      }
    });
  };

  const listen = () => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setMessage("הדפדפן הזה לא תומך בזיהוי דיבור. אפשר להקליד את הפקודה, או להשתמש במיקרופון של המקלדת.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = "he-IL";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? "";
      if (said) {
        setText(said);
        runPreview(said);
      }
    };
    rec.onerror = () => setMessage("לא הצלחתי לשמוע, נסו שוב");
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="card col" style={{ gap: 10 }}>
      <div className="card-title"><span>פקודה בעברית בטקסט או בקול</span></div>
      <form
        className="row-center"
        style={{ gap: 6 }}
        onSubmit={(e) => {
          e.preventDefault();
          runPreview(text);
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="למשל: השתמשתי ב־2 ביצים" aria-label="פקודה" style={{ flex: 1, minWidth: 0 }} />
        <button type="button" className={"icon-btn" + (listening ? " active" : "")} aria-label="דיבור" aria-pressed={listening} onClick={listen} style={listening ? { color: "var(--danger)" } : undefined}>
          <Mic size={17} strokeWidth={1.85} aria-hidden />
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !text.trim()}><Send size={14} strokeWidth={1.85} aria-hidden /> בדיקה</button>
      </form>
      <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" className="chip neutral" style={{ cursor: "pointer" }} onClick={() => { setText(ex); runPreview(ex); }}>{ex}</button>
        ))}
      </div>
      {message ? <div className="fs12" style={{ color: "var(--danger)" }} role="status">{message}</div> : null}
      {preview ? (
        <div className="list-row" style={{ padding: "10px 11px", alignItems: "flex-start" }}>
          <div className="col" style={{ flex: 1, gap: 6 }}>
            <div className="fs13 fw6">{preview.summary}</div>
            {preview.candidates.length > 1 ? (
              <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
                <span className="fs11 muted">התכוונתם ל:</span>
                {preview.candidates.map((c) => (
                  <button key={c.id} type="button" className={"chip " + (preview.product?.id === c.id ? "primary" : "neutral")} style={{ cursor: "pointer" }} onClick={() => runPreview(preview.text, c.id)}>{c.name}</button>
                ))}
              </div>
            ) : null}
            {preview.isUpdate && preview.canApply ? (
              <div className="row-center" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await applyCommandAction(preview.text, preview.product?.id ?? null);
                      setMessage(null);
                      setPreview({ ...preview, summary: r.message, isUpdate: false, canApply: false });
                      if (r.ok) setText("");
                    })
                  }
                >
                  <Check size={14} strokeWidth={2} aria-hidden /> אישור וביצוע
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreview(null)}>ביטול</button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
