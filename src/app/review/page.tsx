import { redirect } from "next/navigation";
import { AnswerReview } from "@/components/review/answer-review";
import { getSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

/** Разбор ответов ассистента: 👎 и вопросы без ответа в базе знаний (только преподаватели). */
export default async function ReviewPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Freview");
  if (session.role !== "teacher") redirect("/chat");
  return <AnswerReview />;
}
