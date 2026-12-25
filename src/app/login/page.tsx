import type { Metadata } from "next";
import Link from "next/link";
import { House } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { googleConfigured, devLoginEnabled } from "@/lib/auth";
import { devSignInAction } from "@/app/dev-login-actions";

export const metadata: Metadata = { title: "התחברות" };

export default function LoginPage() {
  if (!googleConfigured) {
    // Technical details stay in the server log; users see a friendly message.
    console.warn("[stocking] Google sign-in is not configured: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see README).");
  }
  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div className="brand-row" style={{ padding: 0 }}>
          <div className="brand-mark"><House size={19} strokeWidth={1.85} aria-hidden /></div>
          <div>
            <div className="brand-title">Stocking</div>
            <div className="brand-sub">מלאי הבית · PWA</div>
          </div>
        </div>
        <div>
          <h1 className="page-title">ברוכים הבאים</h1>
          <p className="fs13 sec" style={{ marginTop: 4 }}>התחברו כדי לנהל את המלאי יחד עם בני הבית.</p>
        </div>
        <GoogleSignInButton disabled={!googleConfigured} />
        {!googleConfigured ? (
          <div className="alert-banner" style={{ alignItems: "flex-start" }}>
            <div className="fs12">ההתחברות עם Google עדיין לא זמינה. בינתיים אפשר להתרשם מהאפליקציה במצב הדגמה.</div>
          </div>
        ) : null}
        {devLoginEnabled ? (
          <div className="col" style={{ gap: 6, borderTop: "1px dashed var(--border)", paddingTop: 10 }}>
            <div className="fs11 muted">כלי פיתוח (לא זמין בגרסת הייצור)</div>
            <div className="row-center" style={{ gap: 6 }}>
              <form action={devSignInAction} style={{ flex: 1 }}>
                <input type="hidden" name="user" value="1" />
                <button type="submit" className="btn btn-soft btn-sm" style={{ width: "100%" }}>כניסת פיתוח</button>
              </form>
              <form action={devSignInAction} style={{ flex: 1 }}>
                <input type="hidden" name="user" value="2" />
                <button type="submit" className="btn btn-secondary btn-sm" style={{ width: "100%" }}>כניסת פיתוח (משתמש 2)</button>
              </form>
            </div>
          </div>
        ) : null}
        <Link href="/inventory" className="btn btn-soft">כניסה למצב הדגמה</Link>
      </div>
    </div>
  );
}
