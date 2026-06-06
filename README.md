# Database-Project

## SQL Map

This project uses Supabase in the React app and raw SQL in the migration files. The app mostly issues CRUD queries through `supabase.from(...)`, while the migrations define the schema, RLS policies, and indexes.

### App Queries

| File / lines | SQL command | Table(s) | Notes |
| --- | --- | --- | --- |
| [src/App.tsx](src/App.tsx#L352-L353) | `SELECT` | `courses` | Loads the signed-in user's courses. |
| [src/App.tsx](src/App.tsx#L370-L371) | `SELECT` | `courses` | Checks whether the user already has courses before seeding demo data. |
| [src/App.tsx](src/App.tsx#L379-L380) | `INSERT`, `SELECT` | `courses` | Creates the demo course and returns the inserted row. |
| [src/App.tsx](src/App.tsx#L390-L391) | `INSERT`, `SELECT` | `grade_columns` | Seeds demo grade columns for the course. |
| [src/App.tsx](src/App.tsx#L414-L415) | `INSERT`, `SELECT` | `students` | Seeds demo students. |
| [src/App.tsx](src/App.tsx#L431) | `INSERT` | `grades` | Seeds demo grades for each student and column. |
| [src/App.tsx](src/App.tsx#L447-L449) | `SELECT` | `students` | Loads students for the selected course. |
| [src/App.tsx](src/App.tsx#L453-L455) | `SELECT` | `grade_columns` | Loads grade columns for the selected course. |
| [src/App.tsx](src/App.tsx#L459-L461) | `SELECT` | `grades` | Loads grades for the selected students and columns. |
| [src/App.tsx](src/App.tsx#L571-L573) | `INSERT`, `SELECT` | `courses` | Creates a new course from the UI. |
| [src/App.tsx](src/App.tsx#L611-L614) | `UPDATE`, `SELECT` | `courses` | Renames an existing course. |
| [src/App.tsx](src/App.tsx#L642) | `DELETE` | `courses` | Deletes a course and relies on cascade cleanup in the database. |
| [src/App.tsx](src/App.tsx#L683-L685) | `INSERT`, `SELECT` | `grade_columns` | Adds a new grade column. |
| [src/App.tsx](src/App.tsx#L706) | `INSERT`, `SELECT` | `grades` | Creates blank grades for a new column. |
| [src/App.tsx](src/App.tsx#L739-L742) | `INSERT`, `SELECT` | `students` | Adds a new student. |
| [src/App.tsx](src/App.tsx#L761) | `INSERT`, `SELECT` | `grades` | Creates blank grades for a new student. |
| [src/App.tsx](src/App.tsx#L811-L815) | `UPDATE`, `SELECT` | `grades` | Saves an edited grade value. |
| [src/App.tsx](src/App.tsx#L835-L839) | `INSERT`, `SELECT` | `grades` | Creates a grade if one does not already exist. |
| [src/App.tsx](src/App.tsx#L879-L883) | `UPDATE`, `SELECT` | `grade_columns` | Updates a grade column's name, category, or max marks. |
| [src/App.tsx](src/App.tsx#L915-L919) | `DELETE` | `grade_columns` | Deletes a grade column and its related grades. |
| [src/App.tsx](src/App.tsx#L945-L949) | `DELETE` | `students` | Deletes a student and its related grades. |
| [src/App.tsx](src/App.tsx#L1971) | `UPDATE` | `courses` | Saves grading settings into the course `settings` JSONB column. |
| [src/App.tsx](src/App.tsx#L2210) | `UPDATE` | `courses` | Saves grading settings from the grading page. |

### Migration SQL

| File / lines | SQL command | Table(s) | Notes |
| --- | --- | --- | --- |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L47-L76) | `CREATE TABLE` | `courses`, `students`, `grade_columns`, `grades` | Defines the core schema. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L87-L90) | `ALTER TABLE` | `courses`, `students`, `grade_columns`, `grades` | Enables row-level security. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L93-L109) | `CREATE POLICY` | `courses` | Policies for viewing, creating, updating, and deleting owned courses. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L115-L155) | `CREATE POLICY` | `students` | Policies for students through course ownership checks. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L167-L207) | `CREATE POLICY` | `grade_columns` | Policies for grade columns through course ownership checks. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L219-L263) | `CREATE POLICY` | `grades` | Policies for grades using joins across students and courses. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L276-L280) | `CREATE INDEX` | `students`, `grade_columns`, `grades`, `courses` | Adds performance indexes for foreign-key columns. |
| [supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql](supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql#L5-L6) | `ALTER TABLE` | `grade_columns` | Expands the category check to include `Mid` and `Final`. |
| [supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql](supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql#L10) | `ALTER TABLE` | `courses` | Adds the `settings` JSONB column. |

### Joins

| File / lines | Join type | Tables | Notes |
| --- | --- | --- | --- |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L219-L223) | `INNER JOIN` | `grades` + `students` + `courses` | Used in the `grades` RLS policy to verify course ownership before allowing `SELECT`. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L231-L235) | `INNER JOIN` | `grades` + `students` + `courses` | Used in the `grades` RLS policy to verify course ownership before allowing `INSERT`. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L243-L247) | `INNER JOIN` | `grades` + `students` + `courses` | Used in the `grades` RLS policy to verify course ownership before allowing `UPDATE`. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L251-L255) | `INNER JOIN` | `grades` + `students` + `courses` | Used in the `grades` RLS policy to verify course ownership before allowing `UPDATE` with check. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L263-L267) | `INNER JOIN` | `grades` + `students` + `courses` | Used in the `grades` RLS policy to verify course ownership before allowing `DELETE`. |

