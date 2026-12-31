"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    /** Set by INSTALL_CAPTURE_SCRIPT in the root layout if the event fired before hydration. */
    __stockingInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const DISMISS_KEY = "stocking.installDismissed";

/**
 * Inline script for the root layout <head>. `beforeinstallprompt` can fire before React hydrates,
 * so it is captured here and picked up later by the install components.
 */
export const INSTALL_CAPTURE_SCRIPT = `(function(){try{window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__stockingInstallPrompt=e;window.dispatchEvent(new Event("stocking:installprompt"));});window.addEventListener("appinstalled",function(){window.__stockingInstallPrompt=null;window.dispatchEvent(new Event("stocking:appinstalled"));});}catch(e){}})();`;

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  const ua = window.navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  // iPadOS Safari reports itself as a Mac.
  return /macintosh/i.test(ua) && window.navigator.maxTouchPoints > 1;
}

function isIosInAppBrowser(): boolean {
  return isIos() && !/safari/i.test(window.navigator.userAgent.replace(/crios|fxios|edgios/gi, ""));
}

// Module-level store for install state so components can read it via useSyncExternalStore.
interface InstallState {
  canPrompt: boolean;
  installed: boolean;
  ios: boolean;
}
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
let listening = false;
const installListeners = new Set<() => void>();
const SERVER_INSTALL_STATE: InstallState = { canPrompt: false, installed: false, ios: false };
let clientInstallState: InstallState = SERVER_INSTALL_STATE;

function emitInstall() {
  installListeners.forEach((l) => l());
}

function subscribeInstall(cb: () => void) {
  if (!listening) {
    listening = true;
    installedFlag = isStandalone();
    if (window.__stockingInstallPrompt) deferredPrompt = window.__stockingInstallPrompt;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      emitInstall();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("stocking:installprompt", () => {
      if (window.__stockingInstallPrompt) deferredPrompt = window.__stockingInstallPrompt;
      emitInstall();
    });
    const onInstalled = () => {
      installedFlag = true;
      deferredPrompt = null;
      window.__stockingInstallPrompt = null;
      emitInstall();
    };
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("stocking:appinstalled", onInstalled);
  }
  installListeners.add(cb);
  return () => {
    installListeners.delete(cb);
  };
}

function getInstallState(): InstallState {
  const next = { canPrompt: Boolean(deferredPrompt), installed: installedFlag || isStandalone(), ios: isIos() };
  if (
    next.canPrompt !== clientInstallState.canPrompt ||
    next.installed !== clientInstallState.installed ||
    next.ios !== clientInstallState.ios
  ) {
    clientInstallState = next;
  }
  return clientInstallState;
}

function useInstall() {
  const state = useSyncExternalStore(subscribeInstall, getInstallState, () => SERVER_INSTALL_STATE);
  const install = async () => {
    const prompt = deferredPrompt;
    if (!prompt) return false;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") installedFlag = true;
      deferredPrompt = null;
      window.__stockingInstallPrompt = null;
      emitInstall();
      return choice.outcome === "accepted";
    } catch {
      // The prompt can only be used once, or the browser refused it. No error is shown.
      deferredPrompt = null;
      emitInstall();
      return false;
    }
  };
  return { ...state, install };
}

const SHARE_HINT = "אחרי ההתקנה באנדרואיד אפשר לשתף קישור לחשבונית ישירות ל־Stocking מתפריט השיתוף.";

