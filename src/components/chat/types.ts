import type { AssistantResponse } from "@/lib/ai/types";

export type ChatError = "generic" | "session" | "rate";

export type ChatMessage =
  | { id: string; role: "user"; content: string; at: number }
  | { id: string; role: "assistant"; response: AssistantResponse; at: number }
  | { id: string; role: "error"; error: ChatError; retryText: string; at: number };
