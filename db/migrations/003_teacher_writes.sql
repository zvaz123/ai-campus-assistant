-- Запись из журнала преподавателя. Функции переводят названия из «контракта» в ключи таблиц uni.*.

CREATE FUNCTION campus.set_grade(p_student text, p_course text, p_rk1 numeric, p_rk2 numeric, p_exam numeric)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_course int;
BEGIN
  SELECT id INTO v_course FROM uni.courses WHERE name = p_course;
  IF v_course IS NULL THEN
    RAISE EXCEPTION 'Неизвестная дисциплина: %', p_course;
  END IF;
  INSERT INTO uni.grades (student_id, course_id, rk1, rk2, exam)
  VALUES (p_student, v_course, p_rk1, p_rk2, p_exam)
  ON CONFLICT (student_id, course_id) DO UPDATE SET rk1 = EXCLUDED.rk1, rk2 = EXCLUDED.rk2, exam = EXCLUDED.exam;
END $$;

CREATE FUNCTION campus.set_schedule_change(p_group text, p_date date, p_period int, p_room text, p_cancelled boolean, p_note text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_group int; v_room int;
BEGIN
  SELECT id INTO v_group FROM uni.study_groups WHERE code = p_group;
  IF v_group IS NULL THEN
    RAISE EXCEPTION 'Неизвестная группа: %', p_group;
  END IF;
  IF p_room IS NOT NULL THEN
    SELECT id INTO v_room FROM uni.rooms WHERE code = p_room;
    IF v_room IS NULL THEN
      RAISE EXCEPTION 'Неизвестная аудитория: %', p_room;
    END IF;
  END IF;
  INSERT INTO uni.schedule_changes (group_id, change_date, period, new_room_id, is_cancelled, note)
  VALUES (v_group, p_date, p_period, v_room, p_cancelled, p_note)
  ON CONFLICT (group_id, change_date, period)
  DO UPDATE SET new_room_id = EXCLUDED.new_room_id, is_cancelled = EXCLUDED.is_cancelled, note = EXCLUDED.note;
END $$;

CREATE FUNCTION campus.clear_schedule_change(p_group text, p_date date, p_period int)
RETURNS void LANGUAGE sql AS $$
  DELETE FROM uni.schedule_changes sc
   USING uni.study_groups g
   WHERE g.id = sc.group_id AND g.code = p_group AND sc.change_date = p_date AND sc.period = p_period;
$$;
