"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { clearPendingShareAction } from "@/app/share-actions";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      onClick={async () => {
        await clearPendingShareAction().catch(() => undefined);
        await authClient.signOut();
        router.push("/login");
        router.refresh();
      }}
    >
      יציאה
    </button>
  );
}

export function DeleteAccountButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-danger-soft btn-sm"
      onClick={async () => {
        if (!window.confirm("למחוק את החשבון? הפעולה אינה הפיכה.")) return;
        await clearPendingShareAction().catch(() => undefined);
        const res = await authClient.deleteUser();
        if (res?.error) {
          window.alert("מחיקת החשבון נכשלה. ייתכן שצריך להתחבר מחדש ולנסות שוב.");
          return;
        }
        router.push("/login");
      }}
    >
      מחיקת חשבון
    </button>
  );
}
