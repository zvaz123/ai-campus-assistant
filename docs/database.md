# База данных AI Campus Assistant

PostgreSQL (в продакшене — Neon). Две схемы:

| Схема | Что в ней |
|---|---|
| `uni` | нормализованные таблицы (3НФ): здесь данные хранятся |
| `campus` | представления (VIEW): отсюда приложение читает |

Приложение не зависит от устройства таблиц: если вуз даст свою базу, достаточно написать такие же VIEW
поверх его таблиц (пример — `sql/03_views_example.sql`).

## Группы таблиц

| Раздел | Таблицы |
|---|---|
| Структура вуза | `faculties`, `programs`, `study_groups` |
| Корпуса | `buildings`, `building_aliases`, `rooms`, `room_aliases` |
| Люди | `users`, `students`, `teachers` |
| Учебный процесс | `courses`, `group_courses` (учебный план), `bells`, `schedule_slots`, `schedule_changes`, `exams` |
| Успеваемость | `attendance`, `grades`, `grade_history`, `assignments`, `assignment_materials`, `submissions` |
| Оплата | `contracts`, `payments` |
| Данные приложения | `answer_feedback`, `answer_feedback_sources`, `polls`, `poll_questions`, `poll_options`, `poll_participants`, `poll_answers` |

## Нормализация

- **1НФ.** В ячейке одно значение: материалы задания, варианты ответа, псевдонимы аудиторий вынесены в отдельные таблицы.
- **2НФ.** Неключевые поля зависят от всего ключа: часы и кредиты дисциплины для группы лежат в `group_courses`, а не в `courses`.
- **3НФ.** Нет зависимостей через другие неключевые поля: факультет студента находится по цепочке
  `students → study_groups → programs → faculties` и нигде не дублируется.
- **Вычисляемое не хранится:** итоговый балл, оплаченная сумма, процент посещаемости считаются в VIEW или в приложении.

Одно осознанное отступление: `teachers.full_name` заполняется и для преподавателей с учётной записью,
потому что у части преподавателей учётной записи ещё нет.

## Целостность

- Внешние ключи на всех связях.
- `CHECK`: баллы 0…100, роли, статусы посещаемости, день недели, суммы.
- `UNIQUE` в расписании: группа, преподаватель и аудитория не могут быть заняты дважды в одно время.
- Расписание, задания и экзамены ссылаются на пару «группа + дисциплина» из учебного плана.
- Журнал преподавателя пишет через функции `campus.set_grade`, `campus.set_schedule_change`, `campus.clear_schedule_change`.
- Каждое изменение оценки триггер записывает в `uni.grade_history`: кто, когда, что было и что стало.
- Триггеры `INSTEAD OF` на `campus.attendance`: отметка по QR-коду пишется через представление.

## ER-диаграмма

Строится из миграций командой `node scripts/db-erd.mjs`.

