-- Миграция для уже созданных баз: посещаемость по урокам (академическим часам).
-- Пара = 2 урока: QR-отметка пишет по строке на каждый урок пары (lesson_hour = 1, 2),
-- поэтому пропуск пары = 2 пропуска, половина пары = 1.
-- Число уроков в паре задаётся переменной HOURS_PER_PAIR (по умолчанию 2).

ALTER TABLE campus.attendance
  ADD COLUMN IF NOT EXISTS lesson_hour smallint NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS attendance_lesson_idx
  ON campus.attendance (user_id, course_name, lesson_date, lesson_hour);
