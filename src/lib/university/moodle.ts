/**
 * Интеграция с Moodle Web Services (REST). Если заданы MOODLE_URL и MOODLE_TOKEN,
 * задания и дедлайны подтягиваются напрямую из Moodle и объединяются с данными основного источника.
 * Нужные функции веб-сервиса: core_user_get_users_by_field, core_enrol_get_users_courses,
 * mod_assign_get_assignments.
 */
import "server-only";
import { config } from "@/lib/config";
import type { Assignment, CampusUser } from "./types";

const cache = new Map<string, { at: number; items: Assignment[] }>();

async function moodle<T>(wsfunction: string, params: Record<string, string | number>): Promise<T> {
  const body = new URLSearchParams({
    wstoken: config.moodleToken ?? "",
    wsfunction,
    moodlewsrestformat: "json",
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  });
  const res = await fetch(`${config.moodleUrl}/webservice/rest/server.php`, {
    method: "POST",
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const data = (await res.json()) as T & { exception?: string; message?: string };
  if (data && typeof data === "object" && "exception" in data && data.exception) {
    throw new Error(`Moodle ${wsfunction}: ${data.message}`);
  }
  return data;
}

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

export function isMoodleConfigured() {
  return Boolean(config.moodleUrl && config.moodleToken);
}

export async function getMoodleAssignments(user: CampusUser): Promise<Assignment[]> {
  if (!isMoodleConfigured()) return [];
  const hit = cache.get(user.email);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.items;

  const users = await moodle<{ id: number }[]>("core_user_get_users_by_field", {
    field: "email",
    "values[0]": user.email,
  });
  const uid = users?.[0]?.id;
  if (!uid) return [];
  const courses = await moodle<{ id: number; fullname: string }[]>("core_enrol_get_users_courses", { userid: uid });
  if (!courses?.length) return [];

  const params: Record<string, number> = {};
  courses.slice(0, 30).forEach((c, i) => (params[`courseids[${i}]`] = c.id));
  const res = await moodle<{
    courses: {
      id: number;
      fullname: string;
      assignments: { id: number; cmid: number; name: string; intro?: string; duedate?: number; introattachments?: { filename: string; fileurl?: string }[] }[];
    }[];
  }>("mod_assign_get_assignments", params);

  const now = Date.now() / 1000;
  const items: Assignment[] = [];
  for (const c of res.courses ?? []) {
    for (const a of c.assignments ?? []) {
      if (a.duedate && (a.duedate < now - 7 * 86400 || a.duedate > now + 90 * 86400)) continue;
      items.push({
        id: `moodle-${a.id}`,
        courseName: c.fullname,
        title: a.name,
        description: a.intro ? stripHtml(a.intro).slice(0, 500) : null,
        dueAt: a.duedate ? new Date(a.duedate * 1000).toISOString() : null,
        source: "moodle",
        url: `${config.moodleUrl}/mod/assign/view.php?id=${a.cmid}`,
        materials: (a.introattachments ?? []).map((f) => ({ title: f.filename, url: null })),
      });
    }
  }
  cache.set(user.email, { at: Date.now(), items });
  return items;
}
