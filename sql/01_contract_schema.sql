-- =====================================================================
--  AI Campus Assistant — «контракт данных» (PostgreSQL 12+)
--
--  Приложение читает ТОЛЬКО эти 9 объектов в схеме campus (имя схемы
--  задаётся переменной DB_SCHEMA). Это могут быть:
--    • настоящие таблицы (если вы выгружаете данные из Platonus/1С/ERP
--      по расписанию — ETL), или
--    • VIEW поверх уже существующих таблиц университета
--      (см. 03_views_example.sql) — самый простой путь.
--
--  Важно: имена и типы колонок должны совпадать. Лишние колонки можно
--  добавлять, обязательные — не переименовывать.
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS campus;

-- 1. Пользователи (студенты и преподаватели) --------------------------
CREATE TABLE IF NOT EXISTS campus.users (
  id            text PRIMARY KEY,            -- ID в системе вуза (ИИН/табельный/UUID)
  email         text NOT NULL UNIQUE,        -- корпоративная почта @ku.edu.kz
  password_hash text NOT NULL,               -- bcrypt ($2a/$2b/$2y) или sha256/sha1/md5 hex
  full_name     text NOT NULL,
  role          text NOT NULL CHECK (role IN ('student', 'teacher')),
  group_code    text,                        -- для студентов, напр. 'ИС-22'
  faculty       text,
  program       text,                        -- образовательная программа
  study_year    int,
  is_active     boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS users_email_lower_idx ON campus.users (lower(email));

-- 2. Базовое расписание ------------------------------------------------
CREATE TABLE IF NOT EXISTS campus.schedule (
  id            bigserial PRIMARY KEY,
  group_code    text NOT NULL,
  weekday       int  NOT NULL CHECK (weekday BETWEEN 1 AND 7),   -- 1 = понедельник
  period        int  NOT NULL,                                   -- номер пары
  start_time    time NOT NULL,
  end_time      time NOT NULL,
  course_name   text NOT NULL,
  lesson_type   text,                                            -- лекция / практика / лаб.
  teacher_name  text,
  teacher_email text,                                            -- для расписания преподавателя
  room          text NOT NULL,
  building      text,
  week_type     text NOT NULL DEFAULT 'all' CHECK (week_type IN ('all', 'odd', 'even')),
  valid_from    date,                                            -- период действия (семестр)
  valid_to      date
);
CREATE INDEX IF NOT EXISTS schedule_group_idx   ON campus.schedule (group_code, weekday);
CREATE INDEX IF NOT EXISTS schedule_teacher_idx ON campus.schedule (lower(teacher_email), weekday);

-- 3. Замены и отмены пар на конкретную дату (динамическое расписание) --
CREATE TABLE IF NOT EXISTS campus.schedule_changes (
  id               bigserial PRIMARY KEY,
  change_date      date NOT NULL,
  group_code       text NOT NULL,
  period           int  NOT NULL,
  new_room         text,
  new_building     text,
  new_teacher_name text,
  new_course_name  text,
  new_start_time   time,
  new_end_time     time,
  is_cancelled     boolean NOT NULL DEFAULT false,
  note             text
);
CREATE INDEX IF NOT EXISTS schedule_changes_idx ON campus.schedule_changes (change_date, group_code, period);

-- 4. Посещаемость: ОДНА строка на каждый урок (академический час) --------
--    Пара = 2 урока, поэтому пропуск пары = 2 строки 'absent' = 2 пропуска,
--    половина пары = 1 пропуск. lesson_hour — номер урока внутри пары (1 или 2).
CREATE TABLE IF NOT EXISTS campus.attendance (
  id          bigserial PRIMARY KEY,
  user_id     text NOT NULL,
  course_name text NOT NULL,
  lesson_date date NOT NULL,
  lesson_hour smallint NOT NULL DEFAULT 1,
  status      text NOT NULL CHECK (status IN ('present', 'absent', 'excused', 'late'))
);
CREATE INDEX IF NOT EXISTS attendance_user_idx ON campus.attendance (user_id, course_name);

-- 5. Лимиты пропусков по дисциплине и группе ---------------------------
--    Если строки нет, лимит = ABSENCE_LIMIT_PERCENT (по умолчанию 20%) от проведённых.
CREATE TABLE IF NOT EXISTS campus.course_limits (
  group_code    text NOT NULL,
  course_name   text NOT NULL,
  total_lessons int,             -- всего занятий в семестре
  max_absences  int,             -- допустимо неуважительных пропусков
  PRIMARY KEY (group_code, course_name)
);

-- 6. Успеваемость (100-балльная шкала) ----------------------------------
CREATE TABLE IF NOT EXISTS campus.grades (
  user_id     text NOT NULL,
  course_name text NOT NULL,
  rk1         numeric(5,2),      -- рубежный контроль 1
  rk2         numeric(5,2),      -- рубежный контроль 2
  exam        numeric(5,2),
  total       numeric(5,2),      -- итоговая оценка
  letter      text,              -- A, A-, B+ … (если NULL — вычисляется)
  PRIMARY KEY (user_id, course_name)
);

-- 7. Задания из LMS (Platonus / Moodle) ---------------------------------
CREATE TABLE IF NOT EXISTS campus.assignments (
  id            text PRIMARY KEY,
  group_code    text NOT NULL,
  teacher_email text,
  course_name   text NOT NULL,
  title         text NOT NULL,
  description   text,
  due_at        timestamptz,
  source        text NOT NULL DEFAULT 'lms' CHECK (source IN ('platonus', 'moodle', 'lms')),
  url           text,
  materials     jsonb NOT NULL DEFAULT '[]'::jsonb   -- [{"title": "...", "url": "..."}]
);
CREATE INDEX IF NOT EXISTS assignments_group_idx ON campus.assignments (group_code, due_at);

-- 8. Аудитории и места кампуса (навигация) -----------------------------
CREATE TABLE IF NOT EXISTS campus.rooms (
  code        text PRIMARY KEY,  -- '234', 'Библиотека'
  building    text NOT NULL,
  floor       int,               -- 0 = цокольный
  description text,              -- как пройти
  map_url     text,
  aliases     text               -- синонимы через запятую: 'библиотека, кітапхана, library'
);

-- 9. Оплата обучения ----------------------------------------------------
CREATE TABLE IF NOT EXISTS campus.finance (
  user_id         text PRIMARY KEY,
  payment_type    text NOT NULL CHECK (payment_type IN ('grant', 'paid')),
  contract_amount numeric(12,2) NOT NULL DEFAULT 0,
  paid_amount     numeric(12,2) NOT NULL DEFAULT 0,
  next_due_date   date,
  currency        text NOT NULL DEFAULT 'KZT'
);
