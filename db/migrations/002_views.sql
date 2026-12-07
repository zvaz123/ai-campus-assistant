-- «Контракт» приложения: плоские представления поверх нормализованных таблиц uni.*.
-- Адаптер PostgreSQL читает только их, поэтому структуру хранения можно менять независимо от кода.

CREATE SCHEMA campus;

CREATE VIEW campus.users AS
SELECT u.id, u.email, u.password_hash, u.full_name, u.role,
       g.code AS group_code,
       f.name AS faculty,
       p.name AS program,
       g.study_year::int AS study_year,
       u.is_active
  FROM uni.users u
  LEFT JOIN uni.students s     ON s.user_id = u.id
  LEFT JOIN uni.study_groups g ON g.id = s.group_id
  LEFT JOIN uni.programs p     ON p.id = g.program_id
  LEFT JOIN uni.teachers t     ON t.user_id = u.id
  LEFT JOIN uni.faculties f    ON f.id = COALESCE(p.faculty_id, t.faculty_id);

CREATE VIEW campus.schedule AS
SELECT ss.id, g.code AS group_code, ss.weekday, ss.period, b.start_time, b.end_time,
       c.name AS course_name, ss.lesson_type,
       t.full_name AS teacher_name, tu.email AS teacher_email,
       r.code AS room, bl.short_name AS building,
       ss.week_type, ss.valid_from, ss.valid_to
  FROM uni.schedule_slots ss
  JOIN uni.study_groups g ON g.id = ss.group_id
  JOIN uni.courses c      ON c.id = ss.course_id
  JOIN uni.bells b        ON b.period = ss.period
  JOIN uni.teachers t     ON t.id = ss.teacher_id
  LEFT JOIN uni.users tu  ON tu.id = t.user_id
  JOIN uni.rooms r        ON r.id = ss.room_id
  JOIN uni.buildings bl   ON bl.id = r.building_id;

CREATE VIEW campus.schedule_changes AS
SELECT sc.id, sc.change_date, g.code AS group_code, sc.period,
       r.code AS new_room, bl.short_name AS new_building,
       t.full_name AS new_teacher_name, c.name AS new_course_name,
       sc.new_start_time, sc.new_end_time, sc.is_cancelled, sc.note
  FROM uni.schedule_changes sc
  JOIN uni.study_groups g    ON g.id = sc.group_id
  LEFT JOIN uni.rooms r      ON r.id = sc.new_room_id
  LEFT JOIN uni.buildings bl ON bl.id = r.building_id
  LEFT JOIN uni.teachers t   ON t.id = sc.new_teacher_id
  LEFT JOIN uni.courses c    ON c.id = sc.new_course_id;

CREATE VIEW campus.attendance AS
SELECT a.id, a.student_id AS user_id, c.name AS course_name, a.lesson_date, a.lesson_hour, a.status
  FROM uni.attendance a
  JOIN uni.courses c ON c.id = a.course_id;

-- QR-отметка пишет в журнал через представление: триггеры переводят название дисциплины в ключ.
CREATE FUNCTION campus.attendance_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_course int;
BEGIN
  SELECT id INTO v_course FROM uni.courses WHERE name = NEW.course_name;
  IF v_course IS NULL THEN
    RAISE EXCEPTION 'Неизвестная дисциплина: %', NEW.course_name;
  END IF;
  INSERT INTO uni.attendance (student_id, course_id, lesson_date, lesson_hour, status)
  VALUES (NEW.user_id, v_course, NEW.lesson_date, COALESCE(NEW.lesson_hour, 1), NEW.status)
  ON CONFLICT (student_id, course_id, lesson_date, lesson_hour) DO UPDATE SET status = EXCLUDED.status;
  RETURN NEW;
END $$;

CREATE FUNCTION campus.attendance_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM uni.attendance WHERE id = OLD.id;
  RETURN OLD;
END $$;

