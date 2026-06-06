BEGIN;

ALTER TABLE grade_columns DROP CONSTRAINT IF EXISTS grade_columns_category_check;
ALTER TABLE grade_columns ADD CONSTRAINT grade_columns_category_check
  CHECK (category IN ('Assignment', 'Quiz', 'Project', 'Attendance', 'Class Activity', 'Mid', 'Final'));

ALTER TABLE courses ADD COLUMN IF NOT EXISTS settings jsonb DEFAULT '{}'::jsonb;

COMMIT;
