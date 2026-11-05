import { redirect } from "next/navigation";
import { ChatApp } from "@/components/chat/chat-app";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <ChatApp user={sessionToUser(session)} demo={config.isDemo} llmReady={isGeminiConfigured()} />;
}
