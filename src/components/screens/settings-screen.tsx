"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Copy, Download, Monitor, Moon, Shield, Sun, Users } from "lucide-react";
import { PALETTES, type FontSize, type ThemeMode } from "@/lib/preferences";
import { usePreferences } from "@/components/preferences-provider";
import { useToast } from "@/components/toast-store";
import { InstallSection } from "@/components/pwa/install-prompt";

const noopSubscribe = () => () => {};

const THEME_OPTIONS: { id: ThemeMode; label: string; Icon: typeof Sun | null }[] = [
  { id: "light", label: "בהיר", Icon: Sun },
  { id: "dark", label: "כהה", Icon: Moon },
  { id: "auto", label: "אוטומטי", Icon: Monitor },
];
const FONT_OPTIONS: { id: FontSize; label: string }[] = [
  { id: "small", label: "קטן" },
  { id: "regular", label: "רגיל" },
  { id: "large", label: "גדול" },
];

export interface SettingsHousehold {
  name: string;
  joinCode: string;
  members: { userId: string; name: string; role: "admin" | "member"; isYou: boolean }[];
}

export function SettingsScreen({ household, householdManagement }: { household: SettingsHousehold; householdManagement?: ReactNode }) {
  const { theme, palette, fontSize, setTheme, setPalette, setFontSize, resolvedTheme } = usePreferences();
  const { showToast } = useToast();
  const [expiryAlerts, setExpiryAlerts] = useState(true);
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const copyInvite = async () => {
    const url = window.location.origin + "/join?code=" + encodeURIComponent(household.joinCode);
    try {
      await navigator.clipboard.writeText(url);
      showToast("קישור ההזמנה הועתק");
    } catch {
      showToast("קוד ההצטרפות: " + household.joinCode);
    }
  };

  const family = (
    <div className="card col" style={{ gap: 10 }}>
      <div className="card-title"><span>הבית ובני הבית</span><Link href="/settings/household" className="chip primary">המשפחות שלי</Link></div>
      {householdManagement}
      <div className="row-between" style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "10px 12px", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div className="fw7 fs14" style={{ overflowWrap: "anywhere" }}>{household.name}</div>
          <div className="fs11 muted">קוד הצטרפות: <strong dir="ltr">{household.joinCode}</strong> · סנכרון בזמן אמת פעיל</div>
        </div>
        <button type="button" className="btn btn-soft btn-sm" onClick={copyInvite}><Copy size={13} strokeWidth={1.85} aria-hidden /> העתק קישור</button>
      </div>
      {household.members.map((m) => (
        <div className="list-row" key={m.userId} style={{ padding: "9px 11px" }}>
          <div className={"avatar" + (m.isYou ? "" : " partner")} style={{ width: 32, height: 32, fontSize: 12 }}>{m.name.trim().charAt(0)}</div>
          <div style={{ flex: 1, minWidth: 0 }}><div className="fs13 fw6" style={{ overflowWrap: "anywhere" }}>{m.name}{m.isYou ? " (אתם)" : ""}</div></div>
          <span className={"chip " + (m.role === "admin" ? "primary" : "neutral")}>{m.role === "admin" ? "מנהל בית" : "חבר בית"}</span>
        </div>
      ))}
      <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
        <Link href="/settings/household" className="btn btn-primary btn-sm"><Users size={14} strokeWidth={1.85} aria-hidden /> הזמן בן בית</Link>
        <Link href="/onboarding" className="btn btn-secondary btn-sm">עבור לבית אחר</Link>
      </div>
    </div>
  );

  const appearance = (
    <div className="card col" style={{ gap: 11 }}>
      <div className="card-title"><span>תצוגה, גופן והתראות</span></div>

      <div className="row-between setting-row">
        <div>
          <div className="fs13 fw6">מצב צבע</div>
          <div className="fs11 muted">בהיר, כהה או לפי הגדרת המכשיר{mounted && theme === "auto" ? " · כעת " + (resolvedTheme === "dark" ? "כהה" : "בהיר") : ""}</div>
        </div>
        <div className="seg" role="radiogroup" aria-label="מצב צבע">
          {THEME_OPTIONS.map(({ id, label, Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={mounted && theme === id} className={"seg-item" + (mounted && theme === id ? " active" : "")} onClick={() => setTheme(id)}>
              {Icon ? <Icon size={13} strokeWidth={1.85} aria-hidden /> : null} {label}
            </button>
          ))}
        </div>
      </div>

      <div className="divider" />

      <div className="col" style={{ gap: 8 }}>
        <div>
          <div className="fs13 fw6">פלטת צבעים</div>
          <div className="fs11 muted">בחירה אישית לכל משתמש, במצב בהיר וכהה</div>
        </div>
        <div className="palette-grid" role="radiogroup" aria-label="פלטת צבעים">
          {PALETTES.map((p) => {
            const selected = mounted && palette === p.id;
            return (
              <button key={p.id} type="button" role="radio" aria-checked={selected} className="palette-option" onClick={() => setPalette(p.id)}>
                <span className="palette-swatches" aria-hidden>
                  {p.swatches.map((c) => <span key={c} style={{ background: c }} />)}
                </span>
                <span className="row-between" style={{ width: "100%" }}>
                  <span className="fs13 fw6">{p.name}</span>
                  {selected ? <Check size={15} strokeWidth={2.2} style={{ color: "var(--primary)" }} aria-hidden /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="divider" />

      <div className="row-between setting-row">
        <div>
          <div className="fs13 fw6">גודל גופן</div>
          <div className="fs11 muted">נוחות קריאה בטלפון ובמטבח</div>
        </div>
        <div className="seg" role="radiogroup" aria-label="גודל גופן">
          {FONT_OPTIONS.map(({ id, label }) => (
            <button key={id} type="button" role="radio" aria-checked={mounted && fontSize === id} className={"seg-item" + (mounted && fontSize === id ? " active" : "")} onClick={() => setFontSize(id)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="divider" />

      <div className="row-between">
        <div>
          <div className="fs13 fw6">התראת תפוגה מראש (7 ימים)</div>
          <div className="fs11 muted">התראות Push לטלפון (PWA מותקן)</div>
        </div>
        <button type="button" role="switch" aria-checked={expiryAlerts} aria-label="התראת תפוגה מראש" className={"switch" + (expiryAlerts ? " on" : "")} onClick={() => setExpiryAlerts((v) => !v)} />
      </div>
    </div>
  );

  const data = (
    <div className="card col not-phone-flex" style={{ gap: 9 }}>
      <div className="card-title"><span>ייבוא, גיבוי וחשבון</span></div>
      <div className="list-row" style={{ padding: "9px 11px" }}>
        <div className="kpi-icon" style={{ background: "var(--primary-soft)", color: "var(--primary-ink)" }}><Download size={16} strokeWidth={1.85} aria-hidden /></div>
        <div style={{ flex: 1 }}><div className="fs13 fw6">ייבוא מ־Notion</div><div className="fs11 muted">Groceries List · רשימת קניות · Stayed at Home</div></div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => showToast("ייבוא מ־Notion יתווסף בהמשך")}>ייבא</button>
      </div>
      <div className="list-row" style={{ padding: "9px 11px" }}>
        <div className="kpi-icon" style={{ background: "var(--surface-subtle)", color: "var(--text-secondary)" }}><Shield size={16} strokeWidth={1.85} aria-hidden /></div>
        <div style={{ flex: 1 }}><div className="fs13 fw6">גיבוי וייצוא נתונים (JSON / CSV)</div><div className="fs11 muted">ייצוא מלא של המלאי, המתכונים וההוצאות</div></div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => showToast("ייצוא נתונים יתווסף בהמשך")}>ייצא</button>
      </div>
    </div>
  );

  return (
    <div className="wide-split settings-split">
      <div className="col" style={{ gap: 12 }}>{family}</div>
      <div className="col" style={{ gap: 12 }}>
        {appearance}
        <InstallSection />
        {data}
      </div>
    </div>
  );
}
