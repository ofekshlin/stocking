"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ChevronLeft, Link as LinkIcon, Mic, Plus, Receipt, ScanLine, Upload } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import { lookupBarcodeAction, type BarcodeLookupResult } from "@/app/barcode-actions";
import { consumeAction, purchaseAction } from "@/app/stock-actions";
import { useStockAction } from "@/components/stock/use-stock-action";
import { CommandPanel } from "./command-panel";

type Mode = "barcode" | "receipt-ai" | "receipt-link" | "voice";

const MODES: { id: Mode; label: string; Icon: typeof ScanLine }[] = [
  { id: "barcode", label: "ברקוד", Icon: ScanLine },
  { id: "receipt-ai", label: "חשבונית AI", Icon: Receipt },
  { id: "receipt-link", label: "קבלה מקישור", Icon: LinkIcon },
  { id: "voice", label: "פקודה קולית", Icon: Mic },
];

interface DetectorLike {
  detect: (source: CanvasImageSource | Blob) => Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts?: { formats?: string[] }) => DetectorLike;

const SOURCE_LABEL: Record<string, string> = {
  household: "מוצר מהקטלוג של הבית",
  israeli: "זוהה במאגר הברקודים הישראלי",
  openfoodfacts: "זוהה ב־Open Food Facts",
};

