import { redirect } from "next/navigation";
import { TeacherCheckin } from "@/components/checkin/teacher-screen";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Экран QR-отметки для преподавателя (выводится на проектор). */
export default async function AttendancePage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fattendance");
  if (session.role !== "teacher") redirect("/chat");
  return <TeacherCheckin />;
}
