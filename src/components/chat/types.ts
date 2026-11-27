import type { AssistantResponse } from "@/lib/ai/types";

export type ChatError = "generic" | "session" | "rate";

/** Что хранится о прикреплённом файле в истории (сам файл не сохраняется). */
export interface AttachmentMeta {
  name: string;
  kind: "image" | "pdf";
  /** маленькое превью (data:image/jpeg) — только для фото */
  thumb?: string;
}

/** Файл, готовый к отправке на сервер. */
export interface AttachmentPayload {
  name: string;
  mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  data: string;
}

export type ChatMessage =
  | { id: string; role: "user"; content: string; at: number; attachment?: AttachmentMeta }
  | { id: string; role: "assistant"; response: AssistantResponse; at: number; rating?: 1 | -1 }
  | { id: string; role: "error"; error: ChatError; retryText: string; at: number };