export function LiveScanScreen() {
  const [mode, setMode] = useState<Mode>("barcode");
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<BarcodeLookupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const { showToast } = useDemoStore();
  const { run, pending } = useStockAction();
  const router = useRouter();

  const lookup = useCallback(async (value: string) => {
    if (!value.trim()) {
      showToast("הקלידו ברקוד");
      return;
    }
    setBusy(true);
    const r = await lookupBarcodeAction(value);
    setBusy(false);
    setResult(r);
    if (!r.ok && r.message) showToast(r.message);
  }, [showToast]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor) {
      setCameraMsg("הדפדפן הזה לא תומך בזיהוי ברקוד מהמצלמה. אפשר להקליד את המספר או לצלם תמונה.");
      setManual(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
      streamRef.current = stream;
      setCameraOn(true);
      setCameraMsg(null);
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const found = await detector.detect(videoRef.current);
          if (found[0]?.rawValue) {
            const value = found[0].rawValue;
            setCode(value);
            stopCamera();
            await lookup(value);
            return;
          }
        } catch {
          // ignore frame errors
        }
        setTimeout(tick, 250);
      };
      void tick();
    } catch {
      setCameraMsg("אין גישה למצלמה. אפשר להקליד את הברקוד ידנית.");
      setManual(true);
    }
  };

  const onImage = async (file: File | undefined) => {
    if (!file) return;
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor) {
      showToast("זיהוי ברקוד מתמונה לא נתמך בדפדפן הזה. הקלידו את המספר.");
      setManual(true);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const found = await new Ctor().detect(bitmap);
      if (found[0]?.rawValue) {
        setCode(found[0].rawValue);
        await lookup(found[0].rawValue);
      } else {
        showToast("לא זוהה ברקוד בתמונה");
      }
    } catch {
      showToast("לא הצלחנו לקרוא את התמונה");
    }
  };

  const modes = (
    <div className="pills-row" role="tablist" aria-label="דרך הזנה">
      {MODES.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={mode === id} className={"pill" + (mode === id ? " active" : "")} onClick={() => setMode(id)}>
          <Icon size={14} strokeWidth={1.85} aria-hidden /> {label}
        </button>
      ))}
    </div>
  );

  const viewfinder = (
    <div className="viewfinder scan-viewfinder">
      <video ref={videoRef} muted playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: cameraOn ? "block" : "none", borderRadius: "inherit" }} />
      <div style={{ position: "absolute", top: 12, insetInline: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, zIndex: 2 }}>
        <span className="chip" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }}><Camera size={13} strokeWidth={1.85} aria-hidden /> {cameraOn ? "סורק..." : "מצלמה אחורית"}</span>
        <span className="chip" style={{ background: "rgba(52,211,153,0.2)", color: "#6EE7B7" }}>קטלוג הבית · Open Food Facts</span>
      </div>
      <div className="vf-frame" style={{ position: "relative", zIndex: 2 }}>
        <span className="vf-corner vf-tl" /><span className="vf-corner vf-tr" />
        <span className="vf-corner vf-bl" /><span className="vf-corner vf-br" />
        <div className="vf-laser" />
      </div>
      <div className="fs12" style={{ color: "rgba(255,255,255,0.78)", marginTop: 14, position: "relative", zIndex: 2 }}>{cameraMsg ?? "כוונו את הברקוד לתוך המסגרת"}</div>
      <div className="row-center" style={{ marginTop: 12, gap: 8, flexWrap: "wrap", justifyContent: "center", position: "relative", zIndex: 2 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => (cameraOn ? stopCamera() : startCamera())}>
          <Camera size={14} strokeWidth={1.85} aria-hidden /> {cameraOn ? "עצירת המצלמה" : "הפעלת מצלמה"}
        </button>
        <label className="btn btn-sm" style={{ background: "rgba(255,255,255,0.14)", color: "#fff", cursor: "pointer" }}>
          <Upload size={14} strokeWidth={1.85} aria-hidden /> ברקוד מצילום
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => onImage(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn btn-sm" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }} onClick={() => setManual((v) => !v)} aria-expanded={manual}>
          הקלדת ברקוד ידנית
        </button>
      </div>
      {manual ? (
        <form
          className="row-center"
          style={{ marginTop: 10, position: "relative", zIndex: 2 }}
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(code);
          }}
        >
          <input className="input" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="7290000066318" aria-label="ברקוד" style={{ width: 170, padding: "6px 10px" }} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "מחפש..." : "חיפוש"}</button>
        </form>
      ) : null}
    </div>
  );

  const match = result?.match ?? null;
  const matched = result ? (
    <div className="card col" style={{ gap: 10, borderColor: "var(--primary)" }}>
      {match ? (
        <>
          <div className="row-between">
            <span className="chip ok"><Check size={12} strokeWidth={2} aria-hidden /> {SOURCE_LABEL[match.source]}</span>
            <span className="fs11 muted" dir="ltr">{result.code}</span>
          </div>
          <div className="row-center" style={{ gap: 11 }}>
            <div className="prod-thumb" style={{ width: 46, height: 46, fontSize: 24, overflow: "hidden" }} aria-hidden>
              {match.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={match.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : "📦"}
            </div>
            <div style={{ flex: 1 }}>
              <div className="fw7 fs14">{match.name}</div>
              {match.brand ? <div className="fs12 sec">{match.brand}</div> : null}
            </div>
          </div>
          {match.productId ? (
            <div className="row-between" style={{ gap: 8 }}>
              <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} disabled={pending} onClick={() => run(purchaseAction, { productId: match.productId!, quantity: 1 })}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוסף למלאי (+1)</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(consumeAction, { productId: match.productId!, quantity: 1 })}>הורד (צריכה)</button>
              <Link href={"/products/" + match.productId} className="btn btn-secondary btn-sm">לדף המוצר</Link>
            </div>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              <div className="fs12 sec">הברקוד עדיין לא משויך למוצר בקטלוג של הבית.</div>
              <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => router.push("/products/new?barcode=" + result.code + "&name=" + encodeURIComponent(match.name ?? ""))}>
                <Plus size={14} strokeWidth={1.85} aria-hidden /> יצירת מוצר מהברקוד
              </button>
              {result.suggestions?.length ? (
                <div className="fs12 sec">או שייכו את הברקוד למוצר קיים בעריכת המוצר: {result.suggestions.map((s) => s.name).join(", ")}</div>
              ) : null}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="row-between">
            <span className="chip warn">הברקוד לא נמצא</span>
            <span className="fs11 muted" dir="ltr">{result.code}</span>
          </div>
          <div className="fs12 sec">אפשר ליצור את המוצר ידנית, והברקוד יישמר עליו לסריקה הבאה.</div>
          <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => router.push("/products/new?barcode=" + result.code)}>
            <Plus size={14} strokeWidth={1.85} aria-hidden /> יצירת מוצר ידנית
          </button>
        </>
      )}
    </div>
  ) : (
    <div className="card col" style={{ gap: 6 }}>
      <div className="card-title"><span>תוצאת סריקה</span></div>
      <div className="fs12 muted">סרקו ברקוד או הקלידו אותו, והמוצר יופיע כאן.</div>
    </div>
  );

  const others = [
    { Icon: Receipt, bg: "var(--accent-soft)", fg: "var(--accent-ink)", title: "סריקת חשבונית עם AI", sub: "צילום, JPG, PNG או PDF — עם מסך אישור לפני שמירה", mode: "receipt-ai" as Mode },
    { Icon: LinkIcon, bg: "var(--info-soft)", fg: "var(--info)", title: "הדבקת קישור לקבלה דיגיטלית", sub: "רמי לוי, יוחננוף, דבאח ועוד", mode: "receipt-link" as Mode },
    { Icon: Mic, bg: "var(--primary-soft)", fg: "var(--primary-ink)", title: "פקודה בעברית בקול או בטקסט", sub: "״השתמשתי ב־2 ביצים״ · ״קניתי חלב עד יום שלישי״", mode: "voice" as Mode },
  ];

  const otherModes = (
    <div className="card col not-phone-flex" style={{ gap: 9 }}>
      <div className="card-title"><span>דרכי הזנה מהירות נוספות</span></div>
      {others.map(({ Icon, bg, fg, title, sub, mode: m }) => (
        <button type="button" className="list-row clickable" style={{ padding: "9px 11px", textAlign: "start", width: "100%" }} key={title} onClick={() => setMode(m)}>
          <div className="kpi-icon" style={{ background: bg, color: fg }}><Icon size={17} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">{title}</div><div className="fs11 muted">{sub}</div></div>
          <ChevronLeft size={16} strokeWidth={1.85} aria-hidden />
        </button>
      ))}
    </div>
  );

  const altPanel =
    mode === "voice" ? (
      <CommandPanel />
    ) : mode !== "barcode" ? (
      <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
        <div className="card-title" style={{ width: "100%" }}><span>{MODES.find((m) => m.id === mode)?.label}</span></div>
        <div className="fs12 sec">
          {mode === "receipt-link"
            ? "מדביקים קישור לקבלה דיגיטלית, והפריטים מוצגים במסך אישור לפני שהם נכנסים למלאי."
            : "מעלים צילום, JPG, PNG או PDF, או מדביקים את טקסט הקבלה. הפריטים מוצגים במסך אישור לפני שהם נכנסים למלאי."}
        </div>
        <Link href={mode === "receipt-link" ? "/receipts?tab=link" : "/receipts"} className="btn btn-primary btn-sm">
          {mode === "receipt-link" ? <LinkIcon size={14} strokeWidth={1.85} aria-hidden /> : <Receipt size={14} strokeWidth={1.85} aria-hidden />}
          {mode === "receipt-link" ? "פתיחת קבלה מקישור" : "העלאת חשבונית"}
        </Link>
      </div>
    ) : null;

  return (
    <>
      {modes}
      {mode === "barcode" ? (
        <>
          <div className="only-wide">
            <div className="wide-split">
              <div className="col" style={{ gap: 12 }}>{viewfinder}</div>
              <div className="col" style={{ gap: 12 }}>{matched}{otherModes}</div>
            </div>
          </div>
          <div className="not-wide col" style={{ gap: 10 }}>
            {viewfinder}
            {matched}
            {otherModes}
          </div>
        </>
      ) : (
        altPanel
      )}
    </>
  );
}
