import { NextResponse } from "next/server";
import { z } from "zod";
import { gradebook, gradeHistory, setGrade, teachingUnits } from "@/lib/journal";
import { getProvider } from "@/lib/university";
import { asTeacher } from "../guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — группы и дисциплины преподавателя; с ?group=&course= — ведомость; ещё с &student= — история оценки. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const group = q.get("group");
  const course = q.get("course");
  const student = q.get("student");
  return asTeacher(async (teacher) => {
    if (!group || !course) return { units: await teachingUnits(getProvider(), teacher) };
    if (student) return { history: await gradeHistory(getProvider(), teacher, group, course, student) };
    return { rows: await gradebook(getProvider(), teacher, group, course) };
  });
}

const mark = z.number().min(0).max(100).nullable();
const Body = z.object({
  group: z.string().min(1).max(40),
  course: z.string().min(1).max(120),
  studentId: z.string().min(1).max(80),
  rk1: mark,
  rk2: mark,
  exam: mark,
});

/** PUT — выставить РК1, РК2 и экзамен одному студенту. */
export async function PUT(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  return asTeacher(async (teacher) => {
    if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
    await setGrade(getProvider(), teacher, parsed.data);
  });
}
