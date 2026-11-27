import { redirect } from "next/navigation";
import { QuizGenerator } from "@/components/quiz/quiz-generator";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** ИИ-генератор тестов для рубежного контроля (для преподавателей). */
export default async function QuizGenPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fquiz-gen");
  if (session.role !== "teacher") redirect("/chat");
  return <QuizGenerator />;
}
