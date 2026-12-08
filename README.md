# AI Campus Assistant — СКУ им. М. Козыбаева

Цифровой ассистент кампуса для студентов и преподавателей **НАО «Северо-Казахстанский университет имени Манаша Козыбаева»** (г. Петропавловск, ku.edu.kz).
Веб-приложение отвечает на вопросы о расписании, пропусках, заданиях LMS, оценках, оплате и правилах университета на **казахском, русском и английском** языках.

- **Два движка ответа** с переключателем в интерфейсе:
  - **Экспертная система (Rule-Based)** — детерминированные правила, ответы строго по БД и регламентам, без ИИ.
  - **NLP / LLM модель (Gemini)** — трёхэтапный конвейер: NLU (интент) → запрос к БД + поиск по регламентам (RAG) → генерация ответа + экспертная проверка цифр.
- **Вход по корпоративной почте** `@ku.edu.kz` / `@cku.edu.kz` и паролю из системы вуза.
- **Модули:** посещаемость, расписание и навигация, задания LMS (Platonus / Moodle), административный консультант (RAG), общие вопросы.
- Mobile-first интерфейс, тёмная и светлая темы, быстрые вопросы-чипсы, карточки данных, панель «Как получен ответ».

> ⚠️ В режиме `DATA_PROVIDER=demo` используются **вымышленные данные**. Документы в `knowledge/` с пометкой «ШАБЛОН» составлены по типовым правилам вузов РК — замените их официальными регламентами СКУ.

---

## Содержание

