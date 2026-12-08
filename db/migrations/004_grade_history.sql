-- История изменения оценок: кто, когда, что было и что стало. Пишет триггер, поэтому в неё
-- попадают и правки из журнала, и правки прямо в базе (тогда автор не указан).

CREATE TABLE uni.grade_history (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  text NOT NULL REFERENCES uni.students ON DELETE CASCADE,
  course_id   int NOT NULL REFERENCES uni.courses,
  changed_by  text REFERENCES uni.users ON DELETE SET NULL,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  old_rk1     numeric(5,2),
  old_rk2     numeric(5,2),
  old_exam    numeric(5,2),
  new_rk1     numeric(5,2),
  new_rk2     numeric(5,2),
  new_exam    numeric(5,2)
);
CREATE INDEX ON uni.grade_history (student_id, course_id, id DESC);

CREATE FUNCTION uni.log_grade_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o_rk1 numeric; o_rk2 numeric; o_exam numeric;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    o_rk1 := OLD.rk1; o_rk2 := OLD.rk2; o_exam := OLD.exam;
  END IF;
  -- «Сохранить» без изменений в историю не попадает
  IF (o_rk1, o_rk2, o_exam) IS DISTINCT FROM (NEW.rk1, NEW.rk2, NEW.exam) THEN
    INSERT INTO uni.grade_history (student_id, course_id, changed_by, old_rk1, old_rk2, old_exam, new_rk1, new_rk2, new_exam)
    VALUES (NEW.student_id, NEW.course_id, NULLIF(current_setting('uni.actor', true), ''), o_rk1, o_rk2, o_exam, NEW.rk1, NEW.rk2, NEW.exam);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER grades_history AFTER INSERT OR UPDATE ON uni.grades
  FOR EACH ROW EXECUTE FUNCTION uni.log_grade_change();

CREATE VIEW campus.grade_history AS
SELECT h.id, h.student_id AS user_id, c.name AS course_name, u.full_name AS changed_by_name, h.changed_at,
       h.old_rk1, h.old_rk2, h.old_exam, h.new_rk1, h.new_rk2, h.new_exam
  FROM uni.grade_history h
  JOIN uni.courses c ON c.id = h.course_id
  LEFT JOIN uni.users u ON u.id = h.changed_by;

-- Тот же set_grade, но с автором. DEFAULT NULL: старый вызов из пяти аргументов продолжает работать.
DROP FUNCTION campus.set_grade(text, text, numeric, numeric, numeric);

CREATE FUNCTION campus.set_grade(p_student text, p_course text, p_rk1 numeric, p_rk2 numeric, p_exam numeric, p_actor text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_course int;
BEGIN
  SELECT id INTO v_course FROM uni.courses WHERE name = p_course;
  IF v_course IS NULL THEN
    RAISE EXCEPTION 'Неизвестная дисциплина: %', p_course;
  END IF;
  PERFORM set_config('uni.actor', coalesce(p_actor, ''), true); -- только до конца транзакции
  INSERT INTO uni.grades (student_id, course_id, rk1, rk2, exam)
  VALUES (p_student, v_course, p_rk1, p_rk2, p_exam)
  ON CONFLICT (student_id, course_id) DO UPDATE SET rk1 = EXCLUDED.rk1, rk2 = EXCLUDED.rk2, exam = EXCLUDED.exam;
END $$;
