import { redirect } from "next/navigation";
import { StudyPlanner } from "@/components/planner/study-planner";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** ИИ-планировщик подготовки к сессии (для студентов). */
export default async function PlannerPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fplanner");
  if (session.role !== "student") redirect("/chat");
  return <StudyPlanner />;
}
