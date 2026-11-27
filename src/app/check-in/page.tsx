import { redirect } from "next/navigation";
import { StudentCheckin } from "@/components/checkin/student-screen";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Сюда ведёт QR-код с экрана преподавателя: /check-in?s=<сессия>&t=<код>. */
export default async function CheckInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const s = typeof sp.s === "string" ? sp.s : "";
  const t = typeof sp.t === "string" ? sp.t : "";
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/check-in?s=${s}&t=${t}`)}`);
  return <StudentCheckin s={s} t={t} group={session.group ?? null} />;
}
