-- =====================================================================
--  ПРИМЕР: подключение к СУЩЕСТВУЮЩЕЙ базе университета через VIEW.
--
--  Идея: ничего не копируем и не меняем в боевой БД. Создаём схему campus
--  с представлениями (VIEW), которые переводят «родные» таблицы вуза
--  в формат контракта (см. 01_contract_schema.sql), и отдельного
--  пользователя только с правом чтения этих VIEW.
--
--  Ниже имена исходных таблиц (univ.persons, univ.timetable, …) —
--  УСЛОВНЫЕ. Попросите ИТ-отдел/администратора Platonus подставить
--  реальные имена таблиц и колонок. Используйте ЛИБО таблицы из 01,
--  ЛИБО эти VIEW — не одновременно в одной схеме.
--
--  Предполагаемые исходные таблицы:
--   univ.persons(person_id, email, pwd_hash, last_name, first_name, middle_name, is_blocked)
--   univ.students(person_id, group_id, faculty_name, speciality_name, course_no)
--   univ.teachers(person_id, chair_name)
--   univ.study_groups(group_id, group_name)
--   univ.disciplines(discipline_id, name_ru)
--   univ.bells(pair_no, time_begin, time_end)
--   univ.timetable(id, group_id, day_of_week, pair_no, discipline_id, lesson_kind,
--                  teacher_id, auditorium, building_name, week_kind, date_from, date_to)
--   univ.timetable_changes(id, change_date, group_id, pair_no, auditorium, building_name,
--                  teacher_id, discipline_id, is_cancelled, comment)
--   univ.journal(student_id, discipline_id, lesson_date, attend_mark)  -- '' | 'Н' | 'У' | 'О'
--   univ.study_plan(group_id, discipline_id, hours_total, lessons_total)
--   univ.rating(student_id, discipline_id, rk1, rk2, exam, final_score, letter)
--   univ.lms_tasks(task_id, group_id, teacher_id, discipline_id, title, body, deadline, link)
--   univ.auditoriums(code, building_name, floor_no, how_to_get, map_link, synonyms)
--   univ.contracts(student_id, is_grant, contract_sum, paid_sum, next_payment_date)
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS campus;

-- Пользователи: студенты + преподаватели -----------------------------
CREATE OR REPLACE VIEW campus.users AS
SELECT p.person_id::text                                  AS id,
       lower(p.email)                                     AS email,
       p.pwd_hash                                         AS password_hash,
       concat_ws(' ', p.last_name, p.first_name, p.middle_name) AS full_name,
       'student'::text                                    AS role,
       g.group_name                                       AS group_code,
       s.faculty_name                                     AS faculty,
       s.speciality_name                                  AS program,
       s.course_no                                        AS study_year,
       NOT COALESCE(p.is_blocked, false)                  AS is_active
  FROM univ.persons p
  JOIN univ.students s     ON s.person_id = p.person_id
  LEFT JOIN univ.study_groups g ON g.group_id = s.group_id
 WHERE p.email ILIKE '%@ku.edu.kz' OR p.email ILIKE '%@cku.edu.kz'
UNION ALL
SELECT p.person_id::text, lower(p.email), p.pwd_hash,
       concat_ws(' ', p.last_name, p.first_name, p.middle_name),
       'teacher', NULL, t.chair_name, NULL, NULL,
       NOT COALESCE(p.is_blocked, false)
  FROM univ.persons p
  JOIN univ.teachers t ON t.person_id = p.person_id
 WHERE p.email ILIKE '%@ku.edu.kz' OR p.email ILIKE '%@cku.edu.kz';

-- Расписание -------------------------------------------------------------
CREATE OR REPLACE VIEW campus.schedule AS
SELECT tt.id::bigint                          AS id,
       g.group_name                           AS group_code,
       tt.day_of_week                         AS weekday,       -- 1 = пн (при необходимости: EXTRACT(ISODOW …))
       tt.pair_no                             AS period,
       b.time_begin                           AS start_time,
       b.time_end                             AS end_time,
       d.name_ru                              AS course_name,
       tt.lesson_kind                         AS lesson_type,
       concat_ws(' ', tp.last_name, tp.first_name) AS teacher_name,
       lower(tp.email)                        AS teacher_email,
       tt.auditorium                          AS room,
       tt.building_name                       AS building,
       CASE tt.week_kind WHEN 1 THEN 'odd' WHEN 2 THEN 'even' ELSE 'all' END AS week_type,
       tt.date_from                           AS valid_from,
       tt.date_to                             AS valid_to
  FROM univ.timetable tt
  JOIN univ.study_groups g ON g.group_id = tt.group_id
  JOIN univ.bells b        ON b.pair_no = tt.pair_no
  JOIN univ.disciplines d  ON d.discipline_id = tt.discipline_id
  LEFT JOIN univ.persons tp ON tp.person_id = tt.teacher_id;

