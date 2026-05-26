-- Migration: allow 'Mid' and 'Final' categories and add course settings
BEGIN;

-- Update category check to include Mid and Final
ALTER TABLE grade_columns DROP CONSTRAINT IF EXISTS grade_columns_category_check;
ALTER TABLE grade_columns ADD CONSTRAINT grade_columns_category_check
  CHECK (category IN ('Assignment', 'Quiz', 'Project', 'Attendance', 'Class Activity', 'Mid', 'Final'));

-- Add a JSONB settings column to courses for storing UI settings like category weights
ALTER TABLE courses ADD COLUMN IF NOT EXISTS settings jsonb DEFAULT '{}'::jsonb;

COMMIT;