CREATE TRIGGER attendance_insert INSTEAD OF INSERT ON campus.attendance
  FOR EACH ROW EXECUTE FUNCTION campus.attendance_insert();
CREATE TRIGGER attendance_delete INSTEAD OF DELETE ON campus.attendance
  FOR EACH ROW EXECUTE FUNCTION campus.attendance_delete();

CREATE VIEW campus.course_limits AS
SELECT g.code AS group_code, c.name AS course_name,
       gc.total_hours::int AS total_lessons, gc.max_absences::int AS max_absences, gc.credits::int AS credits
  FROM uni.group_courses gc
  JOIN uni.study_groups g ON g.id = gc.group_id
  JOIN uni.courses c      ON c.id = gc.course_id;

CREATE VIEW campus.grades AS
SELECT x.student_id AS user_id, c.name AS course_name, x.rk1, x.rk2, x.exam,
       -- итог = 0,5 × рейтинг допуска + 0,5 × экзамен
       round(0.5 * (x.rk1 + x.rk2) / 2 + 0.5 * x.exam, 1) AS total,
       NULL::text AS letter,
       gc.credits::int AS credits
  FROM uni.grades x
  JOIN uni.courses c  ON c.id = x.course_id
  JOIN uni.students s ON s.user_id = x.student_id
  LEFT JOIN uni.group_courses gc ON gc.group_id = s.group_id AND gc.course_id = x.course_id;

CREATE VIEW campus.exams AS
SELECT g.code AS group_code, c.name AS course_name, e.exam_date, e.start_time,
       r.code AS room, bl.short_name AS building
  FROM uni.exams e
  JOIN uni.study_groups g ON g.id = e.group_id
  JOIN uni.courses c      ON c.id = e.course_id
  JOIN uni.rooms r        ON r.id = e.room_id
  JOIN uni.buildings bl   ON bl.id = r.building_id;

CREATE VIEW campus.assignments AS
SELECT a.id, g.code AS group_code, tu.email AS teacher_email, c.name AS course_name,
       a.title, a.description, a.due_at, a.source, a.url,
       COALESCE((SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title', m.title, 'url', m.url)) ORDER BY m.position)
                   FROM uni.assignment_materials m WHERE m.assignment_id = a.id), '[]'::jsonb) AS materials
  FROM uni.assignments a
  JOIN uni.study_groups g ON g.id = a.group_id
  JOIN uni.courses c      ON c.id = a.course_id
  JOIN uni.teachers t     ON t.id = a.teacher_id
  LEFT JOIN uni.users tu  ON tu.id = t.user_id;

CREATE VIEW campus.submissions AS
SELECT assignment_id, student_id AS user_id, status, submitted_at FROM uni.submissions;

-- Аудитории и службы, затем сами корпуса (для вопросов «где корпус 6»).
CREATE VIEW campus.rooms AS
SELECT r.code, b.short_name AS building, r.floor::int AS floor, r.description, r.map_url,
       (SELECT string_agg(a.alias, ',') FROM uni.room_aliases a WHERE a.room_id = r.id) AS aliases,
       1 AS kind, r.id AS sort_id
  FROM uni.rooms r
  JOIN uni.buildings b ON b.id = r.building_id
UNION ALL
SELECT b.full_name, COALESCE(b.address, 'Kozybayev University, Петропавловск'), NULL, b.description, NULL,
       (SELECT string_agg(a.alias, ',') FROM uni.building_aliases a WHERE a.building_id = b.id),
       2, b.id
  FROM uni.buildings b
 WHERE b.description IS NOT NULL;

CREATE VIEW campus.finance AS
SELECT k.student_id AS user_id, k.payment_type, k.amount AS contract_amount,
       COALESCE((SELECT sum(p.amount) FROM uni.payments p WHERE p.student_id = k.student_id), 0) AS paid_amount,
       k.next_due_date, k.currency::text AS currency
  FROM uni.contracts k;
