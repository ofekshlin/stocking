import type { Metadata } from "next";
import Link from "next/link";
import { House } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { googleConfigured } from "@/lib/auth";

export const metadata: Metadata = { title: "התחברות" };

export default function LoginPage() {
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
            <div className="fs12">התחברות עם Google עדיין לא הוגדרה בשרת (חסרים GOOGLE_CLIENT_ID ו־GOOGLE_CLIENT_SECRET). בינתיים אפשר להתרשם מהאפליקציה במצב הדגמה.</div>
          </div>
        ) : null}
        <Link href="/inventory" className="btn btn-soft">כניסה למצב הדגמה</Link>
      </div>
    </div>
  );
}
