import { redirect } from "next/navigation";
import { AchievementsScreen } from "@/components/achievements/achievements";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Достижения: серия без пропусков, значки, рейтинг групп (для студентов). */
export default async function AchievementsPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fachievements");
  if (session.role !== "student") redirect("/chat");
  return <AchievementsScreen />;
}