1. [Быстрый старт (5 минут)](#1-быстрый-старт-5-минут)
2. [Архитектура](#2-архитектура)
3. [Подключение базы данных университета — пошагово](#3-подключение-базы-данных-университета--пошагово)
4. [Подключение Moodle](#4-подключение-moodle)
5. [Публикация в интернете (деплой)](#5-публикация-в-интернете-деплой)
6. [База знаний (регламенты для RAG)](#6-база-знаний-регламенты-для-rag)
7. [Настройки Gemini](#7-настройки-gemini)
8. [Безопасность](#8-безопасность)
9. [Переменные окружения](#9-переменные-окружения)
10. [Структура проекта](#10-структура-проекта)
11. [Частые проблемы](#11-частые-проблемы)

---

## 1. Быстрый старт (5 минут)

Нужен **Node.js 20.9+** (рекомендуется 22 LTS).

```bash
npm install
npm run setup -- ВАШ_GEMINI_API_KEY   # создаст .env.local: ключ Gemini + случайный AUTH_SECRET
npm run dev                           # http://localhost:3000
```

Вместо `npm run setup` можно вручную: `cp .env.example .env.local` и вписать `GEMINI_API_KEY=…`, `AUTH_SECRET=…`.
Файл `.env.local` с секретами не входит в архив и git — он создаётся на каждом компьютере/сервере отдельно.

Демо-аккаунты (пароль `Demo2026!`):

| Роль          | Почта                 |
|---------------|-----------------------|
| Студент       | `student@ku.edu.kz`   |
| Преподаватель | `teacher@ku.edu.kz`   |

Продакшен-сборка локально:

```bash
npm run build
npm start                        # или: NEXT_OUTPUT=standalone npm run build && npm run start:standalone
```

Проверка состояния: `GET /api/health` — показывает источник данных, доступность БД, модель Gemini и число фрагментов базы знаний.

---

## 2. Архитектура

```
 Браузер (Next.js App Router, React, Tailwind, framer-motion)
   │  /login  → POST /api/auth/login  → проверка пароля в БД вуза → JWT-сессия в httpOnly-cookie
   │  /chat   → POST /api/chat        → { message, engine: "rules" | "llm", locale }
   ▼
 Back End (Route Handlers, Node.js)
   ├─ Экспертная система (rule-engine.ts)
   │     NLU на правилах (nlu-rules.ts) → инструменты данных (data-tools.ts) → шаблоны (render.ts)
   ├─ NLP / LLM (llm-engine.ts)
   │     01 NLU — Gemini (JSON: интент + сущности), резерв — правила
   │     02 Запрос к БД (только заранее написанные параметризованные запросы!)
   │     02 RAG — BM25-поиск по knowledge/*.md (rag.ts)
   │     03 Генерация ответа — Gemini с DATA + CONTEXT, цитаты [n]
   │     03 Экспертная проверка (verify.ts) — цифры из БД сверяются с ответом модели
   └─ Провайдер данных (src/lib/university)
         demo | postgres | rest   (+ Moodle — дополнительно для заданий)
   ▼
 РСУБД университета (PostgreSQL / реплика / REST-шлюз) + база знаний (Markdown)
```

Ключевые принципы:

- **ИИ никогда не пишет SQL.** Модель только определяет интент; данные берутся готовыми параметризованными запросами и **только для вошедшего пользователя** (`user.id` из подписанной сессии).
- **Факты — из БД, формулировки — от модели.** Числа, аудитории, даты проверяются экспертной системой; при расхождении к ответу добавляется блок «Проверено по данным».
- Если Gemini недоступен, ответ строится детерминированно — пользователь всегда получает ответ.

---

## 3. Подключение базы данных университета — пошагово

Приложение работает с данными через **контракт** — 9 объектов с фиксированными именами колонок. Вам не нужно менять код приложения: достаточно «показать» ему данные вуза в этом формате.

| № | Объект (схема `campus`) | Что содержит | Ключевые колонки |
|---|---|---|---|
| 1 | `users` | студенты и преподаватели | `id, email, password_hash, full_name, role ('student'/'teacher'), group_code, faculty, program, study_year, is_active` |
| 2 | `schedule` | недельное расписание | `group_code, weekday (1=пн), period, start_time, end_time, course_name, lesson_type, teacher_name, teacher_email, room, building, week_type ('all'/'odd'/'even'), valid_from, valid_to` |
| 3 | `schedule_changes` | замены и отмены на дату | `change_date, group_code, period, new_room, new_building, new_teacher_name, new_course_name, new_start_time, new_end_time, is_cancelled, note` |
| 4 | `attendance` | **одна строка на занятие** | `user_id, course_name, lesson_date, status ('present'/'absent'/'excused'/'late')` |
| 5 | `course_limits` | лимиты пропусков | `group_code, course_name, total_lessons, max_absences` |
| 6 | `grades` | успеваемость (100-балльная) | `user_id, course_name, rk1, rk2, exam, total, letter` |
| 7 | `assignments` | задания LMS | `id, group_code, teacher_email, course_name, title, description, due_at, source ('platonus'/'moodle'/'lms'), url, materials (jsonb)` |
| 8 | `rooms` | аудитории и службы | `code, building, floor, description, map_url, aliases` |
| 9 | `finance` | оплата обучения | `user_id, payment_type ('grant'/'paid'), contract_amount, paid_amount, next_due_date, currency` |

Своя нормализованная база (31 таблица, VIEW контракта, демо-данные) уже есть: `db/migrations`, `npm run db:migrate`, `npm run db:seed`.
Описание и ER-диаграмма — [docs/database.md](docs/database.md), серверные методы — [docs/api.md](docs/api.md).

Выберите вариант:

- **Вариант А — PostgreSQL** (прямое подключение к БД или read-only реплике). Самый простой, если ИТ-отдел даёт доступ к PostgreSQL.
- **Вариант Б — REST API-шлюз**. Если БД на MySQL / MS SQL / Oracle, если прямой доступ запрещён политикой безопасности, или если пароли проверяются через LDAP / Active Directory.

### Вариант А — PostgreSQL

**Шаг 1. Получите от ИТ-отдела СКУ:**
- адрес сервера БД (host, port), имя базы;
- описание таблиц (какая таблица хранит студентов, группы, расписание, посещаемость и т.д.);
- в каком виде хранятся пароли (bcrypt / sha256 / ...) — см. шаг 6;
- разрешение создать схему `campus` и пользователя только для чтения.

**Шаг 2. Создайте схему `campus` с объектами контракта.** Два способа:

- **2а. VIEW поверх существующих таблиц (рекомендуется — данные всегда актуальны).**
  Откройте `sql/03_views_example.sql`: там пример для гипотетических таблиц `univ.persons`, `univ.students`, `univ.study_groups`, `univ.timetable` и т.д. Замените имена таблиц и колонок на реальные и выполните:
  ```bash
  psql "postgresql://admin@db.ku.edu.kz:5432/university" -f sql/03_views_example.sql
  ```
  Пример (студенты):
  ```sql
  CREATE OR REPLACE VIEW campus.users AS
  SELECT p.person_id::text AS id, lower(p.email) AS email, p.pwd_hash AS password_hash,
         concat_ws(' ', p.last_name, p.first_name, p.middle_name) AS full_name,
         'student'::text AS role, g.group_name AS group_code, ...
    FROM univ.persons p JOIN univ.students s ON s.person_id = p.person_id ...
  ```
- **2б. Отдельные таблицы + регулярная выгрузка (ETL).** Создайте таблицы командой `npm run db:migrate` и настройте выгрузку из основной системы (cron / pg_cron / Airflow / SSIS) каждые 5–15 минут. Подходит, если основная БД — не PostgreSQL.

**Шаг 3. Создайте пользователя только для чтения** (в конце `sql/03_views_example.sql`):
```sql
CREATE ROLE campus_ai LOGIN PASSWORD 'сложный_пароль';
ALTER ROLE campus_ai SET default_transaction_read_only = on;
ALTER ROLE campus_ai SET statement_timeout = '8s';
GRANT USAGE ON SCHEMA campus TO campus_ai;
GRANT SELECT ON ALL TABLES IN SCHEMA campus TO campus_ai;
```
Для базы вуза приложению достаточно `SELECT` на схему `campus` (запись нужна только для QR-отметки в журнал).

**Шаг 4. Пропишите подключение в `.env.local`** (или в переменных окружения хостинга):
```env
DATA_PROVIDER=postgres
DATABASE_URL=postgresql://campus_ai:сложный_пароль@db.ku.edu.kz:5432/university
DATABASE_SSL=true          # true, если сервер требует SSL (обязательно при подключении через интернет)
DB_SCHEMA=campus
CAMPUS_TIMEZONE=Asia/Almaty
SEMESTER_START=2026-09-01
```
Спецсимволы в пароле (`@ : / #`) кодируйте в URL: `@` → `%40`.

**Шаг 5. Проверьте подключение:**
```bash
npm run db:check                              # соединение, read-only, все 9 объектов и колонки, число строк
npm run db:check -- student.name@ku.edu.kz    # + проверка конкретного пользователя и формата хэша
```
Скрипт подскажет, какого объекта или колонки не хватает.

**Шаг 6. Пароли.** Поддерживаются хэши:
- **bcrypt** (`$2a$`, `$2b$`, `$2y$`) — рекомендуется;
- **sha256 / sha1 / md5** в hex — для совместимости со старыми системами.

Если в системе вуза другой алгоритм (argon2, хэш с солью и т.п.) — допишите ветку в `src/lib/auth/password.ts` или используйте Вариант Б (`/auth/verify`). Сгенерировать bcrypt-хэш для теста: `npm run hash-password`.

> Если корпоративная почта работает на Microsoft 365 / Google Workspace и пароли хранятся не в БД, а в Active Directory / LDAP, — используйте Вариант Б: шлюз проверяет пароль через LDAP bind и возвращает профиль.

**Шаг 7. Запустите и войдите реальной учёткой:** `npm run build && npm start`. В шапке исчезнет значок «Демо-данные».

**Важные детали:**
- **Посещаемость** — одна строка на каждый урок, т. е. академический час (`present/absent/excused/late`). Пара = 2 урока: пропуск пары = 2 пропуска, половина пары = 1 (`HOURS_PER_PAIR`, по умолчанию 2). Процент, число пропусков и остаток до лимита приложение считает само. Лимит берётся из `course_limits.max_absences`, а если его нет — `ABSENCE_LIMIT_PERCENT` (по умолчанию 20 %) от `total_lessons`.
- **Расписание** — недельный шаблон + `schedule_changes` на конкретные даты. Числитель/знаменатель (`week_type`) отсчитывается от `SEMESTER_START`.
- **Часовой пояс** — все «сегодня/сейчас» считаются в `CAMPUS_TIMEZONE` (Петропавловск — `Asia/Almaty`, UTC+5).
- **Названия дисциплин** должны совпадать в `schedule`, `attendance`, `grades`, `assignments` — по ним ассистент связывает данные («пропуски по физике»).

#### БД на MySQL / MS SQL Server / Oracle (например, Platonus)

Есть три пути:
1. **Реплика/ETL в PostgreSQL** — выгружайте нужные данные в таблицы `uni.*` из `db/migrations` (самый надёжный вариант).
2. **Foreign Data Wrapper** — PostgreSQL читает таблицы чужой СУБД «на лету»: `mysql_fdw` (MySQL), `tds_fdw` (MS SQL Server), `oracle_fdw` (Oracle). Затем создайте VIEW из шага 2а поверх внешних таблиц.
3. **REST-шлюз** (Вариант Б) — небольшой сервис рядом с БД, который отдаёт JSON.

### Вариант Б — REST API-шлюз

Подходит для любой СУБД и для проверки пароля через LDAP/AD. ИТ-отдел реализует 9 методов (на любом языке: Python/FastAPI, C#, Java, PHP), приложение вызывает их с токеном.

```env
DATA_PROVIDER=rest
UNIVERSITY_API_URL=https://api.ku.edu.kz/campus-ai/v1
UNIVERSITY_API_TOKEN=длинный_секретный_токен
```

Все запросы идут с заголовком `Authorization: Bearer <UNIVERSITY_API_TOKEN>`; ответы — JSON.

| Метод | Ответ |
|---|---|
| `POST /auth/verify` тело `{ "email", "password" }` | `200 { "user": { "id", "email", "fullName", "role": "student"/"teacher", "groupCode", "faculty", "program", "studyYear" } }` или `401` |
| `GET /schedule?user_id=…&date=YYYY-MM-DD` | `{ "lessons": [ { "date", "period", "start": "08:30", "end": "10:20", "courseName", "lessonType", "teacher", "group", "room", "building", "changed", "cancelled", "note" } ] }` |
| `GET /attendance?user_id=…` | `{ "items": [ { "courseName", "totalLessons", "held", "absences", "excused", "attendancePercent", "maxAbsences", "remainingBeforeLimit", "status": "ok"/"warning"/"critical" } ] }` |
| `GET /grades?user_id=…` | `{ "items": [ { "courseName", "rk1", "rk2", "admission", "exam", "total", "letter" } ] }` |
| `GET /assignments?user_id=…` | `{ "items": [ { "id", "courseName", "title", "description", "dueAt": "ISO 8601", "source": "platonus"/"moodle"/"lms", "url", "materials": [ { "title", "url" } ], "status": "pending"/"submitted"/"graded" } ] }` |
| `GET /rooms?q=…` | `{ "items": [ { "code", "building", "floor", "description", "mapUrl" } ] }` |
| `GET /finance?user_id=…` | `{ "finance": { "paymentType": "grant"/"paid", "contractAmount", "paidAmount", "debt", "nextDueDate", "currency": "KZT" } }` или `{ "finance": null }` |
| `GET /courses?user_id=…` | `{ "items": ["Физика", "Математический анализ", …] }` — названия дисциплин пользователя (для распознавания «по физике») |
| `GET /teacher/at-risk?user_id=…` *(необязательно)* | `{ "items": [ { "studentName", "groupCode", "courseName", "absences", "excused", "maxAbsences", "remainingBeforeLimit", "attendancePercent", "status": "warning"/"critical" } ] }` — студенты групп преподавателя у лимита пропусков. Если эндпоинта нет, раздел будет пустым |
| `GET /exams?user_id=…` *(необязательно)* | `{ "items": [ { "courseName", "date": "YYYY-MM-DD", "start": "09:00", "room", "building" } ] }` — расписание сессии для плана подготовки и предупреждений |
| `GET /groups/roster?group=…` *(необязательно)* | `{ "items": [ { "id", "name" } ] }` — студенты группы для QR-отметки |
| `POST /attendance/record` *(необязательно)* | тело `{ "items": [ { "studentId", "courseName", "date": "YYYY-MM-DD", "missedHours": 0/1/2 } ] }` — итог пары из QR-отметки: сколько уроков пропущено (пара = 2 урока; повторная запись за ту же дату заменяет предыдущую) |
| `GET /health` | `200` — шлюз и БД доступны |

Требования к шлюзу: HTTPS, проверка токена, ответ < 3 с, отдавать данные **только** для переданного `user_id`, ограничение частоты `/auth/verify` (защита от перебора паролей). Проверка: `npm run db:check` (для `rest` вызывает `/health`).

---

## 4. Подключение Moodle

Если задания ведутся в Moodle, приложение может брать их напрямую (они объединяются с заданиями из БД/шлюза).

1. Moodle → *Администрирование → Сервер → Веб-службы*: включите веб-службы и протокол **REST**.
2. Создайте внешнюю службу с функциями: `core_webservice_get_site_info`, `core_user_get_users_by_field`, `core_enrol_get_users_courses`, `mod_assign_get_assignments`.
3. Создайте служебного пользователя с правами на эти функции и выпустите **токен**.
4. В `.env.local`:
   ```env
   MOODLE_URL=https://moodle.ku.edu.kz
   MOODLE_TOKEN=токен
   ```
5. `npm run db:check` покажет имя сайта Moodle, если токен работает. Пользователь в Moodle ищется по корпоративной почте.

---

## 5. Публикация в интернете (деплой)

> **Главное про сеть:** внутренняя БД университета обычно недоступна из интернета. Облачный хостинг (Vercel и т.п.) сможет к ней подключиться только если ИТ-отдел откроет доступ (белый список IP + SSL) или опубликует REST-шлюз. Самый простой и безопасный путь для реальных данных — **развернуть приложение на сервере университета** (Docker), а наружу открыть только HTTPS-сайт.

### Вариант 1. Сервер университета (Docker) — рекомендуется для реальной БД

```bash
# на сервере (Linux, Docker 24+)
git clone <ваш-репозиторий> ai-campus-assistant && cd ai-campus-assistant
cp .env.example .env            # заполните: AUTH_SECRET, DATA_PROVIDER, DATABASE_URL, GEMINI_API_KEY ...
docker compose up -d --build    # приложение на порту 3000
docker compose logs -f app
```
- Для демонстрации с локальной PostgreSQL и тестовыми данными: `docker compose --profile with-db up -d --build` (в `.env`: `DATA_PROVIDER=postgres`, `DATABASE_URL=postgresql://campus_ai:campus_ai_password@db:5432/university`).
- Папка `knowledge/` подключена томом — регламенты можно обновлять без пересборки (после правки: `docker compose restart app`).

HTTPS через nginx (сертификат — Let's Encrypt `certbot --nginx -d assistant.ku.edu.kz`):
```nginx
server {
  server_name assistant.ku.edu.kz;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
  listen 443 ssl;   # строки ssl_certificate добавит certbot
}
```
Серверу нужен исходящий доступ к `generativelanguage.googleapis.com` (Gemini).

### Вариант 2. Vercel — быстро показать всем (демо или REST-шлюз)

1. Загрузите проект в GitHub (файл `.env.local` в репозиторий **не попадает** — он в `.gitignore`).
2. vercel.com → *Add New → Project* → выберите репозиторий (Framework: Next.js, настройки по умолчанию).
3. *Settings → Environment Variables* — добавьте:
   `AUTH_SECRET` (новый, ≥ 32 символов), `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash`, `DATA_PROVIDER` (`demo` / `rest` / `postgres`) и переменные выбранного источника.
4. *Deploy* → получите адрес вида `https://ai-campus-assistant.vercel.app`; свой домен — *Settings → Domains*.

Генерация `AUTH_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Подойдёт и любой Node-хостинг (Render, Railway, VPS): `npm ci && npm run build && npm start`.

---

## 6. База знаний (регламенты для RAG)

Папка `knowledge/` — Markdown-документы, по которым отвечают административный консультант и режим ИИ. Каждый раздел `## …` — отдельный фрагмент поиска.

```markdown
---
title: Справки и документы
category: admin            # admin | payment | academic | campus | about
lang: ru                   # ru | kk | en
source: Положение о ... (приказ № ... от ...) или https://ku.edu.kz/...   # показывается в «Источниках»
keywords: справка, транскрипт, анықтама, certificate
---
## Справка с места учёбы
<!-- kw: справка с места учёбы, ГЦВП, военкомат, анықтама, certificate -->
Текст правила ...
```

- `<!-- kw: … -->` — синонимы на трёх языках для раздела (повышают точность экспертной системы).
- Добавили/изменили файл → перезапустите приложение. Сколько фрагментов загружено — видно в `/api/health`.
- **Замените файлы с пометкой «ШАБЛОН»** официальными документами СКУ (Академическая политика, правила оплаты, положение о стипендиях и т.д.).

---

## 7. Настройки Gemini

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `GEMINI_API_KEY` | — | ключ Google AI Studio (только на сервере!) |
| `GEMINI_MODEL` | `gemini-3.5-flash` | основная модель генерации |
| `GEMINI_NLU_MODEL` | `gemini-flash-lite-latest` | быстрая модель для распознавания интента |
| `GEMINI_FALLBACK_MODELS` | `gemini-flash-lite-latest,gemini-flash-latest,gemini-3.1-flash-lite` | резервные модели при перегрузке/ошибке |
| `GEMINI_THINKING_LEVEL` | `minimal` | уровень «размышлений» (`off` — отключить) |

При ответах 429/5xx или таймауте модель ставится «на паузу» на 90 с, запрос уходит на следующую. Если все модели недоступны — ответ строится экспертной системой, а пользователь видит пометку.

---

## 8. Безопасность

- **Ключ Gemini и пароли БД — только в переменных окружения сервера**, не в коде и не в git. Ключ, который передавался в чате, лучше **перевыпустить** в Google AI Studio и ограничить (лимиты, только Generative Language API).
- БД — только **read-only** пользователь, `statement_timeout`, доступ только к схеме `campus`.
- ИИ не генерирует SQL; запросы параметризованы и ограничены данными вошедшего пользователя.
- Сессия — подписанный JWT в cookie `httpOnly`, `SameSite=Lax`, `Secure` при работе по HTTPS (определяется автоматически, можно задать `COOKIE_SECURE=true|false`); срок — `SESSION_HOURS`. В продакшене без `AUTH_SECRET` вход запрещён.
- Ограничения частоты: вход — 20 попыток за 15 мин с одного IP и 6 попыток на одну почту, чат — `CHAT_RATE_LIMIT_PER_MINUTE` сообщений в минуту на пользователя.
- Разрешены только домены из `ALLOWED_EMAIL_DOMAINS`.
- Попытки «перепрограммировать» модель через сообщение (prompt injection) игнорируются системными правилами.
- Персональные данные в Gemini передаются только в объёме, нужном для ответа (данные самого пользователя). Согласуйте это с политикой обработки персональных данных СКУ (Закон РК «О персональных данных и их защите»).

---

## 9. Переменные окружения

Полный список с комментариями — `.env.example`.

| Переменная | Обязательна | Описание |
|---|---|---|
| `AUTH_SECRET` | да (прод) | секрет подписи сессий, ≥ 32 символов |
| `SESSION_HOURS` | нет | срок сессии (12) |
| `ALLOWED_EMAIL_DOMAINS` | нет | `ku.edu.kz,cku.edu.kz` |
| `DATA_PROVIDER` | да | `demo` / `postgres` / `rest` |
| `DATABASE_URL`, `DATABASE_SSL`, `DB_SCHEMA`, `DATABASE_POOL_MAX` | для `postgres` | подключение к БД |
| `UNIVERSITY_API_URL`, `UNIVERSITY_API_TOKEN` | для `rest` | REST-шлюз |
| `MOODLE_URL`, `MOODLE_TOKEN` | нет | задания из Moodle |
| `GEMINI_*` | для режима ИИ | см. раздел 7 |
| `CAMPUS_TIMEZONE` | нет | `Asia/Almaty` |
| `SEMESTER_START` | нет | начало семестра (числитель/знаменатель) |
| `ABSENCE_LIMIT_PERCENT` | нет | лимит пропусков, если нет в `course_limits` (20) |
| `HOURS_PER_PAIR` | нет | уроков (академических часов) в паре: пропуск пары = столько пропусков (2) |
| `SEMESTER_ABSENCE_LIMIT` | нет | лимит неуважительных пропусков за семестр по всем предметам вместе (40) |
| `CHAT_RATE_LIMIT_PER_MINUTE` | нет | лимит сообщений (20) |
| `COOKIE_SECURE` | нет | принудительно `true`/`false` для флага Secure cookie (по умолчанию — авто по HTTPS) |

---

## 10. Структура проекта

```
src/
  app/
    login/ chat/                 страницы
    api/auth/login|logout        вход/выход (JWT-cookie)
    api/chat                     ответ ассистента
    api/health                   состояние системы
  components/
    login/                       экран входа
    chat/                        чат: сообщения, карточки данных, переключатель движков, трассировка
  lib/
    ai/
      rule-engine.ts             экспертная система
      llm-engine.ts              NLU → БД/RAG → генерация → проверка
      nlu-rules.ts               правила распознавания интентов (kk/ru/en)
      data-tools.ts              безопасные «инструменты» доступа к данным
      rag.ts                     BM25-поиск по knowledge/
      verify.ts                  экспертная проверка фактов
      render.ts                  детерминированные шаблоны ответов
      gemini.ts                  клиент Gemini с резервными моделями
    university/
      demo.ts postgres.ts rest.ts moodle.ts   провайдеры данных
      types.ts                   контракт данных
    auth/  i18n/  config.ts
knowledge/                       регламенты (Markdown)
db/migrations/                   таблицы uni.* и VIEW campus.*
docs/                            база данных (ER-диаграмма) и API
sql/
  03_views_example.sql           VIEW поверх таблиц вуза + read-only роль
scripts/
  db-check.mjs                   проверка подключения
  db-migrate.mjs  db-seed.ts     создание и наполнение базы
  hash-password.mjs              генерация bcrypt-хэша
Dockerfile  docker-compose.yml
```

---

## 11. Частые проблемы

| Симптом | Что сделать |
|---|---|
| «Неверная почта или пароль» с реальной учёткой | `npm run db:check -- почта@ku.edu.kz` — есть ли пользователь, `is_active`, формат хэша |
| `/api/health` → `dataProviderOk: false` | неверный `DATABASE_URL`, закрыт порт/фаервол, нужен `DATABASE_SSL=true` |
| Пустое расписание | сверьте `group_code` в `users` и `schedule`, `weekday` (1 = понедельник), `valid_from/valid_to`, `SEMESTER_START` |
| Пропуски не совпадают с журналом | в `attendance` должна быть одна строка на каждое занятие; проверьте `course_limits` |
| Режим ИИ отвечает с пометкой «ИИ недоступен» | проверьте `GEMINI_API_KEY`, исходящий доступ сервера к Google, квоты ключа |
| Ответ ИИ медленный | `GEMINI_MODEL=gemini-flash-lite-latest` — быстрее; `GEMINI_THINKING_LEVEL=minimal` |
| Вход не работает после деплоя | задайте `AUTH_SECRET` (≥ 32 символов) — в продакшене без него вход запрещён; за прокси передавайте `X-Forwarded-Proto` |
