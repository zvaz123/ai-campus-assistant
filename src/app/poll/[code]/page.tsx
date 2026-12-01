import { PollPlayer } from "@/components/poll/player-screen";

export const dynamic = "force-dynamic";

/** Телефон участника живого опроса. Вход в аккаунт не нужен — достаточно имени. */
export default async function PollPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PollPlayer code={/^\d{6}$/.test(code) ? code : "000000"} />;
}
