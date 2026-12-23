import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { JoinByCodeForm } from "@/components/household/household-forms";
import { AcceptInviteForm } from "@/components/household/accept-invite-form";

export const metadata: Metadata = { title: "הצטרפות לבית" };

export default async function JoinPage({ searchParams }: PageProps<"/join">) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" ? sp.code : undefined;
  const invite = typeof sp.invite === "string" ? sp.invite : undefined;
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <h1 className="page-title">הצטרפות לבית</h1>
        {!session ? (
          <>
            <p className="fs13 sec">כדי להצטרף צריך קודם להתחבר עם Google.</p>
            <Link href="/login" className="btn btn-primary">להתחברות</Link>
          </>
        ) : invite ? (
          <AcceptInviteForm token={invite} />
        ) : (
          <JoinByCodeForm defaultCode={code} />
        )}
      </div>
    </div>
  );
}
