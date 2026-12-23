"use client";

import { useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "stocking.installDismissed";

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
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
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      emitInstall();
    });
    window.addEventListener("appinstalled", () => {
      installedFlag = true;
      deferredPrompt = null;
      emitInstall();
    });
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
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") installedFlag = true;
    deferredPrompt = null;
    emitInstall();
    return choice.outcome === "accepted";
  };
  return { ...state, install };
}

/** Settings card explaining how to install the app on the home screen. */
export function InstallSection() {
  const { canPrompt, installed, ios, install } = useInstall();
  return (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title"><span>התקנה במסך הבית</span>{installed ? <span className="chip ok">מותקן</span> : null}</div>
      {installed ? (
        <div className="fs12 sec">Stocking מותקן במכשיר הזה ופועל כמו אפליקציה.</div>
      ) : canPrompt ? (
        <div className="row-between" style={{ gap: 8 }}>
          <div className="fs12 sec">התקינו את Stocking כדי לפתוח אותו ממסך הבית, במסך מלא.</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void install()}><Download size={14} strokeWidth={1.85} aria-hidden /> התקנה</button>
        </div>
      ) : ios ? (
        <div className="fs12 sec row-center" style={{ gap: 6 }}>
          <Share size={14} strokeWidth={1.85} aria-hidden /> ב־Safari: לחצו על כפתור השיתוף ואז על ״הוסף למסך הבית״.
        </div>
      ) : (
        <div className="fs12 sec">בדפדפן שתומך בהתקנה תופיע כאן אפשרות להתקין. בכרום: תפריט הדפדפן ← ״התקנת האפליקציה״.</div>
      )}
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
  const dismissed = storedDismissed || dismissedNow;
  if (installed || dismissed || (!canPrompt && !ios)) return null;
  const dismiss = () => {
    setDismissedNow(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    dismissListeners.forEach((l) => l());
  };
  return (
    <div className="install-banner">
      <Download size={18} strokeWidth={1.85} style={{ color: "var(--primary-ink)" }} aria-hidden />
      <div style={{ flex: 1 }}>
        <div className="fs13 fw6" style={{ color: "var(--primary-ink)" }}>התקינו את Stocking במסך הבית</div>
        <div className="fs11 sec">{canPrompt ? "גישה מהירה, מסך מלא ועבודה גם בלי רשת." : "ב־Safari: שיתוף ← ״הוסף למסך הבית״."}</div>
      </div>
      {canPrompt ? <button type="button" className="btn btn-primary btn-sm" onClick={() => void install()}>התקנה</button> : null}
      <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={dismiss} aria-label="סגירה"><X size={14} strokeWidth={1.85} /></button>
    </div>
  );
}
