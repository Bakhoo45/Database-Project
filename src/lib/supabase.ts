import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Course = {
  id: string;
  name: string;
  description: string;
  user_id: string;
  created_at: string;
  settings?: Record<string, any> | null;
  share_enabled?: boolean | null;
  share_token?: string | null;
};

export type Student = {
  id: string;
  name: string;
  email: string | null;
  course_id: string;
  created_at: string;
};

export type GradeColumn = {
  id: string;
  course_id: string;
  name: string;
  category: 'Assignment' | 'Quiz' | 'Project' | 'Attendance' | 'Class Activity';
  max_marks: number;
  order_index: number;
  created_at: string;
};

export type Grade = {
  id: string;
  student_id: string;
  column_id: string;
  score: number;
  created_at: string;
  updated_at: string;
};

export type CourseWithStats = Course & {
  student_count: number;
  grade_columns: GradeColumn[];
};

export type GradeWithColumn = Grade & {
  column: GradeColumn;
};
