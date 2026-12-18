import { redirect } from "next/navigation";
import LoginForm from "./LoginForm";
import SetupNotice from "@/components/SetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata = {
  title: "Sign in · AI Research Assistant",
  description: "Sign in to Mira, your AI research partner."
};

// This page reads the session cookie on every request.
export const instant = false;

export default async function LoginPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const user = await getCurrentUser();

  if (user) {
    redirect("/");
  }

  return (
    <main className="auth-shell">
      <LoginForm />
    </main>
  );
}
