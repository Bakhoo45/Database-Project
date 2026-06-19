# Database-Project

## SQL Reference

This file contains only `DDL`, `DML`, and `JOIN` details. `RLS` policy details are intentionally excluded.

### DML (App Queries)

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
| [src/App.tsx](src/App.tsx#L450-L454) | `SELECT` with `INNER JOIN` (Supabase relation syntax) | `grades` + `students` + `grade_columns` + `courses` | Loads grades scoped to a course using joined relations: `students!inner(...)`, `grade_columns!inner(...)`, and nested `courses!inner(...)`. |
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
| [src/App.tsx](src/App.tsx#L292) | `RPC` | `get_shared_marksheet()` | Loads a read-only shared marksheet by share token. |
| [src/App.tsx](src/App.tsx#L1076) | `UPDATE` | `courses` | Creates a `share_token` for a course (if missing). |
| [src/App.tsx](src/App.tsx#L1095) | `UPDATE` | `courses` | Enables/disables the public share link. |
| [src/App.tsx](src/App.tsx#L1121) | `UPDATE` | `courses` | Regenerates the public share link token. |

### DDL (Migrations)

| File / lines | SQL command | Table(s) | Notes |
| --- | --- | --- | --- |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L47-L76) | `CREATE TABLE` | `courses`, `students`, `grade_columns`, `grades` | Defines the core schema. |
| [supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql](supabase/migrations/20260526061841_001_teacher_gradebook_schema.sql#L276-L280) | `CREATE INDEX` | `students`, `grade_columns`, `grades`, `courses` | Adds performance indexes for foreign-key columns. |
| [supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql](supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql#L5-L6) | `ALTER TABLE` | `grade_columns` | Expands the category check to include `Mid` and `Final`. |
| [supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql](supabase/migrations/20260527000000_002_allow_mid_final_and_add_course_settings.sql#L10) | `ALTER TABLE` | `courses` | Adds the `settings` JSONB column. |
| [supabase/migrations/20260619000000_003_shareable_marksheet.sql](supabase/migrations/20260619000000_003_shareable_marksheet.sql#L1) | `ALTER TABLE`, `FUNCTION` | `courses`, `get_shared_marksheet()` | Adds share fields and a public RPC for read-only marksheet access. |

### Joins

| File / lines | Join type | Tables | Notes |
| --- | --- | --- | --- |
| [src/App.tsx](src/App.tsx#L450-L466) | `INNER JOIN` | `grades` -> `students` | `students!inner(...)` joins each grade row to its student row. |
| [src/App.tsx](src/App.tsx#L450-L466) | `INNER JOIN` | `grades` -> `grade_columns` | `grade_columns!inner(...)` joins each grade row to its column row. |
| [src/App.tsx](src/App.tsx#L450-L466) | `INNER JOIN` | `students` -> `courses` | Nested join in `students!inner(course_id, courses!inner(id))`. |
| [src/App.tsx](src/App.tsx#L450-L466) | `INNER JOIN` | `grade_columns` -> `courses` | Nested join in `grade_columns!inner(course_id, courses!inner(id))`. |

