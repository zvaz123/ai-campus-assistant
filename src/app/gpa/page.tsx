import { redirect } from "next/navigation";
import { GpaCalculator } from "@/components/gpa/gpa-calculator";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Калькулятор GPA и прогноз экзамена (для студентов). */
export default async function GpaPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fgpa");
  if (session.role !== "student") redirect("/chat");
  return <GpaCalculator />;
}
