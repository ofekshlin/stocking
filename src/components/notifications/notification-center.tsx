"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, BellRing, Check, Eye, EyeOff, ShoppingCart, Trash2, X } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import * as A from "@/app/notification-actions";
import type { Alert, NotificationSettings } from "@/lib/alerts";

const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(b64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

type PushState = "loading" | "unsupported" | "unconfigured" | "denied" | "off" | "on" | "ios-install";

function PushSettings({ pushConfigured, settings, deviceCount }: { pushConfigured: boolean; settings: NotificationSettings; deviceCount: number }) {
  const { showToast } = useDemoStore();
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [devices, setDevices] = useState(deviceCount);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: PushState;
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!supported && isIOS && !standalone) next = "ios-install";
      else if (!supported) next = "unsupported";
      else if (!pushConfigured) next = "unconfigured";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        next = sub ? "on" : "off";
      }
      if (!cancelled) setState(next);
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [pushConfigured]);

  const enable = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        showToast("לא ניתנה הרשאה להתראות");
        return;
      }
      const { publicKey } = (await fetch("/api/push/subscribe").then((r) => r.json())) as { publicKey: string | null };
      if (!publicKey) return;
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error("subscribe failed");
      setState("on");
      setDevices((d) => d + 1);
      showToast("התראות לטלפון הופעלו במכשיר הזה");
    } catch {
      showToast("לא הצלחנו להפעיל התראות במכשיר הזה");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub?.endpoint }) });
      await sub?.unsubscribe();
      setState("off");
      setDevices(0);
      showToast("התראות לטלפון כובו");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      const r = (await fetch("/api/push/test", { method: "POST" }).then((x) => x.json())) as { ok: boolean; sent?: number };
      showToast(r.ok ? "נשלחה התראת ניסיון" : "ההתראה לא נשלחה. בדקו שההרשאה פעילה.");
    } finally {
      setBusy(false);
    }
  };

  const note: Record<PushState, string> = {
    loading: "בודקים תמיכה...",
    unsupported: "הדפדפן הזה לא תומך בהתראות Push.",
    unconfigured: "התראות Push עוד לא הוגדרו בשרת (חסרים מפתחות VAPID).",
    denied: "ההתראות חסומות בהגדרות הדפדפן. צריך לאשר אותן שם כדי להפעיל.",
    off: "קבלו לטלפון סיכום יומי של תפוגות ומלאי נמוך, ותזכורות לתכנון קניות ולרענון מלאי.",
    on: "התראות פעילות במכשיר הזה" + (devices > 1 ? " · " + devices + " מכשירים רשומים" : "") + ".",
    "ios-install": "באייפון ובאייפד התראות עובדות רק אחרי שמוסיפים את האפליקציה למסך הבית ופותחים אותה משם.",
  };

  return (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title">
        <span>התראות לטלפון</span>
        {state === "on" ? <BellRing size={16} strokeWidth={1.85} aria-hidden /> : <Bell size={16} strokeWidth={1.85} aria-hidden />}
      </div>
      <div className="fs12 sec">{note[state]}</div>
      <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
        {state === "off" ? (
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={enable}><BellRing size={14} strokeWidth={1.85} aria-hidden /> הפעלת התראות במכשיר הזה</button>
        ) : null}
        {state === "on" ? (
          <>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={test}>שליחת התראת ניסיון</button>
            <button type="button" className="btn btn-danger-soft btn-sm" disabled={busy} onClick={disable}><BellOff size={14} strokeWidth={1.85} aria-hidden /> כיבוי</button>
          </>
        ) : null}
      </div>
      <PushPrefsForm settings={settings} />
    </div>
  );
}

function PushPrefsForm({ settings }: { settings: NotificationSettings }) {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => showToast((await A.saveNotificationSettingsAction(fd)).message));
  };
  const box = (name: string, label: string, checked: boolean) => (
    <label className="row-center fs12" style={{ gap: 8 }}>
      <input type="checkbox" name={name} value="1" defaultChecked={checked} style={{ width: 18, height: 18, accentColor: "var(--primary)" }} />
      {label}
    </label>
  );
  return (
    <form className="col" style={{ gap: 7, borderTop: "1px solid var(--border)", paddingTop: 9 }} onSubmit={submit}>
      <div className="fs12 fw7">מה להציג ועל מה להתריע</div>
      {box("expiryAlerts", "תפוגה: פג תוקף ועומד לפוג", settings.expiryAlerts)}
      {box("lowStockAlerts", "מלאי נמוך מכמות המינימום", settings.lowStockAlerts)}
      {box("householdAlerts", "מטלות, משימות וסוללות", settings.householdAlerts)}
      <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
        {box("weeklyShopping", "תזכורת שבועית לתכנון קניות, ביום", settings.weeklyShopping)}
        <select className="input" name="weeklyShoppingDay" defaultValue={settings.weeklyShoppingDay} aria-label="יום התזכורת השבועית" style={{ width: 110 }}>
          {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
      </div>
      {box("monthlyStock", "תזכורת חודשית לרענון המלאי (ב־1 לחודש)", settings.monthlyStock)}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>שמירת העדפות</button>
    </form>
  );
}

