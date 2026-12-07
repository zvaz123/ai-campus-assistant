import { redirect } from "next/navigation";
import { TeacherJournal } from "@/components/journal/teacher-journal";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Журнал преподавателя: баллы и замены пар. */
export default async function JournalPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fjournal");
  if (session.role !== "teacher") redirect("/chat");
  return <TeacherJournal />;
}
