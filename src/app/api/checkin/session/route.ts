import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { closeSession, getTeacherSession, setMark, startSession, view } from "@/lib/checkin/store";
import type { CheckinOverview } from "@/lib/checkin/types";
import { getProvider } from "@/lib/university";
import { addDays, campusNow, toMinutes } from "@/lib/university/time";
import type { CampusUser, Lesson } from "@/lib/university/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } };

async function teacher() {
  const s = await getSession();
  if (!s) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  const user = sessionToUser(s);
  if (user.role !== "teacher") return { error: NextResponse.json({ error: "teacher_only" }, { status: 403 }) };
  return { user };
}

/** Пары, на которые можно запустить отметку: сегодняшние (ещё не закончившиеся), иначе ближайший учебный день. */
async function candidateLessons(user: CampusUser): Promise<{ lessons: Lesson[]; date: string | null }> {
  const provider = getProvider();
  const now = campusNow();
  const today = (await provider.getSchedule(user, now.date)).filter((l) => !l.cancelled && l.group);
  const upcoming = today.filter((l) => toMinutes(l.end) > now.minutes);
  if (upcoming.length) return { lessons: upcoming, date: now.date };
  if (today.length) return { lessons: today, date: now.date };
  for (let i = 1; i <= 7; i++) {
    const date = addDays(now.date, i);
    const lessons = (await provider.getSchedule(user, date)).filter((l) => !l.cancelled && l.group);
    if (lessons.length) return { lessons, date };
  }
  return { lessons: [], date: null };
}

/** GET — активная отметка (или ?id=) и список пар для новой. */
export async function GET(req: Request) {
  const t = await teacher();
  if (t.error) return t.error;
  const id = new URL(req.url).searchParams.get("id");
  const provider = getProvider();
  const s = await getTeacherSession(t.user.id, id, provider);
  if (id) return s ? NextResponse.json(await view(s), noStore) : NextResponse.json({ error: "not_found" }, { status: 404 });
  const { lessons, date } = await candidateLessons(t.user);
  const body: CheckinOverview = { active: s ? await view(s) : null, lessons, lessonsDate: date };
  return NextResponse.json(body, noStore);
}

const StartBody = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), period: z.number().int().min(1).max(12), group: z.string().min(1).max(40) });

/** POST — начать отметку на выбранную пару. */
export async function POST(req: Request) {
  const t = await teacher();
  if (t.error) return t.error;
  const parsed = StartBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const { date, period, group } = parsed.data;
  const provider = getProvider();
  const lesson = (await provider.getSchedule(t.user, date)).find((l) => l.period === period && l.group === group && !l.cancelled);
  if (!lesson) return NextResponse.json({ error: "lesson_not_found" }, { status: 404 });

  const roster = provider.getGroupRoster ? await provider.getGroupRoster(group).catch(() => []) : [];
  const s = await startSession(
    {
      teacherId: t.user.id,
      courseName: lesson.courseName,
      groupCode: group,
      // отметка ставится за сегодняшний день
      lessonDate: campusNow().date,
      period: lesson.period,
      start: lesson.start,
      end: lesson.end,
      room: lesson.room,
      building: lesson.building ?? null,
      roster,
    },
    provider,
  );
  return NextResponse.json(await view(s), noStore);
}

const MarkBody = z.object({ id: z.string().min(6).max(40), studentId: z.string().min(1).max(80), mark: z.enum(["present", "half", "absent"]) });

/** PATCH — ручная отметка: присутствовал / полпары (1 пропуск) / отсутствовал (пропуск пары). */
export async function PATCH(req: Request) {
  const t = await teacher();
  if (t.error) return t.error;
  const parsed = MarkBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const { id, studentId, mark } = parsed.data;
  const s = await setMark(t.user.id, id, studentId, mark, getProvider());
  return s ? NextResponse.json(await view(s), noStore) : NextResponse.json({ error: "not_found" }, { status: 404 });
}

/** DELETE ?id= — завершить отметку (отсутствующим ставится пропуск пары = 2 урока). */
export async function DELETE(req: Request) {
  const t = await teacher();
  if (t.error) return t.error;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const s = await closeSession(t.user.id, id, getProvider());
  return s ? NextResponse.json(await view(s), noStore) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
