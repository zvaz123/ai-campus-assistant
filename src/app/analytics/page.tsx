import { redirect } from "next/navigation";
import { TeacherAnalyticsScreen } from "@/components/analytics/teacher-analytics";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Аналитика преподавателя: тепловая карта посещаемости и прогноз «кто не сдаст». */
export default async function AnalyticsPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fanalytics");
  if (session.role !== "teacher") redirect("/chat");
  return <TeacherAnalyticsScreen />;
}
