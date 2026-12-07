import { z } from "zod";
import { changeLesson, restoreLesson, upcomingLessons } from "@/lib/journal";
import { getProvider } from "@/lib/university";
import { NextResponse } from "next/server";
import { asTeacher } from "../guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — пары преподавателя на две недели и список аудиторий. */
export async function GET() {
  return asTeacher(async (teacher) => {
    const provider = getProvider();
    return { lessons: await upcomingLessons(provider, teacher), rooms: (await provider.listClassrooms?.()) ?? [] };
  });
}

const Lesson = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  group: z.string().min(1).max(40),
  period: z.number().int().min(1).max(10),
};
const Change = z.object({
  ...Lesson,
  cancelled: z.boolean(),
  room: z.string().max(40).nullable(),
  note: z.string().trim().max(200).nullable(),
});

/** PUT — отменить пару, сменить аудиторию или оставить объявление. */
export async function PUT(req: Request) {
  const parsed = Change.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  return asTeacher((teacher) => changeLesson(getProvider(), teacher, { ...parsed.data, note: parsed.data.note || null }));
}

/** DELETE — вернуть пару как в расписании. */
export async function DELETE(req: Request) {
  const parsed = z.object(Lesson).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const { date, group, period } = parsed.data;
  return asTeacher((teacher) => restoreLesson(getProvider(), teacher, date, group, period));
}
