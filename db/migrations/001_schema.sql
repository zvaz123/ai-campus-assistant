-- Нормализованная схема кампуса (3НФ). Каждый факт хранится в одном месте, связи — внешними ключами.
-- Приложение читает данные не напрямую, а через VIEW из 002_views.sql.

CREATE SCHEMA uni;

-- ============ Структура университета ============

CREATE TABLE uni.faculties (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE
);

CREATE TABLE uni.programs (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  faculty_id  int NOT NULL REFERENCES uni.faculties,
  name        text NOT NULL,
  UNIQUE (faculty_id, name)
);

CREATE TABLE uni.study_groups (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  program_id  int NOT NULL REFERENCES uni.programs,
  code        text NOT NULL UNIQUE,
  study_year  smallint NOT NULL CHECK (study_year BETWEEN 1 AND 6)
);

-- ============ Корпуса и аудитории ============

CREATE TABLE uni.buildings (
  id           int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  short_name   text NOT NULL UNIQUE,
  full_name    text NOT NULL,
  address      text,
  description  text
);

CREATE TABLE uni.building_aliases (
  building_id  int NOT NULL REFERENCES uni.buildings ON DELETE CASCADE,
  alias        text NOT NULL,
  PRIMARY KEY (building_id, alias)
);

CREATE TABLE uni.rooms (
  id           int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  building_id  int NOT NULL REFERENCES uni.buildings,
  code         text NOT NULL UNIQUE,
  floor        smallint,
  description  text,
  map_url      text
);

CREATE TABLE uni.room_aliases (
  room_id  int NOT NULL REFERENCES uni.rooms ON DELETE CASCADE,
  alias    text NOT NULL,
  PRIMARY KEY (room_id, alias)
);

-- ============ Люди ============

CREATE TABLE uni.users (
  id             text PRIMARY KEY,
  email          text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash  text NOT NULL,
  full_name      text NOT NULL,
  role           text NOT NULL CHECK (role IN ('student', 'teacher')),
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE uni.students (
  user_id   text PRIMARY KEY REFERENCES uni.users ON DELETE CASCADE,
  group_id  int NOT NULL REFERENCES uni.study_groups
);
CREATE INDEX ON uni.students (group_id);

-- Преподаватель может ещё не иметь учётной записи — тогда имя хранится здесь.
CREATE TABLE uni.teachers (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     text UNIQUE REFERENCES uni.users ON DELETE SET NULL,
  full_name   text NOT NULL,
  faculty_id  int REFERENCES uni.faculties
);

-- ============ Учебный процесс ============

CREATE TABLE uni.courses (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE
);

-- Учебный план: какие дисциплины изучает группа.
CREATE TABLE uni.group_courses (
  group_id      int NOT NULL REFERENCES uni.study_groups ON DELETE CASCADE,
  course_id     int NOT NULL REFERENCES uni.courses,
  total_hours   smallint NOT NULL CHECK (total_hours > 0),
  max_absences  smallint CHECK (max_absences > 0),
  credits       smallint NOT NULL CHECK (credits BETWEEN 1 AND 12),
  PRIMARY KEY (group_id, course_id)
);

-- Звонки.
CREATE TABLE uni.bells (
  period      smallint PRIMARY KEY CHECK (period BETWEEN 1 AND 10),
  start_time  time NOT NULL,
  end_time    time NOT NULL,
  CHECK (end_time > start_time)
);

CREATE TABLE uni.schedule_slots (
  id           int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_id     int NOT NULL,
  course_id    int NOT NULL,
  teacher_id   int NOT NULL REFERENCES uni.teachers,
  room_id      int NOT NULL REFERENCES uni.rooms,
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  period       smallint NOT NULL REFERENCES uni.bells,
  lesson_type  text NOT NULL,
  week_type    text NOT NULL DEFAULT 'all' CHECK (week_type IN ('all', 'odd', 'even')),
  valid_from   date,
  valid_to     date,
  FOREIGN KEY (group_id, course_id) REFERENCES uni.group_courses ON DELETE CASCADE,
  -- группа, преподаватель и аудитория не могут быть заняты дважды в одно время
  UNIQUE (group_id, weekday, period, week_type),
  UNIQUE (teacher_id, weekday, period, week_type),
  UNIQUE (room_id, weekday, period, week_type)
);

-- Замены и отмены на конкретную дату.
CREATE TABLE uni.schedule_changes (
  id              int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_id        int NOT NULL REFERENCES uni.study_groups ON DELETE CASCADE,
  change_date     date NOT NULL,
  period          smallint NOT NULL REFERENCES uni.bells,
  new_room_id     int REFERENCES uni.rooms,
  new_teacher_id  int REFERENCES uni.teachers,
  new_course_id   int REFERENCES uni.courses,
  new_start_time  time,
  new_end_time    time,
  is_cancelled    boolean NOT NULL DEFAULT false,
  note            text,
  UNIQUE (group_id, change_date, period)
);

-- Одна строка = один академический час.
CREATE TABLE uni.attendance (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id   text NOT NULL REFERENCES uni.students ON DELETE CASCADE,
  course_id    int NOT NULL REFERENCES uni.courses,
  lesson_date  date NOT NULL,
  lesson_hour  smallint NOT NULL DEFAULT 1 CHECK (lesson_hour BETWEEN 1 AND 8),
  status       text NOT NULL CHECK (status IN ('present', 'absent', 'excused', 'late')),
  UNIQUE (student_id, course_id, lesson_date, lesson_hour)
);

-- Баллы. Итог и буквенная оценка не хранятся — они вычисляются из этих полей.
CREATE TABLE uni.grades (
  student_id  text NOT NULL REFERENCES uni.students ON DELETE CASCADE,
  course_id   int NOT NULL REFERENCES uni.courses,
  rk1         numeric(5,2) CHECK (rk1 BETWEEN 0 AND 100),
  rk2         numeric(5,2) CHECK (rk2 BETWEEN 0 AND 100),
  exam        numeric(5,2) CHECK (exam BETWEEN 0 AND 100),
  PRIMARY KEY (student_id, course_id)
);

CREATE TABLE uni.exams (
  group_id    int NOT NULL,
  course_id   int NOT NULL,
  exam_date   date NOT NULL,
  start_time  time NOT NULL,
  room_id     int NOT NULL REFERENCES uni.rooms,
  PRIMARY KEY (group_id, course_id),
  FOREIGN KEY (group_id, course_id) REFERENCES uni.group_courses ON DELETE CASCADE
);

CREATE TABLE uni.assignments (
  id           text PRIMARY KEY,
  group_id     int NOT NULL,
  course_id    int NOT NULL,
  teacher_id   int NOT NULL REFERENCES uni.teachers,
  title        text NOT NULL,
  description  text,
  due_at       timestamptz,
  source       text NOT NULL DEFAULT 'lms' CHECK (source IN ('platonus', 'moodle', 'lms')),
  url          text,
  FOREIGN KEY (group_id, course_id) REFERENCES uni.group_courses ON DELETE CASCADE
);
CREATE INDEX ON uni.assignments (group_id, due_at);

CREATE TABLE uni.assignment_materials (
  assignment_id  text NOT NULL REFERENCES uni.assignments ON DELETE CASCADE,
  position       smallint NOT NULL,
  title          text NOT NULL,
  url            text,
  PRIMARY KEY (assignment_id, position)
);

CREATE TABLE uni.submissions (
  assignment_id  text NOT NULL REFERENCES uni.assignments ON DELETE CASCADE,
  student_id     text NOT NULL REFERENCES uni.students ON DELETE CASCADE,
  status         text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded')),
  submitted_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (assignment_id, student_id)
);

-- ============ Оплата ============

CREATE TABLE uni.contracts (
  student_id     text PRIMARY KEY REFERENCES uni.students ON DELETE CASCADE,
  payment_type   text NOT NULL CHECK (payment_type IN ('grant', 'paid')),
  amount         numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency       char(3) NOT NULL DEFAULT 'KZT',
  next_due_date  date
);

CREATE TABLE uni.payments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  text NOT NULL REFERENCES uni.contracts ON DELETE CASCADE,
  amount      numeric(12,2) NOT NULL CHECK (amount > 0),
  paid_on     date NOT NULL
);
CREATE INDEX ON uni.payments (student_id);

