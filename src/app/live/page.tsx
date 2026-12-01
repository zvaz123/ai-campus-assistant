import { redirect } from "next/navigation";
import { LiveHost } from "@/components/poll/host-screen";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Живой опрос на лекции — экран преподавателя (выводится на проектор). */
export default async function LivePage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Flive");
  if (session.role !== "teacher") redirect("/chat");
  return <LiveHost />;
}
