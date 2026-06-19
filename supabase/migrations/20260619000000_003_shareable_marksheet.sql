BEGIN;

ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS share_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS share_token text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_share_token_unique
  ON courses(share_token)
  WHERE share_token IS NOT NULL;

CREATE OR REPLACE FUNCTION public.get_shared_marksheet(p_share_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c courses%ROWTYPE;
BEGIN
  SELECT *
  INTO c
  FROM courses
  WHERE courses.share_enabled = true
    AND courses.share_token = p_share_token
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or disabled share link';
  END IF;

  RETURN jsonb_build_object(
    'course',
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'description', c.description,
        'settings', COALESCE(c.settings, '{}'::jsonb)
      ),
    'students',
      COALESCE(
        (
          SELECT jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) ORDER BY s.created_at)
          FROM students s
          WHERE s.course_id = c.id
        ),
        '[]'::jsonb
      ),
    'columns',
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', gc.id,
              'course_id', gc.course_id,
              'name', gc.name,
              'category', gc.category,
              'max_marks', gc.max_marks,
              'order_index', gc.order_index
            )
            ORDER BY gc.order_index
          )
          FROM grade_columns gc
          WHERE gc.course_id = c.id
        ),
        '[]'::jsonb
      ),
    'grades',
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'student_id', g.student_id,
              'column_id', g.column_id,
              'score', g.score
            )
          )
          FROM grades g
          JOIN students s ON s.id = g.student_id
          WHERE s.course_id = c.id
        ),
        '[]'::jsonb
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_shared_marksheet(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_marksheet(text) TO anon;
GRANT EXECUTE ON FUNCTION public.get_shared_marksheet(text) TO authenticated;

COMMIT;