-- ============ Данные приложения ============

-- Оценки ответов ассистента (👍/👎 и «не нашёл ответ»). Без имени и id пользователя.
CREATE TABLE uni.answer_feedback (
  id          text PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('up', 'down', 'miss')),
  intent      text NOT NULL,
  engine      text NOT NULL CHECK (engine IN ('rules', 'llm')),
  model       text,
  locale      text CHECK (locale IN ('ru', 'kk', 'en')),
  role        text NOT NULL CHECK (role IN ('student', 'teacher')),
  question    text,
  answer      text,
  resolved    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON uni.answer_feedback (created_at DESC);

CREATE TABLE uni.answer_feedback_sources (
  feedback_id  text NOT NULL REFERENCES uni.answer_feedback ON DELETE CASCADE,
  position     smallint NOT NULL,
  title        text NOT NULL,
  PRIMARY KEY (feedback_id, position)
);

-- Архив завершённых живых опросов (сам опрос идёт в Redis).
CREATE TABLE uni.polls (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code         text NOT NULL,
  teacher_id   text NOT NULL REFERENCES uni.users ON DELETE CASCADE,
  title        text NOT NULL,
  lang         text CHECK (lang IN ('ru', 'kk', 'en')),
  strict       boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL,
  finished_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code, created_at)
);

CREATE TABLE uni.poll_questions (
  poll_id         bigint NOT NULL REFERENCES uni.polls ON DELETE CASCADE,
  position        smallint NOT NULL,
  question        text NOT NULL,
  correct_option  smallint,
  time_limit      smallint NOT NULL CHECK (time_limit > 0),
  PRIMARY KEY (poll_id, position)
);

CREATE TABLE uni.poll_options (
  poll_id   bigint NOT NULL,
  question  smallint NOT NULL,
  position  smallint NOT NULL,
  label     text NOT NULL,
  PRIMARY KEY (poll_id, question, position),
  FOREIGN KEY (poll_id, question) REFERENCES uni.poll_questions ON DELETE CASCADE
);

CREATE TABLE uni.poll_participants (
  poll_id  bigint NOT NULL REFERENCES uni.polls ON DELETE CASCADE,
  pid      text NOT NULL,
  name     text NOT NULL,
  PRIMARY KEY (poll_id, pid)
);

CREATE TABLE uni.poll_answers (
  poll_id    bigint NOT NULL,
  pid        text NOT NULL,
  question   smallint NOT NULL,
  option     smallint NOT NULL,
  answer_ms  int NOT NULL CHECK (answer_ms >= 0),
  points     smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (poll_id, pid, question),
  FOREIGN KEY (poll_id, pid) REFERENCES uni.poll_participants ON DELETE CASCADE,
  FOREIGN KEY (poll_id, question, option) REFERENCES uni.poll_options
);