<!-- erd -->
```mermaid
erDiagram
  answer_feedback ||--o{ answer_feedback_sources : "feedback_id"
  assignments ||--o{ assignment_materials : "assignment_id"
  assignments ||--o{ submissions : "assignment_id"
  bells ||--o{ schedule_changes : "period"
  bells ||--o{ schedule_slots : "period"
  buildings ||--o{ building_aliases : "building_id"
  buildings ||--o{ rooms : "building_id"
  contracts ||--o{ payments : "student_id"
  courses ||--o{ attendance : "course_id"
  courses ||--o{ grade_history : "course_id"
  courses ||--o{ grades : "course_id"
  courses ||--o{ group_courses : "course_id"
  courses |o--o{ schedule_changes : "new_course_id"
  faculties ||--o{ programs : "faculty_id"
  faculties |o--o{ teachers : "faculty_id"
  group_courses ||--o{ assignments : "group_id, course_id"
  group_courses ||--o{ exams : "group_id, course_id"
  group_courses ||--o{ schedule_slots : "group_id, course_id"
  poll_options ||--o{ poll_answers : "poll_id, question, option"
  poll_participants ||--o{ poll_answers : "poll_id, pid"
  poll_questions ||--o{ poll_options : "poll_id, question"
  polls ||--o{ poll_participants : "poll_id"
  polls ||--o{ poll_questions : "poll_id"
  programs ||--o{ study_groups : "program_id"
  rooms ||--o{ exams : "room_id"
  rooms ||--o{ room_aliases : "room_id"
  rooms |o--o{ schedule_changes : "new_room_id"
  rooms ||--o{ schedule_slots : "room_id"
  students ||--o{ attendance : "student_id"
  students ||--o{ contracts : "student_id"
  students ||--o{ grade_history : "student_id"
  students ||--o{ grades : "student_id"
  students ||--o{ submissions : "student_id"
  study_groups ||--o{ group_courses : "group_id"
  study_groups ||--o{ schedule_changes : "group_id"
  study_groups ||--o{ students : "group_id"
  teachers ||--o{ assignments : "teacher_id"
  teachers |o--o{ schedule_changes : "new_teacher_id"
  teachers ||--o{ schedule_slots : "teacher_id"
  users |o--o{ grade_history : "changed_by"
  users ||--o{ polls : "teacher_id"
  users ||--o{ students : "user_id"
  users |o--o{ teachers : "user_id"
  faculties {
    integer id PK
    text name
  }
  programs {
    integer id PK
    integer faculty_id FK
    text name
  }
  study_groups {
    integer id PK
    integer program_id FK
    text code
    smallint study_year
  }
  buildings {
    integer id PK
    text short_name
    text full_name
    text address
    text description
  }
  building_aliases {
    integer building_id PK, FK
    text alias PK
  }
  rooms {
    integer id PK
    integer building_id FK
    text code
    smallint floor
    text description
    text map_url
  }
  room_aliases {
    integer room_id PK, FK
    text alias PK
  }
  users {
    text id PK
    text email
    text password_hash
    text full_name
    text role
    boolean is_active
    timestamp_with_time_zone created_at
  }
  students {
    text user_id PK, FK
    integer group_id FK
  }
  teachers {
    integer id PK
    text user_id FK
    text full_name
    integer faculty_id FK
  }
  courses {
    integer id PK
    text name
  }
  group_courses {
    integer group_id PK, FK
    integer course_id PK, FK
    smallint total_hours
    smallint max_absences
    smallint credits
  }
  bells {
    smallint period PK
    time_without_time_zone start_time
    time_without_time_zone end_time
  }
  schedule_slots {
    integer id PK
    integer group_id FK
    integer course_id FK
    integer teacher_id FK
    integer room_id FK
    smallint weekday
    smallint period FK
    text lesson_type
    text week_type
    date valid_from
    date valid_to
  }
  schedule_changes {
    integer id PK
    integer group_id FK
    date change_date
    smallint period FK
    integer new_room_id FK
    integer new_teacher_id FK
    integer new_course_id FK
    time_without_time_zone new_start_time
    time_without_time_zone new_end_time
    boolean is_cancelled
    text note
  }
  attendance {
    bigint id PK
    text student_id FK
    integer course_id FK
    date lesson_date
    smallint lesson_hour
    text status
  }
  grades {
    text student_id PK, FK
    integer course_id PK, FK
    numeric rk1
    numeric rk2
    numeric exam
  }
  exams {
    integer group_id PK, FK
    integer course_id PK, FK
    date exam_date
    time_without_time_zone start_time
    integer room_id FK
  }
  assignments {
    text id PK
    integer group_id FK
    integer course_id FK
    integer teacher_id FK
    text title
    text description
    timestamp_with_time_zone due_at
    text source
    text url
  }
  assignment_materials {
    text assignment_id PK, FK
    smallint position PK
    text title
    text url
  }
  submissions {
    text assignment_id PK, FK
    text student_id PK, FK
    text status
    timestamp_with_time_zone submitted_at
  }
  contracts {
    text student_id PK, FK
    text payment_type
    numeric amount
    character currency
    date next_due_date
  }
  payments {
    bigint id PK
    text student_id FK
    numeric amount
    date paid_on
  }
  answer_feedback {
    text id PK
    text kind
    text intent
    text engine
    text model
    text locale
    text role
    text question
    text answer
    boolean resolved
    timestamp_with_time_zone created_at
  }
  answer_feedback_sources {
    text feedback_id PK, FK
    smallint position PK
    text title
  }
  polls {
    bigint id PK
    text code
    text teacher_id FK
    text title
    text lang
    boolean strict
    timestamp_with_time_zone created_at
    timestamp_with_time_zone finished_at
  }
  poll_questions {
    bigint poll_id PK, FK
    smallint position PK
    text question
    smallint correct_option
    smallint time_limit
  }
  poll_options {
    bigint poll_id PK, FK
    smallint question PK, FK
    smallint position PK
    text label
  }
  poll_participants {
    bigint poll_id PK, FK
    text pid PK
    text name
  }
  poll_answers {
    bigint poll_id PK, FK
    text pid PK, FK
    smallint question PK, FK
    smallint option FK
    integer answer_ms
    smallint points
  }
  grade_history {
    integer id PK
    text student_id FK
    integer course_id FK
    text changed_by FK
    timestamp_with_time_zone changed_at
    numeric old_rk1
    numeric old_rk2
    numeric old_exam
    numeric new_rk1
    numeric new_rk2
    numeric new_exam
  }
```
<!-- /erd -->

## Как развернуть

Строка подключения лежит в `.env.local` (в git не попадает):

```
DATABASE_URL=postgres://...
DATABASE_SSL=true
```

```
npm run db:migrate   # создать таблицы и представления
npm run db:seed      # заполнить вымышленными демо-данными
npm run db:check     # проверить, что приложение видит всё нужное
```

`npm run db:seed -- --reset` стирает все таблицы `uni.*` и заполняет заново. Расписание замен, сроки заданий
и экзаменов считаются от дня наполнения, поэтому перед показом базу полезно залить заново.

После этого в окружении приложения: `DATA_PROVIDER=postgres`, `DATABASE_SSL=true`, `DEMO_DATA=true`
(интерфейс помечает, что данные вымышленные).
