CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grade_columns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('Assignment', 'Quiz', 'Project', 'Attendance', 'Class Activity')),
  max_marks numeric NOT NULL DEFAULT 100,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  column_id uuid NOT NULL REFERENCES grade_columns(id) ON DELETE CASCADE,
  score numeric DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(student_id, column_id)
);

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE grade_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE grades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own courses"
  ON courses FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own courses"
  ON courses FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own courses"
  ON courses FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own courses"
  ON courses FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view students in own courses"
  ON students FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = students.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create students in own courses"
  ON students FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = students.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update students in own courses"
  ON students FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = students.course_id
      AND courses.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = students.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete students in own courses"
  ON students FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = students.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can view grade columns in own courses"
  ON grade_columns FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = grade_columns.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create grade columns in own courses"
  ON grade_columns FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = grade_columns.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update grade columns in own courses"
  ON grade_columns FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = grade_columns.course_id
      AND courses.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = grade_columns.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete grade columns in own courses"
  ON grade_columns FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM courses
      WHERE courses.id = grade_columns.course_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can view grades in own courses"
  ON grades FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM students
      JOIN courses ON courses.id = students.course_id
      WHERE students.id = grades.student_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create grades in own courses"
  ON grades FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students
      JOIN courses ON courses.id = students.course_id
      WHERE students.id = grades.student_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update grades in own courses"
  ON grades FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM students
      JOIN courses ON courses.id = students.course_id
      WHERE students.id = grades.student_id
      AND courses.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students
      JOIN courses ON courses.id = students.course_id
      WHERE students.id = grades.student_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete grades in own courses"
  ON grades FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM students
      JOIN courses ON courses.id = students.course_id
      WHERE students.id = grades.student_id
      AND courses.user_id = auth.uid()
    )
  );

CREATE INDEX IF NOT EXISTS idx_students_course_id ON students(course_id);
CREATE INDEX IF NOT EXISTS idx_grade_columns_course_id ON grade_columns(course_id);
CREATE INDEX IF NOT EXISTS idx_grades_student_id ON grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_column_id ON grades(column_id);
CREATE INDEX IF NOT EXISTS idx_courses_user_id ON courses(user_id);