CREATE OR REPLACE VIEW campus.schedule_changes AS
SELECT c.id::bigint                   AS id,
       c.change_date,
       g.group_name                   AS group_code,
       c.pair_no                      AS period,
       c.auditorium                   AS new_room,
       c.building_name                AS new_building,
       concat_ws(' ', tp.last_name, tp.first_name) AS new_teacher_name,
       d.name_ru                      AS new_course_name,
       NULL::time                     AS new_start_time,
       NULL::time                     AS new_end_time,
       COALESCE(c.is_cancelled, false) AS is_cancelled,
       c.comment                      AS note
  FROM univ.timetable_changes c
  JOIN univ.study_groups g     ON g.group_id = c.group_id
  LEFT JOIN univ.persons tp    ON tp.person_id = c.teacher_id
  LEFT JOIN univ.disciplines d ON d.discipline_id = c.discipline_id;

-- Посещаемость: одна строка на занятие ------------------------------------
CREATE OR REPLACE VIEW campus.attendance AS
SELECT j.student_id::text AS user_id,
       d.name_ru          AS course_name,
       j.lesson_date,
       CASE upper(COALESCE(j.attend_mark, ''))
            WHEN 'Н' THEN 'absent'
            WHEN 'У' THEN 'excused'
            WHEN 'О' THEN 'late'
            ELSE 'present' END AS status
  FROM univ.journal j
  JOIN univ.disciplines d ON d.discipline_id = j.discipline_id
 WHERE j.lesson_date <= CURRENT_DATE;

CREATE OR REPLACE VIEW campus.course_limits AS
SELECT g.group_name                        AS group_code,
       d.name_ru                           AS course_name,
       sp.lessons_total                    AS total_lessons,
       floor(sp.lessons_total * 0.2)::int  AS max_absences   -- лимит 20% — уточните по Академической политике СКУ
  FROM univ.study_plan sp
  JOIN univ.study_groups g ON g.group_id = sp.group_id
  JOIN univ.disciplines d  ON d.discipline_id = sp.discipline_id;

-- Успеваемость --------------------------------------------------------------
CREATE OR REPLACE VIEW campus.grades AS
SELECT r.student_id::text AS user_id,
       d.name_ru          AS course_name,
       r.rk1, r.rk2, r.exam,
       r.final_score      AS total,
       r.letter
  FROM univ.rating r
  JOIN univ.disciplines d ON d.discipline_id = r.discipline_id;

-- Задания LMS ------------------------------------------------------------------
CREATE OR REPLACE VIEW campus.assignments AS
SELECT t.task_id::text        AS id,
       g.group_name           AS group_code,
       lower(tp.email)        AS teacher_email,
       d.name_ru              AS course_name,
       t.title,
       t.body                 AS description,
       t.deadline             AS due_at,
       'platonus'::text       AS source,
       t.link                 AS url,
       '[]'::jsonb            AS materials
  FROM univ.lms_tasks t
  JOIN univ.study_groups g ON g.group_id = t.group_id
  JOIN univ.disciplines d  ON d.discipline_id = t.discipline_id
  LEFT JOIN univ.persons tp ON tp.person_id = t.teacher_id;

-- Аудитории -------------------------------------------------------------------
CREATE OR REPLACE VIEW campus.rooms AS
SELECT a.code, a.building_name AS building, a.floor_no AS floor,
       a.how_to_get AS description, a.map_link AS map_url, a.synonyms AS aliases
  FROM univ.auditoriums a;

-- Оплата ----------------------------------------------------------------------
CREATE OR REPLACE VIEW campus.finance AS
SELECT c.student_id::text AS user_id,
       CASE WHEN c.is_grant THEN 'grant' ELSE 'paid' END AS payment_type,
       COALESCE(c.contract_sum, 0) AS contract_amount,
       COALESCE(c.paid_sum, 0)     AS paid_amount,
       c.next_payment_date         AS next_due_date,
       'KZT'::text                 AS currency
  FROM univ.contracts c;

-- =====================================================================
--  Пользователь ТОЛЬКО ДЛЯ ЧТЕНИЯ. Приложение подключается под ним.
--  VIEW выполняются с правами владельца, поэтому campus_ai не получает
--  доступа к исходным таблицам univ.* — только к 9 представлениям.
-- =====================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'campus_ai') THEN
    CREATE ROLE campus_ai LOGIN PASSWORD 'CHANGE_ME_strong_password';
  END IF;
END $$;

ALTER ROLE campus_ai SET default_transaction_read_only = on;
ALTER ROLE campus_ai SET statement_timeout = '8s';
ALTER ROLE campus_ai CONNECTION LIMIT 20;

GRANT USAGE ON SCHEMA campus TO campus_ai;
GRANT SELECT ON ALL TABLES IN SCHEMA campus TO campus_ai;   -- включает VIEW
ALTER DEFAULT PRIVILEGES IN SCHEMA campus GRANT SELECT ON TABLES TO campus_ai;
REVOKE ALL ON SCHEMA univ FROM campus_ai;

-- Строка подключения для .env:
--   DATABASE_URL=postgresql://campus_ai:CHANGE_ME_strong_password@db-host:5432/university
