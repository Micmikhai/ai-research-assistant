import { redirect } from "next/navigation";
import { connection } from "next/server";
import ResetPasswordForm from "./ResetPasswordForm";
import SetupNotice from "@/components/SetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata = {
  title: "Choose a new password · AI Research Assistant",
  description: "Set a new password for Mira."
};

// This page reads the session cookie on every request.
export const instant = false;

export default async function ResetPasswordPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  // Wait for the request before the auth client reads the current time.
  await connection();

  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="auth-shell">
      <ResetPasswordForm email={user.email || ""} />
    </main>
  );
}