/** Instructions sheet: iPhone/iPad (Safari) or manual browser instructions. */
function InstallInstructionsSheet({ ios, onClose }: { ios: boolean; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const inApp = ios && isIosInAppBrowser();
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="install-sheet-title" onClick={(e) => e.stopPropagation()} data-testid="install-sheet">
        <div className="sheet-handle" aria-hidden />
        <div className="row-between">
          <div id="install-sheet-title" className="fw7" style={{ fontSize: 16 }}>התקנת האפליקציה</div>
          <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={onClose} aria-label="סגירה"><X size={14} strokeWidth={1.85} /></button>
        </div>
        {ios ? (
          <>
            {inApp ? (
              <div className="alert-banner"><div className="fs12">נראה שהדף פתוח בדפדפן שבתוך אפליקציה אחרת. פתחו אותו קודם ב־Safari.</div></div>
            ) : null}
            <ol className="col fs13" style={{ gap: 10, paddingInlineStart: 20, margin: 0 }}>
              <li>פתחו את Stocking ב־Safari.</li>
              <li>לחצו על כפתור השיתוף <Share size={15} strokeWidth={1.85} aria-hidden style={{ display: "inline", verticalAlign: "-2px" }} /> בתחתית המסך.</li>
              <li>בחרו <SquarePlus size={15} strokeWidth={1.85} aria-hidden style={{ display: "inline", verticalAlign: "-2px" }} /> <b>״הוספה למסך הבית״</b>.</li>
              <li>לחצו על <b>״הוסף״</b>.</li>
            </ol>
            <div className="fs12 sec">באייפון אי אפשר לשתף קישור ישירות לאפליקציה. מעתיקים את הקישור לחשבונית ומדביקים אותו במסך הקבלות, בלשונית ״קבלה מקישור״.</div>
          </>
        ) : (
          <div className="col fs13" style={{ gap: 8 }}>
            <div>בדפדפן הזה אפשר להתקין דרך תפריט הדפדפן:</div>
            <ul className="col" style={{ gap: 6, paddingInlineStart: 20, margin: 0 }}>
              <li>Chrome או Edge במחשב: סמל ההתקנה בשורת הכתובת, או תפריט ← ״התקנת האפליקציה״.</li>
              <li>Chrome באנדרואיד: תפריט ← ״הוספה למסך הבית״ ← ״התקנה״.</li>
              <li>באייפון ובאייפד: Safari ← שיתוף ← ״הוספה למסך הבית״.</li>
            </ul>
          </div>
        )}
        <div className="fs12 sec">{SHARE_HINT}</div>
        <button type="button" className="btn btn-primary" onClick={onClose}>הבנתי</button>
      </div>
    </div>
  );
}

/** Settings card explaining how to install the app on the home screen. */
export function InstallSection() {
  const { canPrompt, installed, ios, install } = useInstall();
  const [sheet, setSheet] = useState(false);
  return (
    <div className="card col" style={{ gap: 9 }} data-testid="install-card">
      <div className="card-title"><span>התקנת האפליקציה</span>{installed ? <span className="chip ok">מותקן</span> : null}</div>
      {installed ? (
        <div className="fs12 sec">Stocking מותקן במכשיר הזה ופועל כמו אפליקציה. {SHARE_HINT}</div>
      ) : (
        <>
          <div className="fs12 sec">התקינו את Stocking כדי לפתוח אותו ממסך הבית, במסך מלא. {SHARE_HINT}</div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ alignSelf: "flex-start" }}
            onClick={() => (canPrompt ? void install() : setSheet(true))}
          >
            <Download size={14} strokeWidth={1.85} aria-hidden /> התקנת האפליקציה
          </button>
        </>
      )}
      {sheet ? <InstallInstructionsSheet ios={ios} onClose={() => setSheet(false)} /> : null}
    </div>
  );
}

const dismissListeners = new Set<() => void>();
function subscribeDismiss(cb: () => void) {
  dismissListeners.add(cb);
  return () => {
    dismissListeners.delete(cb);
  };
}
function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** Dismissible banner suggesting installation, shown on the inventory screen. */
export function InstallBanner() {
  const { canPrompt, installed, ios, install } = useInstall();
  const storedDismissed = useSyncExternalStore(subscribeDismiss, readDismissed, () => true);
  const [dismissedNow, setDismissedNow] = useState(false);
  const [sheet, setSheet] = useState(false);
  const dismissed = storedDismissed || dismissedNow;
  if (installed || dismissed) return null;
  const dismiss = () => {
    setDismissedNow(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    dismissListeners.forEach((l) => l());
  };
  return (
    <div className="install-banner" data-testid="install-banner">
      <Download size={18} strokeWidth={1.85} style={{ color: "var(--primary-ink)" }} aria-hidden />
      <div className="install-banner-text" style={{ flexGrow: 1, minWidth: 0 }}>
        <div className="fs13 fw6" style={{ color: "var(--primary-ink)" }}>התקינו את Stocking במסך הבית</div>
        <div className="fs11 sec">{canPrompt ? "גישה מהירה ומסך מלא. " : ""}{SHARE_HINT}</div>
      </div>
      <button
        type="button"
        className="btn btn-primary btn-sm install-banner-install"
        style={{ whiteSpace: "nowrap" }}
        onClick={() => (canPrompt ? void install() : setSheet(true))}
      >
        {ios && !canPrompt ? "איך מתקינים?" : "התקנת האפליקציה"}
      </button>
      <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={dismiss} aria-label="סגירה"><X size={14} strokeWidth={1.85} /></button>
      {sheet ? <InstallInstructionsSheet ios={ios} onClose={() => setSheet(false)} /> : null}
    </div>
  );
}