export function NotificationCenter({
  alerts,
  hiddenCount,
  showHidden,
  settings,
  pushConfigured,
  deviceCount,
}: {
  alerts: Alert[];
  hiddenCount: number;
  showHidden: boolean;
  settings: NotificationSettings;
  pushConfigured: boolean;
  deviceCount: number;
}) {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<"all" | "expiry" | "low" | "home">("all");

  const act = (action: (fd: FormData) => Promise<A.NotificationActionResult>, data: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) fd.set(k, v);
    start(async () => showToast((await action(fd)).message));
  };

  const visible = alerts.filter((a) =>
    filter === "all" ? true : filter === "expiry" ? a.kind === "expired" || a.kind === "expiring" : filter === "low" ? a.kind === "low_stock" : ["chore", "task", "battery"].includes(a.kind),
  );
  const counts = {
    expiry: alerts.filter((a) => !a.hidden && (a.kind === "expired" || a.kind === "expiring")).length,
    low: alerts.filter((a) => !a.hidden && a.kind === "low_stock").length,
  };

  const entityId = (a: Alert) => a.key.split(":")[1] ?? "";

  return (
    <>
      <div className="stats-row" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">תפוגה</div><div className="fw7" style={{ fontSize: 20 }}>{counts.expiry}</div></div>
        <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">מלאי נמוך</div><div className="fw7" style={{ fontSize: 20 }}>{counts.low}</div></div>
        <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">הוסתרו</div><div className="fw7" style={{ fontSize: 20 }}>{hiddenCount}</div></div>
      </div>
      <div className="wide-split">
        <div className="col" style={{ gap: 10 }}>
          <div className="pills-row" role="tablist">
            {([["all", "הכל"], ["expiry", "תפוגה"], ["low", "מלאי נמוך"], ["home", "משק הבית"]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={filter === k} className={"pill" + (filter === k ? " active" : "")} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
          <div className="card col" style={{ gap: 8 }}>
            {visible.map((a) => (
              <div key={a.key} className="list-row col" style={{ padding: "9px 11px", gap: 7, alignItems: "stretch", opacity: a.hidden ? 0.6 : 1 }}>
                <div className="row-center" style={{ gap: 9 }}>
                  <span style={{ fontSize: 19 }} aria-hidden>{a.emoji}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="fs13 fw6">{a.href ? <Link href={a.href}>{a.title}</Link> : a.title}</div>
                    <div className="fs11 muted">{a.sub}{a.hidden ? " · הוסתרה" : ""}</div>
                  </div>
                  <span className={"chip " + a.tone}>{a.chip}</span>
                </div>
                {!a.hidden ? (
                  <div className="row-center alert-actions" style={{ gap: 6, flexWrap: "wrap" }}>
                    {a.kind === "expired" || a.kind === "expiring" ? (
                      <>
                        <button type="button" className="btn btn-danger-soft btn-sm" disabled={pending} onClick={() => act(A.discardAlertAction, { batchId: a.batchId ?? "" })}><Trash2 size={13} strokeWidth={1.85} aria-hidden /> זרקתי</button>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => act(A.stillGoodAction, { key: a.key })}><Check size={13} strokeWidth={1.85} aria-hidden /> עדיין טוב</button>
                      </>
                    ) : null}
                    {a.kind === "low_stock" && a.productId ? (
                      <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => act(A.alertToShoppingAction, { productId: a.productId! })}><ShoppingCart size={13} strokeWidth={1.85} aria-hidden /> לרשימת הקניות</button>
                    ) : null}
                    {a.kind === "chore" || a.kind === "task" || a.kind === "battery" ? (
                      <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => act(A.alertDoneAction, { kind: a.kind, id: entityId(a) })}><Check size={13} strokeWidth={1.85} aria-hidden /> {a.kind === "battery" ? "נטענה / הוחלפה" : "בוצע"}</button>
                    ) : null}
                    <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => act(A.dismissAlertAction, { key: a.key })}><X size={13} strokeWidth={1.85} aria-hidden /> הסתרה</button>
                  </div>
                ) : null}
              </div>
            ))}
            {!visible.length ? <div className="fs12 muted">אין התראות פתוחות כאן. הכול מסודר 🌿</div> : null}
            {hiddenCount ? (
              <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
                <Link href={showHidden ? "/notifications" : "/notifications?hidden=1"} className="btn btn-secondary btn-sm">
                  {showHidden ? <EyeOff size={13} strokeWidth={1.85} aria-hidden /> : <Eye size={13} strokeWidth={1.85} aria-hidden />} {showHidden ? "הסתרת המוסתרות" : "הצגת " + hiddenCount + " שהוסתרו"}
                </Link>
                <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => start(async () => showToast((await A.restoreAlertsAction()).message))}>החזרת כל ההתראות שהוסתרו</button>
              </div>
            ) : null}
          </div>
        </div>
        <div className="col" style={{ gap: 10 }}>
          <PushSettings pushConfigured={pushConfigured} settings={settings} deviceCount={deviceCount} />
        </div>
      </div>
    </>
  );
}
