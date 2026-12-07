/**
 * Данные самого приложения в PostgreSQL: оценки ответов и архив живых опросов (таблицы uni.*).
 * Включается, когда DATA_PROVIDER=postgres и таблицы созданы (npm run db:migrate);
 * иначе всё остаётся в KV-хранилище — например, при read-only подключении к базе вуза.
 */
import "server-only";
import type { FeedbackItem } from "@/lib/feedback-log";
import { config } from "@/lib/config";
import type { Poll } from "@/lib/poll/store";
import { pool } from "@/lib/university/postgres";

let tables: Promise<boolean> | null = null;

export function hasAppTables(): Promise<boolean> {
  if (config.dataProvider !== "postgres") return Promise.resolve(false);
  tables ??= pool()
    .query("SELECT to_regclass('uni.answer_feedback') IS NOT NULL AS ok")
    .then((r) => Boolean(r.rows[0]?.ok))
    .catch((e) => {
      tables = null; // сбой сети — проверим ещё раз при следующем запросе
      throw e;
    });
  return tables;
}

async function transaction(run: (q: (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>) => Promise<void>) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    await run(async (sql, params) => (await client.query(sql, params)).rows);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function saveFeedback(x: FeedbackItem): Promise<void> {
  await transaction(async (q) => {
    // «не нашёл» не затирает оценку пользователя, если она уже есть
    const onConflict =
      x.kind === "miss"
        ? "DO NOTHING"
        : `DO UPDATE SET kind = EXCLUDED.kind, question = EXCLUDED.question, answer = EXCLUDED.answer,
             resolved = false, created_at = EXCLUDED.created_at`;
    const saved = await q(
      `INSERT INTO uni.answer_feedback (id, kind, intent, engine, model, locale, role, question, answer, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) ${onConflict}
       RETURNING id`,
      [x.id, x.kind, x.intent, x.engine, x.model, x.locale, x.role, x.question, x.answer, new Date(x.at)],
    );
    if (!saved.length) return;
    await q("DELETE FROM uni.answer_feedback_sources WHERE feedback_id = $1", [x.id]);
    for (const [i, title] of x.sources.entries())
      await q("INSERT INTO uni.answer_feedback_sources (feedback_id, position, title) VALUES ($1, $2, $3)", [x.id, i, title]);
  });
}

/** Оценку сняли: запись «не нашёл ответ» остаётся. */
export async function deleteRating(id: string): Promise<void> {
  await pool().query("DELETE FROM uni.answer_feedback WHERE id = $1 AND kind <> 'miss'", [id]);
}

export async function setResolved(id: string, resolved: boolean): Promise<void> {
  await pool().query("UPDATE uni.answer_feedback SET resolved = $2 WHERE id = $1", [id, resolved]);
}

export async function loadFeedback(since: Date): Promise<FeedbackItem[]> {
  const res = await pool().query(
    `SELECT f.id, f.kind, f.intent, f.engine, f.model, f.locale, f.role, f.question, f.answer, f.resolved, f.created_at,
            COALESCE(array_agg(s.title ORDER BY s.position) FILTER (WHERE s.title IS NOT NULL), '{}') AS sources
       FROM uni.answer_feedback f
       LEFT JOIN uni.answer_feedback_sources s ON s.feedback_id = f.id
      WHERE f.created_at > $1
      GROUP BY f.id
      ORDER BY f.created_at DESC
      LIMIT 2000`,
    [since],
  );
  return res.rows.map(({ created_at, ...r }) => ({ ...r, at: new Date(created_at).getTime() }) as FeedbackItem);
}

export async function archivePoll(
  p: Poll,
  participants: { pid: string; name: string }[],
  answers: { pid: string; question: number; option: number; ms: number; points: number }[],
): Promise<void> {
  if (!(await hasAppTables())) return;
  await transaction(async (q) => {
    const [row] = await q(
      `INSERT INTO uni.polls (code, teacher_id, title, lang, strict, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (code, created_at) DO NOTHING RETURNING id`,
      [p.code, p.teacherId, p.title, p.lang ?? null, Boolean(p.strict), new Date(p.createdAt)],
    );
    if (!row) return; // уже сохранён
    const id = row.id;
    for (const [i, x] of p.questions.entries()) {
      await q("INSERT INTO uni.poll_questions (poll_id, position, question, correct_option, time_limit) VALUES ($1, $2, $3, $4, $5)", [id, i, x.question, x.answer ?? null, x.time]);
      for (const [j, label] of x.options.entries())
        await q("INSERT INTO uni.poll_options (poll_id, question, position, label) VALUES ($1, $2, $3, $4)", [id, i, j, label]);
    }
    for (const x of participants) await q("INSERT INTO uni.poll_participants (poll_id, pid, name) VALUES ($1, $2, $3)", [id, x.pid, x.name]);
    for (const a of answers)
      await q("INSERT INTO uni.poll_answers (poll_id, pid, question, option, answer_ms, points) VALUES ($1, $2, $3, $4, $5, $6)", [id, a.pid, a.question, a.option, a.ms, a.points]);
  });
}
