import { redirect } from "next/navigation";
import { connection } from "next/server";
import ResearchAssistant from "@/components/ResearchAssistant";
import SetupNotice from "@/components/SetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";
import { listConversations } from "@/lib/server/history";

// The page reads the session cookie and the user's history on every request.
export const instant = false;

export default async function Home() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  // Wait for the real request before reading the session. Supabase's auth
  // client reads the current time, which Next.js only allows after request
  // data (or connection()) has been accessed.
  await connection();

  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  let conversations = [];

  try {
    conversations = await listConversations(user.id);
  } catch (error) {
    console.error("Could not load conversation history:", error);
  }

  return (
    <ResearchAssistant
      userEmail={user.email || ""}
      initialConversations={conversations}
    />
  );
}
