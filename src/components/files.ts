"use client";

import type { AttachmentMeta, AttachmentPayload } from "@/components/chat/types";

export const MAX_PDF_MB = 3;
const MAX_IMAGE_SIDE = 1600;

/** base64 без префикса data: */
export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Фото сжимаем в браузере (до 1600 px, JPEG): быстрее отправка и укладываемся в лимит сервера. */
export async function prepareImage(file: File): Promise<{ payload: AttachmentPayload; meta: AttachmentMeta }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const draw = (w: number, h: number) => {
    const c = document.createElement("canvas");
    c.width = Math.round(w);
    c.height = Math.round(h);
    c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
    return c;
  };
  const big = draw(bitmap.width * scale, bitmap.height * scale);
  const blob = await new Promise<Blob>((res, rej) => big.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
  const ts = 240 / Math.max(bitmap.width, bitmap.height);
  const thumb = draw(bitmap.width * ts, bitmap.height * ts).toDataURL("image/jpeg", 0.7);
  bitmap.close();
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return { payload: { name, mime: "image/jpeg", data: await toBase64(blob) }, meta: { name, kind: "image", thumb } };
}

/** Фото или PDF → готово к отправке. Ошибки: "too_big" | "type". */
export async function prepareFile(f: File): Promise<{ payload: AttachmentPayload; meta: AttachmentMeta }> {
  if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
    if (f.size > MAX_PDF_MB * 1024 * 1024) throw new Error("too_big");
    return { payload: { name: f.name, mime: "application/pdf", data: await toBase64(f) }, meta: { name: f.name, kind: "pdf" } };
  }
  if (f.type.startsWith("image/")) {
    try {
      return await prepareImage(f);
    } catch {
      throw new Error("type"); // например, HEIC в браузере без поддержки
    }
  }
  throw new Error("type");
}
