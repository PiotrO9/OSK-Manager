-- PostgreSQL stores Prisma DateTime values as UTC timestamps without time zone.
WITH template AS (
    SELECT l.course_id, l.student_id, l.instructor_id, l.vehicle_id
    FROM lessons l
    JOIN student_profiles s ON s.id = l.student_id
    JOIN instructor_profiles i ON i.id = l.instructor_id
    JOIN users su ON su.id = s.user_id
    JOIN users iu ON iu.id = i.user_id
    JOIN courses c ON c.id = l.course_id
    WHERE su.email = :'studentEmail' AND iu.email = :'instructorEmail'
      AND su.is_active AND iu.is_active AND su.deleted_at IS NULL AND iu.deleted_at IS NULL
      AND c.deleted_at IS NULL AND l.deleted_at IS NULL AND l.lesson_type = 'PRACTICE'
      AND l.vehicle_id IS NOT NULL
    ORDER BY l.start_time DESC LIMIT 1
), week AS (
    SELECT date_trunc('week', CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Warsaw')
           + :'weekOffset'::int * INTERVAL '7 days' AS monday
), slots AS (
    SELECT t.*, w.monday,
           ((w.monday + d * INTERVAL '1 day' + h * INTERVAL '1 hour')
             AT TIME ZONE 'Europe/Warsaw' AT TIME ZONE 'UTC') AS starts
    FROM template t CROSS JOIN week w
         CROSS JOIN generate_series(CASE WHEN :'weekOffset'::int = 1 THEN 2 ELSE 0 END, 6) d CROSS JOIN generate_series(6, 20) h
), available AS (
    SELECT * FROM slots s
    WHERE NOT EXISTS (
        SELECT 1 FROM lessons l
        WHERE l.deleted_at IS NULL AND l.status <> 'CANCELLED'
          AND (l.student_id = s.student_id OR l.instructor_id = s.instructor_id OR l.vehicle_id = s.vehicle_id)
          AND l.start_time < s.starts + INTERVAL '1 hour' AND l.end_time > s.starts
    )
    ORDER BY starts LIMIT 1
), inserted AS (
    INSERT INTO lessons (id, course_id, student_id, instructor_id, vehicle_id, lesson_type, start_time, end_time, status)
    SELECT :'lessonId'::uuid, course_id, student_id, instructor_id, vehicle_id, 'PRACTICE', starts, starts + INTERVAL '1 hour', 'SCHEDULED'
    FROM available RETURNING id, student_id, instructor_id, start_time, end_time
)
SELECT json_build_object(
    'id', id, 'studentId', student_id, 'instructorId', instructor_id,
    'from', to_char(monday, 'YYYY-MM-DD'), 'to', to_char(monday + INTERVAL '6 days', 'YYYY-MM-DD'),
    'time', to_char(start_time AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') || ' - ' ||
            to_char(end_time AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Warsaw', 'HH24:MI'),
    'day', to_char(start_time AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Warsaw', 'YYYY-MM-DD')
) FROM inserted CROSS JOIN week;
