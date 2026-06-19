import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  BookOpen,
  Plus,
  Menu,
  ChevronDown,
  ChevronLeft,
  Settings,
  BarChart3,
  Users,
  Calendar,
  ClipboardList,
  FileText,
  User,
  Link2,
  LogOut,
  X,
  Loader2,
  Edit3,
  MoreVertical,
  Trash2,
  TrendingUp,
  Mail,
  Lock,
} from 'lucide-react';
import { supabase, type Course, type Student, type GradeColumn, type Grade } from './lib/supabase';

type GradeCategory = 'Assignment' | 'Quiz' | 'Project' | 'Mid' | 'Final' | 'Attendance' | 'Class Activity';

type ConfirmAction = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'default';
  onConfirm: () => Promise<void> | void;
};

type AppState = {
  view: 'dashboard' | 'gradebook' | 'analytics' | 'settings' | 'grading' | 'shared' | 'login';
  selectedCourse: Course | null;
  courses: Course[];
  students: Student[];
  gradeColumns: GradeColumn[];
  grades: Grade[];
  adjustedGrades: Record<string, number>;
  loading: boolean;
  bellCurveEnabled: boolean;
  targetMean: number;
  targetStdDev: number;
  user: { email: string; id: string } | null;
};

const CATEGORY_ICONS: Record<GradeCategory, React.ReactNode> = {
  Assignment: <FileText className="w-3.5 h-3.5" />,
  Quiz: <ClipboardList className="w-3.5 h-3.5" />,
  Project: <BookOpen className="w-3.5 h-3.5" />,
  Mid: <ClipboardList className="w-3.5 h-3.5" />,
  Final: <TrendingUp className="w-3.5 h-3.5" />,
  Attendance: <Calendar className="w-3.5 h-3.5" />,
  'Class Activity': <Users className="w-3.5 h-3.5" />,
};

const CATEGORY_COLORS: Record<GradeCategory, string> = {
  Assignment: 'bg-blue-50 text-blue-700 border-blue-200',
  Quiz: 'bg-amber-50 text-amber-700 border-amber-200',
  Project: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Mid: 'bg-violet-50 text-violet-700 border-violet-200',
  Final: 'bg-slate-50 text-slate-700 border-slate-200',
  Attendance: 'bg-rose-50 text-rose-700 border-rose-200',
  'Class Activity': 'bg-cyan-50 text-cyan-700 border-cyan-200',
};

const ALL_GRADE_CATEGORIES: GradeCategory[] = ['Assignment', 'Quiz', 'Project', 'Mid', 'Final', 'Attendance', 'Class Activity'];

type AbsoluteLetterGrade = 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'F';
type RelativeLetterGrade = Exclude<AbsoluteLetterGrade, 'A+'>;
type GradingMode = 'absolute' | 'relative';

const ABSOLUTE_GRADE_ORDER: AbsoluteLetterGrade[] = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'F'];
const RELATIVE_GRADE_ORDER: RelativeLetterGrade[] = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'F'];

const DEFAULT_ABSOLUTE_CUTOFFS: Record<AbsoluteLetterGrade, number> = {
  'A+': 97,
  A: 93,
  'A-': 90,
  'B+': 87,
  B: 83,
  'B-': 80,
  'C+': 77,
  C: 73,
  'C-': 70,
  F: 0,
};

type SharedMarksheetCourse = {
  id: string;
  name: string;
  description: string;
  settings: any;
};

type SharedMarksheetStudent = {
  id: string;
  name: string;
};

type SharedMarksheetColumn = {
  id: string;
  course_id: string;
  name: string;
  category: GradeCategory;
  max_marks: number;
  order_index: number;
};

type SharedMarksheetGrade = {
  student_id: string;
  column_id: string;
  score: number;
};

type SharedMarksheet = {
  course: SharedMarksheetCourse;
  students: SharedMarksheetStudent[];
  columns: SharedMarksheetColumn[];
  grades: SharedMarksheetGrade[];
};

export default function App() {
  const [shareToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  });

  const [state, setState] = useState<AppState>({
    view: shareToken ? 'shared' : 'login',
    selectedCourse: null,
    courses: [],
    students: [],
    gradeColumns: [],
    grades: [],
    adjustedGrades: {},
    loading: !shareToken,
    bellCurveEnabled: false,
    targetMean: 75,
    targetStdDev: 12,
    user: null,
  });

  const [showAddCourseModal, setShowAddCourseModal] = useState(false);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [courseMenuOpenId, setCourseMenuOpenId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [categoryWeights, setCategoryWeights] = useState<Record<GradeCategory, number>>({
    Assignment: 20,
    Quiz: 20,
    Project: 20,
    Mid: 10,
    Final: 10,
    Attendance: 10,
    'Class Activity': 10,
  });
  const [categoryWeightInputs, setCategoryWeightInputs] = useState<Record<GradeCategory, string>>(() =>
    ALL_GRADE_CATEGORIES.reduce((acc, c) => ({ ...acc, [c]: String(({
      Assignment: 20,
      Quiz: 20,
      Project: 20,
      Mid: 10,
      Final: 10,
      Attendance: 10,
      'Class Activity': 10,
    } as Record<GradeCategory, number>)[c] ?? 0) }), {} as Record<GradeCategory, string>)
  );

  const [gradingMode, setGradingMode] = useState<GradingMode>('absolute');
  const [absoluteCutoffs, setAbsoluteCutoffs] = useState<Record<AbsoluteLetterGrade, number>>(DEFAULT_ABSOLUTE_CUTOFFS);
  const [absoluteCutoffInputs, setAbsoluteCutoffInputs] = useState<Record<AbsoluteLetterGrade, string>>(() =>
    ABSOLUTE_GRADE_ORDER.reduce((acc, grade) => ({ ...acc, [grade]: String(DEFAULT_ABSOLUTE_CUTOFFS[grade]) }), {} as Record<AbsoluteLetterGrade, string>)
  );

  useEffect(() => {
    setCategoryWeightInputs(
      ALL_GRADE_CATEGORIES.reduce((acc, c) => ({ ...acc, [c]: String(categoryWeights[c] ?? 0) }), {} as Record<GradeCategory, string>)
    );
  }, [categoryWeights]);

  useEffect(() => {
    setAbsoluteCutoffInputs(
      ABSOLUTE_GRADE_ORDER.reduce((acc, grade) => ({ ...acc, [grade]: String(absoluteCutoffs[grade] ?? 0) }), {} as Record<AbsoluteLetterGrade, string>)
    );
  }, [absoluteCutoffs]);

  useEffect(() => {
    if (state.selectedCourse && (state.selectedCourse as any).settings?.categoryWeights) {
      const saved: Partial<Record<GradeCategory, number>> = (state.selectedCourse as any).settings.categoryWeights;
      setCategoryWeights(prev => ({ ...prev, ...(saved as Record<GradeCategory, number>) }));
    }

    if (state.selectedCourse) {
      const savedMode = (state.selectedCourse as any).settings?.grading?.mode as GradingMode | undefined;
      if (savedMode === 'absolute' || savedMode === 'relative') {
        setGradingMode(savedMode);
      } else {
        setGradingMode('absolute');
      }

      const savedCutoffs = (state.selectedCourse as any).settings?.grading?.absoluteCutoffs as Partial<Record<AbsoluteLetterGrade, number>> | undefined;
      if (savedCutoffs) {
        setAbsoluteCutoffs(prev => {
          const next = { ...prev };
          ABSOLUTE_GRADE_ORDER.forEach(g => {
            const v = savedCutoffs[g];
            if (typeof v === 'number' && Number.isFinite(v)) next[g] = Math.max(0, Math.min(100, Math.round(v)));
          });
          return next;
        });
      } else {
        setAbsoluteCutoffs(DEFAULT_ABSOLUTE_CUTOFFS);
      }
    }
  }, [state.selectedCourse]);
  

  const [newCourseName, setNewCourseName] = useState('');
  const [newColumn, setNewColumn] = useState({
    name: '',
    category: 'Assignment' as GradeCategory,
    maxMarks: 20,
  });
  const [newStudent, setNewStudent] = useState({ name: '', email: '' });
  
  const [actionError, setActionError] = useState('');
  const [successToast, setSuccessToast] = useState('');
  const toastTimeoutRef = useRef<number | null>(null);
  const [columnMenuOpenId, setColumnMenuOpenId] = useState<string | null>(null);
  const [showEditColumnModal, setShowEditColumnModal] = useState(false);
  const [editColumn, setEditColumn] = useState<GradeColumn | null>(null);
  const [editColumnMaxMarks, setEditColumnMaxMarks] = useState('');
  const [showEditCourseModal, setShowEditCourseModal] = useState(false);
  const [editCourse, setEditCourse] = useState<Course | null>(null);
  const [editCourseName, setEditCourseName] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [signupForm, setSignupForm] = useState({ email: '', password: '', confirmPassword: '' });
  const [isSignup, setIsSignup] = useState(false);
  const [authError, setAuthError] = useState('');
  const [newColumnMaxMarks, setNewColumnMaxMarks] = useState('20');
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);

  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharedError, setSharedError] = useState('');
  const [sharedMarksheet, setSharedMarksheet] = useState<SharedMarksheet | null>(null);

  const showToast = (message: string) => {
    setSuccessToast(message);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setSuccessToast('');
    }, 2400);
  };

  const openConfirm = (action: ConfirmAction) => {
    setConfirmAction(action);
  };

  useEffect(() => {
    if (shareToken) {
      setState(prev => ({ ...prev, view: 'shared', loading: false, selectedCourse: null }));
      return;
    }
    checkAuth();
  }, [shareToken]);

  useEffect(() => {
    if (!shareToken) return;

    const load = async () => {
      setSharedError('');
      setSharedLoading(true);
      const { data, error } = await supabase.rpc('get_shared_marksheet', { p_share_token: shareToken });
      setSharedLoading(false);

      if (error) {
        setSharedError(error.message);
        return;
      }

      setSharedMarksheet(data as any);
    };

    load();
  }, [shareToken]);

  useEffect(() => {
    if (!columnMenuOpenId) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-column-menu]')) return;
      setColumnMenuOpenId(null);
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
    };
  }, [columnMenuOpenId]);

  useEffect(() => {
    if (!courseMenuOpenId) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-course-menu]')) return;
      setCourseMenuOpenId(null);
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
    };
  }, [courseMenuOpenId]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const user = session.user as any;
      const confirmed = user.email_confirmed_at || user.confirmed_at;
      if (!confirmed) {
        await supabase.auth.signOut();
        setAuthError('Please confirm your email before signing in.');
        setState(prev => ({ ...prev, loading: false }));
        return;
      }

      setState(prev => ({
        ...prev,
        user: { email: session.user.email || '', id: session.user.id },
        view: 'dashboard',
      }));
      await loadCourses(session.user.id);
    } else {
      setState(prev => ({ ...prev, loading: false }));
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setState(prev => ({ ...prev, loading: true }));

    if (isSignup) {
      if (signupForm.password !== signupForm.confirmPassword) {
        setAuthError('Passwords do not match');
        setState(prev => ({ ...prev, loading: false }));
        return;
      }

      const { error, data } = await supabase.auth.signUp({
        email: signupForm.email,
        password: signupForm.password,
      });

      if (error) {
        setAuthError(error.message);
        setState(prev => ({ ...prev, loading: false }));
      } else if (data.user) {
        setState(prev => ({ ...prev, loading: false }));
        showToast('Confirmation email sent. Please confirm your email before signing in.');
        setSignupForm({ email: '', password: '', confirmPassword: '' });
      }
    } else {
      const { error, data } = await supabase.auth.signInWithPassword({
        email: loginForm.email,
        password: loginForm.password,
      });

      if (error) {
        setAuthError(error.message);
        setState(prev => ({ ...prev, loading: false }));
      } else if (data.session?.user) {
        const user = data.session.user as any;
        const confirmed = user.email_confirmed_at || user.confirmed_at;
        if (!confirmed) {
          await supabase.auth.signOut();
          setAuthError('Please confirm your email before signing in.');
          setState(prev => ({ ...prev, loading: false }));
          return;
        }

        setState(prev => ({
          ...prev,
          user: { email: data.session.user.email || '', id: data.session.user.id },
          view: 'dashboard',
        }));
        await loadCourses(data.session.user.id);
        setLoginForm({ email: '', password: '' });
      }
    }
  };

  const loadCourses = async (userId: string) => {
    setActionError('');
    const { data: courses, error } = await supabase
      .from('courses')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      setActionError(error.message);
    }

    setState(prev => ({ ...prev, courses: courses || [], loading: false }));
  };

  const initializeData = async () => {
    if (!state.user) return;
    setState(prev => ({ ...prev, loading: true }));

    const { data: courses } = await supabase
      .from('courses')
      .select('*')
      .eq('user_id', state.user.id);

    if (courses && courses.length > 0) {
      setState(prev => ({ ...prev, courses, loading: false }));
    } else {
      const { data: newCourse } = await supabase
        .from('courses')
        .insert({
          name: 'Database Systems 101',
          description: 'Introduction to database design and SQL',
          user_id: state.user.id,
        })
        .select()
        .single();

      if (newCourse) {
        const { data: columns } = await supabase
          .from('grade_columns')
          .insert([
            { course_id: newCourse.id, name: 'Quiz 1', category: 'Quiz', max_marks: 20, order_index: 1 },
            { course_id: newCourse.id, name: 'Assignment 1', category: 'Assignment', max_marks: 30, order_index: 2 },
            { course_id: newCourse.id, name: 'Midterm', category: 'Quiz', max_marks: 50, order_index: 3 },
            { course_id: newCourse.id, name: 'Project', category: 'Project', max_marks: 100, order_index: 4 },
            { course_id: newCourse.id, name: 'Participation', category: 'Class Activity', max_marks: 10, order_index: 5 },
          ] as Omit<GradeColumn, 'id' | 'created_at'>[])
          .select();

        if (columns) {
          const studentNames = [
            'Alice Johnson', 'Bob Martinez', 'Carol Williams', 'David Chen',
            'Emma Thompson', 'Frank Rodriguez', 'Grace Kim', 'Henry Patel',
            'Isabella Garcia', 'Jack O\'Brien'
          ];

          const studentsData = studentNames.map((name, index) => ({
            name,
            email: `${name.toLowerCase().replace(' ', '.').replace('\'', '')}@student.edu`,
            course_id: newCourse.id,
          }));

          const { data: students } = await supabase
            .from('students')
            .insert(studentsData)
            .select();

          if (students && columns) {
            const gradesData: Omit<Grade, 'id' | 'created_at' | 'updated_at'>[] = [];
            students.forEach(student => {
              columns.forEach(col => {
                const maxScore = Math.floor(col.max_marks * (0.6 + Math.random() * 0.35));
                gradesData.push({
                  student_id: student.id,
                  column_id: col.id,
                  score: maxScore,
                });
              });
            });

            await supabase.from('grades').insert(gradesData);
          }
        }

        setState(prev => ({ ...prev, courses: [newCourse], loading: false }));
      } else {
        setState(prev => ({ ...prev, loading: false }));
      }
    }
  };

  const loadGradebookData = async (courseId: string) => {
    setActionError('');
    setState(prev => ({ ...prev, loading: true }));

    const { data: students, error: studentsError } = await supabase
      .from('students')
      .select('*')
      .eq('course_id', courseId)
      .order('name');

    const { data: columns, error: columnsError } = await supabase
      .from('grade_columns')
      .select('*')
      .eq('course_id', courseId)
      .order('order_index');

    const gradeSelectWithJoins = [
      'id',
      'student_id',
      'column_id',
      'score',
      'created_at',
      'updated_at',
      'students!inner(course_id, courses!inner(id))',
      'grade_columns!inner(course_id, courses!inner(id))',
    ].join(', ');

    const { data: joinedGrades, error: gradesError } = await supabase
      .from('grades')
      .select(gradeSelectWithJoins)
      .eq('students.course_id', courseId)
      .eq('grade_columns.course_id', courseId);

    const grades: Grade[] = (joinedGrades || []).map((row: any) => ({
      id: row.id,
      student_id: row.student_id,
      column_id: row.column_id,
      score: row.score,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));

    const loadError = studentsError || columnsError || gradesError;
    if (loadError) {
      setActionError(loadError.message);
    }

    setState(prev => ({
      ...prev,
      students: students || [],
      gradeColumns: columns || [],
      grades: grades || [],
      adjustedGrades: {},
      loading: false,
    }));
  };

  const calculateCategoryAverage = useCallback((studentId: string, category: GradeCategory): number => {
    const categoryColumns = state.gradeColumns.filter(column => column.category === category);
    if (categoryColumns.length === 0) return 0;

    let totalPoints = 0;
    let totalMaxPoints = 0;

    categoryColumns.forEach(column => {
      const grade = state.grades.find(item => item.student_id === studentId && item.column_id === column.id);
      if (grade) {
        totalPoints += grade.score;
      }
      totalMaxPoints += column.max_marks;
    });

    if (totalMaxPoints === 0) return 0;
    return (totalPoints / totalMaxPoints) * 100;
  }, [state.grades, state.gradeColumns]);

  const calculateRawTotal = useCallback((studentId: string): number => {
    return Math.round(
      ALL_GRADE_CATEGORIES.reduce((total, category) => {
        const weight = categoryWeights[category] ?? 0;
        const categoryAverage = calculateCategoryAverage(studentId, category);
        return total + (categoryAverage * weight) / 100;
      }, 0)
    );
  }, [calculateCategoryAverage, categoryWeights]);

  const calculateAdjustedTotal = (studentId: string): number => {
    if (state.adjustedGrades[studentId] !== undefined) {
      return state.adjustedGrades[studentId];
    }
    return calculateRawTotal(studentId);
  };

  const applyBellCurve = async () => {
    if (state.students.length === 0) {
      setActionError('Add students before applying the bell curve.');
      return;
    }
    setState(prev => ({ ...prev, loading: true }));

    await new Promise(resolve => setTimeout(resolve, 1500));

    const rawScores = state.students.map(s => calculateRawTotal(s.id));
    const targetMean = state.targetMean;
    const targetStdDev = state.targetStdDev;

    const currentMean = rawScores.reduce((a, b) => a + b, 0) / rawScores.length;
    const variance = rawScores.reduce((sum, score) => sum + Math.pow(score - currentMean, 2), 0) / rawScores.length;
    const currentStdDev = Math.sqrt(variance);

    const newAdjusted: Record<string, number> = {};
    state.students.forEach(student => {
      const raw = calculateRawTotal(student.id);
      const normalized = currentStdDev > 0 ? (raw - currentMean) / currentStdDev : 0;
      const adjusted = Math.max(0, Math.min(100, targetMean + normalized * targetStdDev));
      newAdjusted[student.id] = Math.round(adjusted);
    });

    setState(prev => ({ ...prev, adjustedGrades: newAdjusted, loading: false }));
  };

  const getGradeDistribution = () => {
    const keys = gradingMode === 'relative' ? RELATIVE_GRADE_ORDER : ABSOLUTE_GRADE_ORDER;
    const distribution = keys.reduce((acc, key) => ({ ...acc, [key]: 0 }), {} as Record<string, number>);

    state.students.forEach(student => {
      const score = calculateAdjustedTotal(student.id);
      const letter = getLetterGrade(student.id, score) as string;
      distribution[letter] = (distribution[letter] ?? 0) + 1;
    });

    return distribution;
  };

  const handleAddCourse = async () => {
    setActionError('');
    if (!state.user) {
      setActionError('You must be signed in to create a course.');
      return;
    }
    if (!newCourseName.trim()) {
      setActionError('Course name is required.');
      return;
    }

    const { data: course, error } = await supabase
      .from('courses')
      .insert({
        name: newCourseName,
        description: '',
        user_id: state.user.id,
      })
      .select()
      .single();

    if (error) {
      setActionError(error.message);
      return;
    }

    if (course) {
      setState(prev => ({ ...prev, courses: [...prev.courses, course] }));
      setShowAddCourseModal(false);
      setNewCourseName('');
      showToast('Course created.');
    }
  };

  const openEditCourse = (course: Course) => {
    setEditCourse(course);
    setEditCourseName(course.name);
    setShowEditCourseModal(true);
    setCourseMenuOpenId(null);
  };

  const handleUpdateCourse = async () => {
    if (!editCourse) return;
    setActionError('');

    const trimmedName = editCourseName.trim();
    if (!trimmedName) {
      setActionError('Course name is required.');
      return;
    }

    const { data: updatedCourse, error } = await supabase
      .from('courses')
      .update({ name: trimmedName })
      .eq('id', editCourse.id)
      .select()
      .single();

    if (error) {
      setActionError(error.message);
      return;
    }

    if (updatedCourse) {
      setState(prev => ({
        ...prev,
        courses: prev.courses.map(course => (course.id === updatedCourse.id ? updatedCourse : course)),
        selectedCourse: prev.selectedCourse?.id === updatedCourse.id ? updatedCourse : prev.selectedCourse,
      }));
      setShowEditCourseModal(false);
      setEditCourse(null);
      showToast('Gradebook name updated.');
    }
  };

  const handleDeleteCourse = async (course: Course) => {
    setActionError('');
    openConfirm({
      title: 'Delete gradebook',
      message: `Delete gradebook "${course.name}"? This will remove the course, students, columns, and grades.`,
      confirmLabel: 'Delete gradebook',
      tone: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('courses').delete().eq('id', course.id);

        if (error) {
          setActionError(error.message);
          return;
        }

        setState(prev => {
          const nextSelectedCourse = prev.selectedCourse?.id === course.id ? null : prev.selectedCourse;
          return {
            ...prev,
            courses: prev.courses.filter(item => item.id !== course.id),
            selectedCourse: nextSelectedCourse,
            view: prev.selectedCourse?.id === course.id ? 'dashboard' : prev.view,
          };
        });
        setCourseMenuOpenId(null);
        showToast('Gradebook deleted.');
      },
    });
  };

  const handleAddColumn = async () => {
    setActionError('');
    if (!state.selectedCourse) {
      setActionError('Select a course before adding columns.');
      return;
    }
    if (!newColumn.name.trim()) {
      setActionError('Column name is required.');
      return;
    }
    const parsedMaxMarks = Number(newColumnMaxMarks);
    if (!newColumnMaxMarks.trim() || Number.isNaN(parsedMaxMarks) || parsedMaxMarks <= 0) {
      setActionError('Max marks must be greater than 0.');
      return;
    }

    const maxOrder = Math.max(0, ...state.gradeColumns.map(c => c.order_index));

    const { data: column, error } = await supabase
      .from('grade_columns')
      .insert({
        course_id: state.selectedCourse.id,
        name: newColumn.name,
        category: newColumn.category,
        max_marks: parsedMaxMarks,
        order_index: maxOrder + 1,
      })
      .select()
      .single();

    if (error) {
      setActionError(error.message);
      return;
    }

    if (column) {
      const newGrades: Omit<Grade, 'id' | 'created_at' | 'updated_at'>[] = state.students.map(student => ({
        student_id: student.id,
        column_id: column.id,
        score: 0,
      }));

      const { data: grades, error: gradesError } = await supabase.from('grades').insert(newGrades).select();

      if (gradesError) {
        setActionError(gradesError.message);
      }

      if (grades) {
        setState(prev => ({
          ...prev,
          gradeColumns: [...prev.gradeColumns, column],
          grades: [...prev.grades, ...grades],
        }));
      }

      setShowAddColumnModal(false);
      setNewColumn({ name: '', category: 'Assignment', maxMarks: 20 });
      setNewColumnMaxMarks('20');
      showToast('Column added.');
    }
  };

  const handleAddStudent = async () => {
    setActionError('');
    if (!state.selectedCourse) {
      setActionError('Select a course before adding students.');
      return;
    }
    if (!newStudent.name.trim()) {
      setActionError('Student name is required.');
      return;
    }

    const { data: student, error } = await supabase
      .from('students')
      .insert({
        name: newStudent.name.trim(),
        email: newStudent.email.trim() || null,
        course_id: state.selectedCourse.id,
      })
      .select()
      .single();

    if (error) {
      setActionError(error.message);
      return;
    }

    if (student) {
      if (state.gradeColumns.length > 0) {
        const newGrades: Omit<Grade, 'id' | 'created_at' | 'updated_at'>[] = state.gradeColumns.map(col => ({
          student_id: student.id,
          column_id: col.id,
          score: 0,
        }));

        const { data: grades, error: gradesError } = await supabase.from('grades').insert(newGrades).select();

        if (gradesError) {
          setActionError(gradesError.message);
        }

        if (grades) {
          setState(prev => ({
            ...prev,
            students: [...prev.students, student],
            grades: [...prev.grades, ...grades],
          }));
        } else {
          setState(prev => ({ ...prev, students: [...prev.students, student] }));
        }
      } else {
        setState(prev => ({ ...prev, students: [...prev.students, student] }));
      }

      setShowAddStudentModal(false);
      setNewStudent({ name: '', email: '' });
      showToast('Student added.');
    }
  };

  

  const handleEditGrade = async (studentId: string, columnId: string, newValue: number) => {
    setActionError('');
    const numericValue = Math.max(0, newValue);
    const column = state.gradeColumns.find(col => col.id === columnId);

    if (!column) {
      setActionError('Column not found for this grade.');
      setEditingCell(null);
      return;
    }

    if (numericValue > column.max_marks) {
      setActionError(`Max for ${column.name} is ${column.max_marks}.`);
      setEditingCell(null);
      return;
    }

    const existingGrade = state.grades.find(
      g => g.student_id === studentId && g.column_id === columnId
    );

    if (existingGrade) {
      const { data: updatedGrade, error } = await supabase
        .from('grades')
        .update({ score: numericValue, updated_at: new Date().toISOString() })
        .eq('id', existingGrade.id)
        .select()
        .single();

      if (error) {
        setActionError(error.message);
        setEditingCell(null);
        return;
      }

      if (updatedGrade) {
        setState(prev => ({
          ...prev,
          grades: prev.grades.map(g =>
            g.id === existingGrade.id ? updatedGrade : g
          ),
        }));
        showToast('Grade saved.');
      }
    } else {
      const { data: newGrade, error } = await supabase
        .from('grades')
        .insert({
          student_id: studentId,
          column_id: columnId,
          score: numericValue,
        })
        .select()
        .single();

      if (error) {
        setActionError(error.message);
        setEditingCell(null);
        return;
      }

      if (newGrade) {
        setState(prev => ({ ...prev, grades: [...prev.grades, newGrade] }));
        showToast('Grade saved.');
      }
    }
    setEditingCell(null);
  };

  const openEditColumn = (column: GradeColumn) => {
    setEditColumn(column);
    setEditColumnMaxMarks(String(column.max_marks));
    setShowEditColumnModal(true);
    setColumnMenuOpenId(null);
  };

  const handleUpdateColumn = async () => {
    if (!editColumn || !state.selectedCourse) return;
    setActionError('');
    const parsedMaxMarks = Number(editColumnMaxMarks);
    if (!editColumn.name.trim()) {
      setActionError('Column name is required.');
      return;
    }
    if (!editColumnMaxMarks.trim() || Number.isNaN(parsedMaxMarks) || parsedMaxMarks <= 0) {
      setActionError('Max marks must be greater than 0.');
      return;
    }

    const { data: updatedColumn, error } = await supabase
      .from('grade_columns')
      .update({
        name: editColumn.name.trim(),
        category: editColumn.category,
        max_marks: parsedMaxMarks,
      })
      .eq('id', editColumn.id)
      .select()
      .single();

    if (error) {
      setActionError(error.message);
      return;
    }

    if (updatedColumn) {
      setState(prev => ({
        ...prev,
        gradeColumns: prev.gradeColumns.map(col => col.id === updatedColumn.id ? updatedColumn : col),
      }));
      setShowEditColumnModal(false);
      setEditColumn(null);
      showToast('Column updated.');
    }
  };

  const handleDeleteColumn = async (column: GradeColumn) => {
    if (!state.selectedCourse) return;
    setActionError('');
    openConfirm({
      title: 'Delete column',
      message: `Delete column "${column.name}"? This will remove all related grades.`,
      confirmLabel: 'Delete column',
      tone: 'danger',
      onConfirm: async () => {
        const { error } = await supabase
          .from('grade_columns')
          .delete()
          .eq('id', column.id);

        if (error) {
          setActionError(error.message);
          return;
        }

        setState(prev => ({
          ...prev,
          gradeColumns: prev.gradeColumns.filter(col => col.id !== column.id),
          grades: prev.grades.filter(g => g.column_id !== column.id),
        }));
        setColumnMenuOpenId(null);
        showToast('Column deleted.');
      },
    });
  };

  const handleDeleteStudent = async (student: Student) => {
    if (!state.selectedCourse) return;
    setActionError('');
    openConfirm({
      title: 'Delete student',
      message: `Delete student "${student.name}"? This will remove all related grades.`,
      confirmLabel: 'Delete student',
      tone: 'danger',
      onConfirm: async () => {
        const { error } = await supabase
          .from('students')
          .delete()
          .eq('id', student.id);

        if (error) {
          setActionError(error.message);
          return;
        }

        setState(prev => ({
          ...prev,
          students: prev.students.filter(s => s.id !== student.id),
          grades: prev.grades.filter(g => g.student_id !== student.id),
        }));
        showToast('Student deleted.');
      },
    });
  };

  

  const navigateToGradebook = async (course: Course) => {
    setSidebarCollapsed(true);
    setState(prev => ({ ...prev, view: 'gradebook', selectedCourse: course }));
    await loadGradebookData(course.id);
  };

  const navigateToDashboard = () => {
    setState(prev => ({ ...prev, view: 'dashboard', selectedCourse: null }));
  };

  const navigateToAnalytics = () => {
    setState(prev => ({ ...prev, view: 'analytics' }));
  };

  const navigateToSettings = () => {
    setState(prev => ({ ...prev, view: 'settings' }));
  };

  const navigateToGrading = () => {
    setState(prev => ({ ...prev, view: 'grading' }));
  };

  const ensureShareToken = async (courseId: string): Promise<string> => {
    const existingToken = state.selectedCourse?.share_token ?? state.courses.find(c => c.id === courseId)?.share_token;
    if (existingToken) return existingToken;
    const token = (globalThis.crypto && 'randomUUID' in globalThis.crypto)
      ? (globalThis.crypto as any).randomUUID()
      : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

    const { error } = await supabase.from('courses').update({ share_token: token }).eq('id', courseId);
    if (error) throw error;

    setState(prev => ({
      ...prev,
      selectedCourse: prev.selectedCourse ? ({ ...prev.selectedCourse, share_token: token } as any) : prev.selectedCourse,
      courses: prev.courses.map(c => (c.id === courseId ? ({ ...c, share_token: token } as any) : c)),
    }));

    return token;
  };

  const setCourseShareEnabled = async (courseId: string, enabled: boolean) => {
    setActionError('');
    setShareBusy(true);
    try {
      const token = enabled ? await ensureShareToken(courseId) : (state.selectedCourse?.share_token ?? null);
      const { error } = await supabase
        .from('courses')
        .update({ share_enabled: enabled, share_token: token })
        .eq('id', courseId);
      if (error) throw error;

      setState(prev => ({
        ...prev,
        selectedCourse: prev.selectedCourse ? ({ ...prev.selectedCourse, share_enabled: enabled, share_token: token } as any) : prev.selectedCourse,
        courses: prev.courses.map(c => (c.id === courseId ? ({ ...c, share_enabled: enabled, share_token: token } as any) : c)),
      }));
      showToast(enabled ? 'Share link enabled' : 'Share link disabled');
    } catch (e: any) {
      setActionError(e?.message || 'Failed to update share settings.');
    } finally {
      setShareBusy(false);
    }
  };

  const regenerateShareLink = async (courseId: string) => {
    setActionError('');
    setShareBusy(true);
    try {
      const token = (globalThis.crypto && 'randomUUID' in globalThis.crypto)
        ? (globalThis.crypto as any).randomUUID()
        : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      const { error } = await supabase
        .from('courses')
        .update({ share_enabled: true, share_token: token })
        .eq('id', courseId);
      if (error) throw error;

      setState(prev => ({
        ...prev,
        selectedCourse: prev.selectedCourse ? ({ ...prev.selectedCourse, share_enabled: true, share_token: token } as any) : prev.selectedCourse,
        courses: prev.courses.map(c => (c.id === courseId ? ({ ...c, share_enabled: true, share_token: token } as any) : c)),
      }));
      showToast('New share link generated');
    } catch (e: any) {
      setActionError(e?.message || 'Failed to regenerate link.');
    } finally {
      setShareBusy(false);
    }
  };

  const getGradeForCell = (studentId: string, columnId: string): number => {
    const grade = state.grades.find(g => g.student_id === studentId && g.column_id === columnId);
    return grade?.score ?? 0;
  };

  const groupedColumns = state.gradeColumns.reduce((acc, col) => {
    const category = col.category;
    if (!acc[category]) acc[category] = [];
    acc[category].push(col);
    return acc;
  }, {} as Record<string, GradeColumn[]>);

  const categoryOrder: GradeCategory[] = ['Assignment', 'Quiz', 'Project', 'Mid', 'Final', 'Attendance', 'Class Activity'];
  const orderedColumns = categoryOrder.flatMap(category => groupedColumns[category] || []);
  const gridTemplateColumns = `minmax(13rem, 1.35fr) ${orderedColumns.map(() => 'minmax(7rem, 1fr)').join(' ')} minmax(10rem, 0.95fr) minmax(10rem, 0.95fr) minmax(8rem, 0.85fr)`;
  const firstIndexByCategory = categoryOrder.reduce((acc, cat) => {
    const idx = orderedColumns.findIndex(c => c.category === cat);
    if (idx !== -1) acc[cat] = idx;
    return acc;
  }, {} as Record<string, number>);
  const categoryWeightTotal = ALL_GRADE_CATEGORIES.reduce((sum, category) => sum + (categoryWeights[category] ?? 0), 0);

  const absoluteCutoffsValid = useMemo(() => {
    if (!ABSOLUTE_GRADE_ORDER.every(g => {
      const v = absoluteCutoffs[g];
      return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
    })) return false;

    for (let i = 1; i < ABSOLUTE_GRADE_ORDER.length; i++) {
      const prevGrade = ABSOLUTE_GRADE_ORDER[i - 1];
      const grade = ABSOLUTE_GRADE_ORDER[i];
      if ((absoluteCutoffs[grade] ?? 0) > (absoluteCutoffs[prevGrade] ?? 0)) return false;
    }

    return true;
  }, [absoluteCutoffs]);

  const relativeStats = useMemo(() => {
    const values = state.students.map(s => calculateAdjustedTotal(s.id));
    if (values.length === 0) return { mean: 0, stdDev: 0 };
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    const stdDev = Math.sqrt(variance);
    return { mean, stdDev };
  }, [state.students, state.adjustedGrades, calculateAdjustedTotal]);

  const relativeRankedStudents = useMemo(() => {
    return state.students
      .map(student => ({
        studentId: student.id,
        score: calculateAdjustedTotal(student.id),
      }))
      .sort((a, b) => b.score - a.score || a.studentId.localeCompare(b.studentId));
  }, [state.students, state.adjustedGrades, calculateAdjustedTotal]);

  const relativeLetterGrades = useMemo(() => {
    const gradeMap = new Map<string, RelativeLetterGrade>();
    const totalStudents = relativeRankedStudents.length;

    relativeRankedStudents.forEach((student, index) => {
      const gradeIndex = totalStudents > 0
        ? Math.min(RELATIVE_GRADE_ORDER.length - 1, Math.floor((index / totalStudents) * RELATIVE_GRADE_ORDER.length))
        : RELATIVE_GRADE_ORDER.length - 1;
      gradeMap.set(student.studentId, RELATIVE_GRADE_ORDER[gradeIndex]);
    });

    return gradeMap;
  }, [relativeRankedStudents]);

  const getAbsoluteLetterGrade = useCallback((score: number): AbsoluteLetterGrade => {
    const normalized = Math.max(0, Math.min(100, Math.round(score)));
    for (const grade of ABSOLUTE_GRADE_ORDER) {
      if (normalized >= (absoluteCutoffs[grade] ?? 0)) return grade;
    }
    return 'F';
  }, [absoluteCutoffs]);

  const getRelativeLetterGrade = useCallback((studentId: string): RelativeLetterGrade => {
    return relativeLetterGrades.get(studentId) ?? 'F';
  }, [relativeLetterGrades]);

  const getLetterGrade = useCallback((studentId: string, score: number): AbsoluteLetterGrade | RelativeLetterGrade => {
    return gradingMode === 'relative' ? getRelativeLetterGrade(studentId) : getAbsoluteLetterGrade(score);
  }, [gradingMode, getAbsoluteLetterGrade, getRelativeLetterGrade]);

  const sharedComputed = useMemo(() => {
    if (!sharedMarksheet) return null;

    const columns = (sharedMarksheet.columns || []).slice().sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
    const gradesByKey = new Map<string, number>();
    (sharedMarksheet.grades || []).forEach(g => {
      gradesByKey.set(`${g.student_id}-${g.column_id}`, Number(g.score) || 0);
    });

    const settings = sharedMarksheet.course?.settings ?? {};
    const weights = settings.categoryWeights ?? {
      Assignment: 20,
      Quiz: 20,
      Project: 20,
      Mid: 10,
      Final: 10,
      Attendance: 10,
      'Class Activity': 10,
    };

    const mode: GradingMode = (settings.grading?.mode === 'relative' || settings.grading?.mode === 'absolute')
      ? settings.grading.mode
      : 'absolute';

    const cutoffs: Record<AbsoluteLetterGrade, number> = {
      ...DEFAULT_ABSOLUTE_CUTOFFS,
      ...(settings.grading?.absoluteCutoffs ?? {}),
    };

    const getScore = (studentId: string, columnId: string) => gradesByKey.get(`${studentId}-${columnId}`) ?? 0;

    const calculateCategoryAverage = (studentId: string, category: GradeCategory) => {
      const categoryColumns = columns.filter(c => c.category === category);
      if (categoryColumns.length === 0) return 0;
      let totalPoints = 0;
      let totalMaxPoints = 0;
      categoryColumns.forEach(c => {
        totalPoints += getScore(studentId, c.id);
        totalMaxPoints += Number(c.max_marks) || 0;
      });
      if (totalMaxPoints === 0) return 0;
      return (totalPoints / totalMaxPoints) * 100;
    };

    const calculateTotal = (studentId: string) => {
      return Math.round(
        ALL_GRADE_CATEGORIES.reduce((total, category) => {
          const w = Number(weights?.[category]) || 0;
          const avg = calculateCategoryAverage(studentId, category);
          return total + (avg * w) / 100;
        }, 0)
      );
    };

    const totals = (sharedMarksheet.students || []).map(s => calculateTotal(s.id));
    const mean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
    const variance = totals.length ? totals.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / totals.length : 0;
    const stdDev = Math.sqrt(variance);

    const getAbsolute = (score: number): AbsoluteLetterGrade => {
      const normalized = Math.max(0, Math.min(100, Math.round(score)));
      for (const grade of ABSOLUTE_GRADE_ORDER) {
        if (normalized >= (Number(cutoffs[grade]) || 0)) return grade;
      }
      return 'F';
    };

    const getRelative = (score: number): RelativeLetterGrade => {
      const normalized = Math.max(0, Math.min(100, Math.round(score)));
      if (!Number.isFinite(stdDev) || stdDev <= 0) {
        if (normalized >= 93) return 'A';
        if (normalized >= 90) return 'A-';
        if (normalized >= 87) return 'B+';
        if (normalized >= 83) return 'B';
        if (normalized >= 80) return 'B-';
        if (normalized >= 77) return 'C+';
        if (normalized >= 73) return 'C';
        if (normalized >= 70) return 'C-';
        return 'F';
      }
      const z = (normalized - mean) / stdDev;
      if (z >= 1.5) return 'A';
      if (z >= 1.0) return 'A-';
      if (z >= 0.5) return 'B+';
      if (z >= 0.0) return 'B';
      if (z >= -0.5) return 'B-';
      if (z >= -1.0) return 'C+';
      if (z >= -1.5) return 'C';
      if (z >= -2.0) return 'C-';
      return 'F';
    };

    const getLetter = (score: number) => (mode === 'relative' ? getRelative(score) : getAbsolute(score));

    return {
      columns,
      mode,
      getScore,
      calculateTotal,
      getLetter,
    };
  }, [sharedMarksheet]);

  if (state.view === 'shared') {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="bg-white border-b border-slate-200 px-6 py-5">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm text-slate-500">Shared Marksheet</div>
                <h1 className="text-xl font-semibold text-slate-900">
                  {sharedMarksheet?.course?.name || 'Gradebook'}
                </h1>
                <p className="text-sm text-slate-600">Read-only view. Editing is disabled.</p>
              </div>
              <div className="text-xs text-slate-500">
                {sharedComputed?.mode === 'relative' ? 'Relative grading' : 'Absolute grading'}
              </div>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto p-6">
          {sharedError && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg">
              {sharedError}
            </div>
          )}

          {sharedLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-7 h-7 text-slate-600 animate-spin" />
            </div>
          ) : !sharedMarksheet || !sharedComputed ? (
            <div className="p-6 bg-white border border-slate-200 rounded-xl text-slate-600">
              Marksheet not available.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-auto">
                <div className="min-w-max">
                  <div
                    className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `minmax(13rem, 1.35fr) ${sharedComputed.columns.map(() => 'minmax(7rem, 1fr)').join(' ')} minmax(10rem, 0.95fr) minmax(8rem, 0.85fr)`,
                    }}
                  >
                    <div className="px-4 py-3 border-r border-slate-200 font-semibold text-slate-700 bg-slate-200 sticky left-0 z-20">
                      Student Name
                    </div>
                    {sharedComputed.columns.map(col => (
                      <div key={col.id} className="px-3 py-3 border-r border-slate-200 text-sm text-slate-700 text-center whitespace-nowrap">
                        <div className="font-medium text-slate-900 truncate">{col.name}</div>
                        <div className="text-xs text-slate-500">Max: {col.max_marks}</div>
                      </div>
                    ))}
                    <div className="px-3 py-3 border-r border-slate-200 font-semibold text-slate-600 bg-slate-200 text-center whitespace-nowrap text-sm">
                      Total (100)
                    </div>
                    <div className="px-3 py-3 font-semibold text-slate-600 bg-slate-200 text-center whitespace-nowrap text-sm">
                      Grade
                    </div>
                  </div>

                  {(sharedMarksheet.students || []).map(student => {
                    const total = sharedComputed.calculateTotal(student.id);
                    const letter = sharedComputed.getLetter(total);
                    return (
                      <div
                        key={student.id}
                        className="border-b border-slate-200 hover:bg-slate-50 transition-colors"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: `minmax(13rem, 1.35fr) ${sharedComputed.columns.map(() => 'minmax(7rem, 1fr)').join(' ')} minmax(10rem, 0.95fr) minmax(8rem, 0.85fr)`,
                        }}
                      >
                        <div className="px-4 py-3 border-r border-slate-200 text-sm sticky left-0 z-10 bg-white">
                          <span className="font-medium text-slate-900 truncate">{student.name}</span>
                        </div>
                        {sharedComputed.columns.map(col => (
                          <div key={col.id} className="border-r border-slate-200 flex items-center justify-center min-h-[50px] px-2 py-1 text-sm">
                            <span className="text-slate-900 font-medium text-sm">
                              {sharedComputed.getScore(student.id, col.id)}
                            </span>
                          </div>
                        ))}
                        <div className="border-r border-slate-200 flex items-center justify-center min-h-[50px] px-2 py-1 text-sm">
                          <span className="font-semibold text-slate-700 text-sm">{total}</span>
                        </div>
                        <div className="flex items-center justify-center bg-slate-50 min-h-[50px] px-2 py-1">
                          <span className="font-semibold text-slate-700 text-sm">{letter}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  if (state.loading && state.view === 'login') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-slate-600 animate-spin" />
          <p className="text-slate-600 font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  if (state.view === 'login') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-xl shadow-xl overflow-hidden">
            <div className="h-2 bg-gradient-to-r from-slate-700 to-slate-500" />
            <div className="p-8">
              <div className="flex items-center justify-center mb-8">
                <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center">
                  <BookOpen className="w-6 h-6 text-white" />
                </div>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 text-center mb-2">Teacher's Gradebook</h1>
              <p className="text-center text-slate-600 mb-6">Academic Management Portal</p>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
                    <input
                      type="email"
                      value={isSignup ? signupForm.email : loginForm.email}
                      onChange={(e) =>
                        isSignup
                          ? setSignupForm({ ...signupForm, email: e.target.value })
                          : setLoginForm({ ...loginForm, email: e.target.value })
                      }
                      placeholder="teacher@university.edu"
                      className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
                    <input
                      type="password"
                      value={isSignup ? signupForm.password : loginForm.password}
                      onChange={(e) =>
                        isSignup
                          ? setSignupForm({ ...signupForm, password: e.target.value })
                          : setLoginForm({ ...loginForm, password: e.target.value })
                      }
                      placeholder="Enter password"
                      className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>

                {isSignup && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Confirm Password</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
                      <input
                        type="password"
                        value={signupForm.confirmPassword}
                        onChange={(e) => setSignupForm({ ...signupForm, confirmPassword: e.target.value })}
                        placeholder="Confirm password"
                        className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                        required
                      />
                    </div>
                  </div>
                )}

                {authError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={state.loading}
                  className="w-full py-2.5 bg-gradient-to-r from-slate-800 to-slate-900 text-white font-semibold rounded-lg hover:from-slate-900 hover:to-slate-950 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-6"
                >
                  {state.loading ? (
                    <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                  ) : isSignup ? (
                    'Create Account'
                  ) : (
                    'Sign In'
                  )}
                </button>
              </form>

              <button
                onClick={() => {
                  setIsSignup(!isSignup);
                  setAuthError('');
                }}
                className="w-full mt-4 text-center text-sm text-slate-600 hover:text-slate-900 transition-colors"
              >
                {isSignup ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state.loading && state.view === 'dashboard') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-slate-600 animate-spin" />
          <p className="text-slate-600 font-medium">Loading gradebook...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {successToast && (
        <div className="fixed top-4 right-4 z-50">
          <div className="px-4 py-3 bg-emerald-600 text-white text-sm font-medium rounded-lg shadow-lg">
            {successToast}
          </div>
        </div>
      )}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">{confirmAction.title}</h2>
              <button
                onClick={() => setConfirmAction(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-600">{confirmAction.message}</p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  await action.onConfirm();
                }}
                className={`px-4 py-2 rounded-lg transition-colors font-medium text-white ${
                  confirmAction.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      {state.view === 'dashboard' && (
        <>
          <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between py-3 sm:h-16 sm:py-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h1 className="text-lg font-semibold text-slate-900">Teacher's Gradebook</h1>
                    <p className="text-xs text-slate-500">Academic Management Portal</p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setShowAddCourseModal(true)}
                    className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium text-sm shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="hidden sm:inline">Add New Course</span>
                  </button>

                  <div className="relative">
                    <button
                      onClick={() => setShowProfileMenu(!showProfileMenu)}
                      className="flex items-center gap-2 px-2 sm:px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center">
                        <User className="w-4 h-4 text-white" />
                      </div>
                      <ChevronDown className="w-4 h-4 text-slate-600 hidden sm:block" />
                    </button>

                    {showProfileMenu && (
                      <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-100">
                          <p className="text-sm font-medium text-slate-900">
                            {state.user?.email || 'teacher@university.edu'}
                          </p>
                        </div>
                        <button
                          onClick={async () => {
                            await supabase.auth.signOut();
                            setState(prev => ({ ...prev, user: null, view: 'login', courses: [] }));
                            setShowProfileMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          Sign out
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </header>

          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {actionError && (
              <div className="mb-6 px-4 py-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg">
                {actionError}
              </div>
            )}
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">My Courses</h2>
              <p className="text-slate-600">Manage your courses and student grades</p>
            </div>

            {state.courses.length === 0 ? (
              <div className="bg-white rounded-xl border-2 border-dashed border-slate-300 py-16 px-6 text-center">
                <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-slate-900 mb-2">No courses yet</h3>
                <p className="text-slate-600 mb-4">Create your first course to get started with managing grades</p>
                <button
                  onClick={() => setShowAddCourseModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Create Course
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {state.courses.map(course => (
                  <div
                    key={course.id}
                    className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-all hover:border-slate-300 overflow-hidden"
                  >
                    <div className="h-2 bg-gradient-to-r from-slate-700 to-slate-500" />
                    <div className="p-6">
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center">
                          <BookOpen className="w-5 h-5 text-slate-600" />
                        </div>
                        <div className="relative">
                          <button
                            onClick={() => setCourseMenuOpenId(prev => (prev === course.id ? null : course.id))}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                            aria-label="Course actions"
                            data-course-menu
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          {courseMenuOpenId === course.id && (
                            <div
                              className="absolute right-0 mt-2 w-40 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden z-20"
                              data-course-menu
                            >
                              <button
                                onClick={() => openEditCourse(course)}
                                className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Edit3 className="w-4 h-4" />
                                Edit name
                              </button>
                              <button
                                onClick={() => handleDeleteCourse(course)}
                                className="w-full px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                              >
                                <Trash2 className="w-4 h-4" />
                                Delete gradebook
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900 mb-1">{course.name}</h3>
                      <p className="text-sm text-slate-500 mb-4 line-clamp-2">
                        {course.description || 'No description provided'}
                      </p>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm text-slate-600">
                          <Users className="w-4 h-4" />
                          <span>Students enrolled</span>
                        </div>
                        <button
                          onClick={() => navigateToGradebook(course)}
                          className="px-3 py-1.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors"
                        >
                          View Gradebook
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

              </div>
            )}
          </main>
        </>
      )}

      {state.view === 'gradebook' && state.selectedCourse && (
        <div className="flex min-h-dvh bg-slate-50">
          <div className={`bg-white border-r border-slate-200 flex-shrink-0 transition-all duration-300 ${sidebarCollapsed ? 'sm:w-16' : 'sm:w-64'} hidden sm:flex flex-col`}>
            <div className="p-4 border-b border-slate-200">
              <button
                onClick={navigateToDashboard}
                className="flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors w-full"
              >
                <ChevronLeft className="w-5 h-5" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Dashboard</span>}
              </button>
            </div>

            <nav className="flex-1 p-2 space-y-1">
              <button
                onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'gradebook'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BookOpen className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Gradebook</span>}
              </button>
              <button
                onClick={navigateToSettings}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'settings'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <Settings className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Settings</span>}
              </button>
              <button
                onClick={navigateToGrading}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'grading'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <ClipboardList className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Grading</span>}
              </button>
              <button
                onClick={navigateToAnalytics}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'analytics'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BarChart3 className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Analytics</span>}
              </button>
            </nav>

            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-4 border-t border-slate-200 text-slate-600 hover:text-slate-900 transition-colors flex justify-center"
            >
              {sidebarCollapsed ? (
                <ChevronDown className="w-5 h-5 rotate-[-90deg]" />
              ) : (
                <ChevronDown className="w-5 h-5 rotate-90" />
              )}
            </button>
          </div>

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                    <button onClick={navigateToDashboard} className="hover:text-slate-900 transition-colors">
                      Dashboard
                    </button>
                    <span>/</span>
                    <span className="text-slate-900 font-medium truncate">{state.selectedCourse.name}</span>
                  </div>
                  <h1 className="text-xl font-semibold text-slate-900 truncate">{state.selectedCourse.name}</h1>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => setMobileMenuOpen(true)}
                    className="sm:hidden p-2 rounded-md hover:bg-slate-100"
                    aria-label="Open menu"
                  >
                    <Menu className="w-5 h-5 text-slate-700" />
                  </button>

                  <div className="hidden sm:flex items-center gap-2">
                    <button
                      onClick={() => setShowShareModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-white text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm whitespace-nowrap"
                      title="Share marksheet link"
                    >
                      <Link2 className="w-4 h-4" />
                      Share
                    </button>
                    <button
                      onClick={() => setShowAddStudentModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-white text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm whitespace-nowrap"
                    >
                      <User className="w-4 h-4" />
                      Add Student
                    </button>
                    <button
                      onClick={() => setShowAddColumnModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium text-sm whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Add Column
                    </button>
                  </div>

                  <div className="flex sm:hidden items-center gap-2">
                    <button
                      onClick={() => setShowShareModal(true)}
                      title="Share marksheet"
                      className="p-2 rounded-md bg-white border border-slate-200"
                    >
                      <Link2 className="w-4 h-4 text-slate-700" />
                    </button>
                    <button
                      onClick={() => setShowAddStudentModal(true)}
                      title="Add student"
                      className="p-2 rounded-md bg-white border border-slate-200"
                    >
                      <User className="w-4 h-4 text-slate-700" />
                    </button>
                    <button
                      onClick={() => setShowAddColumnModal(true)}
                      title="Add column"
                      className="p-2 rounded-md bg-slate-900 text-white"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {mobileMenuOpen && (
                  <div className="fixed inset-0 z-50 sm:hidden">
                    <div className="absolute inset-0 bg-black/30" onClick={() => setMobileMenuOpen(false)} />
                    <div className="absolute left-0 top-0 bottom-0 w-64 bg-white border-r border-slate-200 p-4">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center">
                            <BookOpen className="w-4 h-4 text-white" />
                          </div>
                          <div className="text-sm font-medium">Menu</div>
                        </div>
                        <button onClick={() => setMobileMenuOpen(false)} className="p-2 rounded-md hover:bg-slate-100">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <nav className="space-y-2">
                        <button onClick={() => { setState(prev => ({ ...prev, view: 'gradebook' })); setMobileMenuOpen(false); }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50">Gradebook</button>
                        <button onClick={() => { navigateToSettings(); setMobileMenuOpen(false); }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50">Settings</button>
                        <button onClick={() => { navigateToGrading(); setMobileMenuOpen(false); }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50">Grading</button>
                        <button onClick={() => { navigateToAnalytics(); setMobileMenuOpen(false); }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50">Analytics</button>
                      </nav>
                    </div>
                  </div>
                )}
              </div>
            </header>

            <div className="sm:hidden bg-white border-b border-slate-200 px-4 py-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 overflow-auto">
                  <button onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))} className={`px-3 py-2 rounded-lg ${state.view === 'gradebook' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Gradebook</button>
                  <button onClick={navigateToSettings} className={`px-3 py-2 rounded-lg ${state.view === 'settings' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Settings</button>
                  <button onClick={navigateToGrading} className={`px-3 py-2 rounded-lg ${state.view === 'grading' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Grading</button>
                  <button onClick={navigateToAnalytics} className={`px-3 py-2 rounded-lg ${state.view === 'analytics' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Analytics</button>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setShowAddStudentModal(true)} className="p-2 rounded-md bg-white border border-slate-200" title="Add student"><User className="w-4 h-4"/></button>
                  <button onClick={() => setShowAddColumnModal(true)} className="p-2 rounded-md bg-slate-900 text-white" title="Add column"><Plus className="w-4 h-4"/></button>
                </div>
              </div>
            </div>

            <div className="flex-1 flex min-w-0 overflow-hidden">
              <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-white">
                {actionError && (
                  <div className="px-6 py-3 bg-rose-50 border-b border-rose-200 text-rose-700 text-sm">
                    {actionError}
                  </div>
                )}
                {state.loading ? (
                  <div className="flex items-center justify-center h-full">
                    <Loader2 className="w-8 h-8 text-slate-600 animate-spin" />
                  </div>
                ) : (
                  <div className="flex-1 overflow-auto">
                    <div className="min-w-max">
                      <div
                        className="sticky top-0 z-10 bg-slate-100 border-b-2 border-slate-200"
                        style={{ display: 'grid', gridTemplateColumns }}
                      >
                        <div className="px-3 py-2 sm:px-4 sm:py-3 border-r border-slate-200 font-semibold text-slate-700 bg-slate-200 sticky left-0 z-20">
                          Student Name
                        </div>

                        {orderedColumns.map((col, idx) => {
                          const cat = col.category;
                          const firstIdx = firstIndexByCategory[cat];
                          if (firstIdx !== idx) return null;
                          const span = (groupedColumns[cat] || []).length || 1;
                          return (
                            <div
                              key={cat}
                              style={{ gridColumn: `span ${span}` }}
                              className="px-3 py-3 border-r border-slate-200 font-semibold text-slate-700 flex items-center justify-center"
                            >
                              <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200 whitespace-nowrap">
                                {CATEGORY_ICONS[cat as GradeCategory]}
                                <span className="text-sm">{cat}</span>
                                <span className="text-xs text-slate-500">({span})</span>
                              </div>
                            </div>
                          );
                        })}

                        <div className="px-3 py-3 border-r border-slate-200 font-semibold text-slate-600 bg-slate-200 text-center whitespace-nowrap text-sm">
                          Raw (100)
                        </div>
                        <div className="px-3 py-3 border-r border-slate-200 font-semibold text-slate-600 bg-emerald-50 text-center whitespace-nowrap text-sm">
                          Adjusted (100)
                        </div>
                        <div className="px-3 py-3 font-semibold text-slate-600 bg-slate-200 text-center whitespace-nowrap text-sm">
                          Grade
                        </div>
                      </div>

                      <div className="sticky top-[52px] z-10 bg-white border-b-2 border-slate-200" style={{ display: 'grid', gridTemplateColumns }}>
                        <div className="px-2 py-1 sm:px-4 sm:py-2 border-r border-slate-200 text-xs text-slate-600 text-center" />
                        {orderedColumns.map(col => (
                          <div
                            key={col.id}
                            className="px-2 py-1 sm:px-2 sm:py-2 border-r border-slate-200 text-center relative flex items-center justify-center text-xs sm:text-sm"
                          >
                            <div className="flex items-center justify-center gap-1">
                              <div className="text-xs font-medium text-slate-900 mb-0.5 truncate">{col.name}</div>
                              <button
                                onClick={() => setColumnMenuOpenId(prev => (prev === col.id ? null : col.id))}
                                className="text-slate-700 hover:text-slate-900"
                                aria-label="Column actions"
                                data-column-menu
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-medium border ${CATEGORY_COLORS[col.category]}`}>
                              Max: {col.max_marks}
                            </div>
                            {columnMenuOpenId === col.id && (
                              <div
                                className="absolute right-2 top-8 z-20 w-36 bg-white border border-slate-200 rounded-lg shadow-lg text-left"
                                data-column-menu
                              >
                                <button
                                  onClick={() => openEditColumn(col)}
                                  className="w-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <Edit3 className="w-4 h-4" />
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDeleteColumn(col)}
                                  className="w-full px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        <div className="px-3 py-3 border-r border-slate-200 text-xs text-slate-500 text-center whitespace-nowrap">
                          Weighted
                        </div>
                        <div className="px-3 py-3 border-r border-slate-200 text-xs text-emerald-600 text-center whitespace-nowrap">
                          After Curve
                        </div>
                        <div className="px-3 py-3 text-xs text-slate-500 text-center whitespace-nowrap">
                          Grade
                        </div>
                      </div>

                      {state.students.map((student) => (
                        <div
                          key={student.id}
                          className="border-b border-slate-200 hover:bg-slate-50 transition-colors"
                          style={{ display: 'grid', gridTemplateColumns }}
                        >
                          <div className="px-3 py-2 sm:px-4 sm:py-3 border-r border-slate-200 text-sm flex items-center justify-between sticky left-0 z-10 bg-white">
                            <span className="font-medium text-slate-900 truncate">{student.name}</span>
                            <button
                              onClick={() => handleDeleteStudent(student)}
                              className="text-slate-700 hover:text-rose-600"
                              aria-label="Delete student"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {orderedColumns.map(col => (
                            <div
                              key={col.id}
                              className="border-r border-slate-200 flex items-center justify-center min-h-[50px] px-2 py-1 sm:px-2 sm:py-2 text-sm"
                            >
                              {editingCell === `${student.id}-${col.id}` ? (
                                <input
                                  type="number"
                                  min={0}
                                  max={col.max_marks}
                                  value={editValue}
                                  onChange={e => setEditValue(e.target.value)}
                                  onBlur={() => handleEditGrade(student.id, col.id, parseFloat(editValue) || 0)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      handleEditGrade(student.id, col.id, parseFloat(editValue) || 0);
                                    } else if (e.key === 'Escape') {
                                      setEditingCell(null);
                                    }
                                  }}
                                  className="w-14 px-2 py-1 text-center border-2 border-slate-400 rounded focus:outline-none focus:border-slate-600 text-sm"
                                  autoFocus
                                />
                              ) : (
                                <button
                                  onClick={() => {
                                    setEditingCell(`${student.id}-${col.id}`);
                                    setEditValue(getGradeForCell(student.id, col.id).toString());
                                  }}
                                  className="w-full h-full flex items-center justify-center gap-1 group hover:bg-slate-100 transition-colors"
                                >
                                  <span className="text-slate-900 font-medium text-sm">
                                    {getGradeForCell(student.id, col.id)}
                                  </span>
                                  <Edit3 className="w-3 h-3 text-slate-500 group-hover:text-slate-700 transition-colors" />
                                </button>
                              )}
                            </div>
                          ))}

                          <div className="border-r border-slate-200 flex items-center justify-center min-h-[50px] px-2 py-1 text-sm">
                            <span className="font-semibold text-slate-700 text-sm">
                              {calculateRawTotal(student.id)}
                            </span>
                          </div>
                          <div className="border-r border-slate-200 flex items-center justify-center bg-emerald-50 min-h-[50px] px-2 py-1">
                            <span className="font-semibold text-emerald-700 text-sm">
                              {calculateAdjustedTotal(student.id)}
                            </span>
                          </div>
                          <div className="flex items-center justify-center bg-slate-50 min-h-[50px] px-2 py-1">
                            <span className="font-semibold text-slate-700 text-sm">
                              {getLetterGrade(student.id, calculateAdjustedTotal(student.id))}
                            </span>
                          </div>
                        </div>
                      ))}

                      <div className="border-b border-slate-200 bg-slate-50" style={{ display: 'grid', gridTemplateColumns }}>
                        <div className="px-3 py-3 border-r border-slate-200">
                          <button
                            onClick={() => setShowAddStudentModal(true)}
                            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 text-slate-600 rounded-lg hover:bg-white hover:text-slate-900 transition-colors text-sm font-medium"
                          >
                            <Plus className="w-4 h-4" />
                            Add Student
                          </button>
                        </div>
                        {orderedColumns.map(col => (
                          <div
                            key={`add-${col.id}`}
                            className="border-r border-slate-200 flex items-center justify-center min-h-[50px]"
                          >
                            <span className="text-xs text-slate-400">-</span>
                          </div>
                        ))}
                        <div className="border-r border-slate-200 flex items-center justify-center min-h-[50px]">
                          <span className="text-xs text-slate-400">-</span>
                        </div>
                        <div className="border-r border-slate-200 flex items-center justify-center bg-emerald-50 min-h-[50px]">
                          <span className="text-xs text-slate-400">-</span>
                        </div>
                        <div className="flex items-center justify-center bg-slate-50 min-h-[50px]">
                          <span className="text-xs text-slate-400">-</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {state.view === 'settings' && state.selectedCourse && (
        <div className="flex min-h-dvh bg-slate-50">
          <div className={`${sidebarCollapsed ? 'w-16' : 'w-64'} bg-white border-r border-slate-200 hidden sm:flex flex-col transition-all duration-300 flex-shrink-0`}>
            <div className="p-4 border-b border-slate-200">
              <button
                onClick={navigateToDashboard}
                className="flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors w-full"
              >
                <ChevronLeft className="w-5 h-5" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Dashboard</span>}
              </button>
            </div>

            <nav className="flex-1 p-2 space-y-1">
              <button
                onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'gradebook'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BookOpen className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Gradebook</span>}
              </button>
              <button
                onClick={navigateToSettings}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'settings'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <Settings className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Settings</span>}
              </button>
              <button
                onClick={navigateToGrading}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'grading'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <ClipboardList className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Grading</span>}
              </button>
              <button
                onClick={navigateToAnalytics}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'analytics'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BarChart3 className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Analytics</span>}
              </button>
            </nav>

            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-4 border-t border-slate-200 text-slate-600 hover:text-slate-900 transition-colors flex justify-center"
            >
              {sidebarCollapsed ? (
                <ChevronDown className="w-5 h-5 rotate-[-90deg]" />
              ) : (
                <ChevronDown className="w-5 h-5 rotate-90" />
              )}
            </button>
          </div>

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                    <button onClick={navigateToDashboard} className="hover:text-slate-900 transition-colors">
                      Dashboard
                    </button>
                    <span>/</span>
                    <span className="text-slate-900 font-medium truncate">Settings</span>
                  </div>
                  <h1 className="text-xl font-semibold text-slate-900 truncate">{state.selectedCourse.name}</h1>
                </div>
              </div>
            </header>

            <div className="sm:hidden bg-white border-b border-slate-200 px-4 py-2">
              <div className="flex items-center gap-2 overflow-x-auto">
                <button onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'gradebook' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Gradebook</button>
                <button onClick={navigateToSettings} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'settings' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Settings</button>
                <button onClick={navigateToGrading} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'grading' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Grading</button>
                <button onClick={navigateToAnalytics} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'analytics' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Analytics</button>
              </div>
            </div>

            <div className="flex-1 flex min-w-0 overflow-hidden">
              <div className="flex-1 bg-white overflow-auto">
                {actionError && (
                  <div className="px-6 py-3 bg-rose-50 border-b border-rose-200 text-rose-700 text-sm">
                    {actionError}
                  </div>
                )}
                <div className="p-6">
                  <div className="max-w-5xl">
                    <div className="mb-6">
                      <h2 className="text-lg font-semibold text-slate-900">Category Weights</h2>
                      <p className="text-sm text-slate-600">
                        Set how much each category counts toward the final 100 percent.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {ALL_GRADE_CATEGORIES.map(category => (
                        <div key={category} className="rounded-xl border border-slate-200 p-4 shadow-sm bg-slate-50">
                          <div className="flex items-center gap-2 mb-3 text-slate-900 font-medium">
                            {CATEGORY_ICONS[category]}
                            <span>{category}</span>
                          </div>
                          <label className="block text-xs uppercase tracking-wide text-slate-500 mb-1.5">
                            Weight (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={categoryWeightInputs[category]}
                            onChange={e =>
                              setCategoryWeightInputs(prev => ({ ...prev, [category]: e.target.value }))
                            }
                            onBlur={() => {
                              const str = categoryWeightInputs[category] ?? '';
                              const parsed = Number(str);
                              const value = Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : 0;
                              setCategoryWeights(prev => ({ ...prev, [category]: value }));
                              setCategoryWeightInputs(prev => ({ ...prev, [category]: String(value) }));
                            }}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent text-slate-900 text-sm bg-white"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <div className="text-xs uppercase tracking-wide text-slate-500">Current total</div>
                        <div className="text-lg font-semibold text-slate-900">{categoryWeightTotal}%</div>
                      </div>
                      <div className={`text-sm font-medium ${categoryWeightTotal === 100 ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {categoryWeightTotal === 100
                          ? 'Weights are balanced at 100%.'
                          : 'Adjust the values so they add up to 100%.'}
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={async () => {
                            if (!state.selectedCourse) return;
                            const courseId = state.selectedCourse.id;
                            setActionError('');
                            setState(prev => ({ ...prev, loading: true }));

                            const existing = ((state.selectedCourse as any).settings ?? {}) as any;
                            const settings = { ...existing, categoryWeights };
                            const { error } = await supabase.from('courses').update({ settings }).eq('id', courseId);
                            setState(prev => ({ ...prev, loading: false }));
                            if (error) {
                              setActionError(error.message);
                            } else {
                              setState(prev => ({
                                ...prev,
                                selectedCourse: prev.selectedCourse ? ({ ...prev.selectedCourse, settings } as any) : prev.selectedCourse,
                                courses: prev.courses.map(c => (c.id === courseId ? ({ ...c, settings } as any) : c)),
                              }));
                              showToast('Settings saved');
                            }
                          }}
                          className="px-3 py-2 bg-slate-800 text-white rounded-lg text-sm"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {state.view === 'grading' && state.selectedCourse && (
        <div className="flex min-h-dvh bg-slate-50">
          <div className={`${sidebarCollapsed ? 'w-16' : 'w-64'} bg-white border-r border-slate-200 hidden sm:flex flex-col transition-all duration-300 flex-shrink-0`}>
            <div className="p-4 border-b border-slate-200">
              <button
                onClick={navigateToDashboard}
                className="flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors w-full"
              >
                <ChevronLeft className="w-5 h-5" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Dashboard</span>}
              </button>
            </div>

            <nav className="flex-1 p-2 space-y-1">
              <button
                onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'gradebook'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BookOpen className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Gradebook</span>}
              </button>
              <button
                onClick={navigateToSettings}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'settings'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <Settings className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Settings</span>}
              </button>
              <button
                onClick={navigateToGrading}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'grading'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <ClipboardList className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Grading</span>}
              </button>
              <button
                onClick={navigateToAnalytics}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'analytics'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BarChart3 className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Analytics</span>}
              </button>
            </nav>

            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-4 border-t border-slate-200 text-slate-600 hover:text-slate-900 transition-colors flex justify-center"
            >
              {sidebarCollapsed ? (
                <ChevronDown className="w-5 h-5 rotate-[-90deg]" />
              ) : (
                <ChevronDown className="w-5 h-5 rotate-90" />
              )}
            </button>
          </div>

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                    <button onClick={navigateToDashboard} className="hover:text-slate-900 transition-colors">
                      Dashboard
                    </button>
                    <span>/</span>
                    <span className="text-slate-900 font-medium truncate">Grading</span>
                  </div>
                  <h1 className="text-xl font-semibold text-slate-900 truncate">{state.selectedCourse.name}</h1>
                </div>
              </div>
            </header>

            <div className="sm:hidden bg-white border-b border-slate-200 px-4 py-2">
              <div className="flex items-center gap-2 overflow-x-auto">
                <button onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'gradebook' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Gradebook</button>
                <button onClick={navigateToSettings} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'settings' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Settings</button>
                <button onClick={navigateToGrading} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'grading' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Grading</button>
                <button onClick={navigateToAnalytics} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'analytics' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Analytics</button>
              </div>
            </div>

            <div className="flex-1 flex min-w-0 overflow-hidden">
              <div className="flex-1 bg-white overflow-auto">
                {actionError && (
                  <div className="px-6 py-3 bg-rose-50 border-b border-rose-200 text-rose-700 text-sm">
                    {actionError}
                  </div>
                )}
                <div className="p-6">
                  <div className="max-w-5xl space-y-6">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">Grading Scheme</h2>
                      <p className="text-sm text-slate-600">
                        Choose absolute or relative grading. Letter grades are calculated from the adjusted total (after curve).
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="text-sm text-slate-700">
                        <div className="font-medium text-slate-900">Mode</div>
                        <div className="text-slate-600">
                          {gradingMode === 'absolute'
                            ? 'Absolute: you set the minimum marks for each letter grade.'
                            : 'Relative: grades are assigned by class rank, starting from the highest total (A+ excluded).'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setGradingMode('absolute')}
                          className={`px-3 py-2 rounded-lg text-sm font-medium border ${
                            gradingMode === 'absolute' ? 'bg-white border-slate-300 text-slate-900' : 'bg-transparent border-slate-200 text-slate-600 hover:bg-white'
                          }`}
                        >
                          Absolute
                        </button>
                        <button
                          onClick={() => setGradingMode('relative')}
                          className={`px-3 py-2 rounded-lg text-sm font-medium border ${
                            gradingMode === 'relative' ? 'bg-white border-slate-300 text-slate-900' : 'bg-transparent border-slate-200 text-slate-600 hover:bg-white'
                          }`}
                        >
                          Relative
                        </button>
                      </div>
                    </div>

                    {gradingMode === 'absolute' && (
                      <div className="rounded-xl border border-slate-200 p-5">
                        <div className="flex items-start justify-between gap-4 mb-4">
                          <div>
                            <div className="font-medium text-slate-900">Absolute cutoffs</div>
                            <div className="text-sm text-slate-600">Minimum marks (0-100) required for each grade.</div>
                          </div>
                          {!absoluteCutoffsValid && (
                            <div className="text-sm text-rose-600 font-medium">
                              Cutoffs must be 0-100 and non-increasing from A+ to F.
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {ABSOLUTE_GRADE_ORDER.map(letter => (
                            <div key={letter} className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                              <label className="block text-xs uppercase tracking-wide text-slate-500 mb-1.5">
                                {letter} minimum
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={absoluteCutoffInputs[letter]}
                                onChange={e => setAbsoluteCutoffInputs(prev => ({ ...prev, [letter]: e.target.value }))}
                                onBlur={() => {
                                  const str = absoluteCutoffInputs[letter] ?? '';
                                  const parsed = Number(str);
                                  const value = Number.isFinite(parsed) ? Math.max(0, Math.min(100, Math.round(parsed))) : 0;
                                  setAbsoluteCutoffs(prev => ({ ...prev, [letter]: value }));
                                  setAbsoluteCutoffInputs(prev => ({ ...prev, [letter]: String(value) }));
                                }}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent text-slate-900 text-sm bg-white"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="text-sm text-slate-600">
                        Saving updates the course settings and immediately affects grades shown in the gradebook and analytics.
                      </div>
                      <button
                        onClick={async () => {
                          if (!state.selectedCourse) return;
                          const courseId = state.selectedCourse.id;
                          setActionError('');
                          setState(prev => ({ ...prev, loading: true }));

                          const existing = ((state.selectedCourse as any).settings ?? {}) as any;
                          const settings = {
                            ...existing,
                            grading: {
                              mode: gradingMode,
                              absoluteCutoffs,
                            },
                          };

                          const { error } = await supabase.from('courses').update({ settings }).eq('id', courseId);
                          setState(prev => ({ ...prev, loading: false }));

                          if (error) {
                            setActionError(error.message);
                            return;
                          }

                          setState(prev => ({
                            ...prev,
                            selectedCourse: prev.selectedCourse ? ({ ...prev.selectedCourse, settings } as any) : prev.selectedCourse,
                            courses: prev.courses.map(c => (c.id === courseId ? ({ ...c, settings } as any) : c)),
                          }));
                          showToast('Grading saved');
                        }}
                        disabled={state.loading || (gradingMode === 'absolute' && !absoluteCutoffsValid)}
                        className="px-3 py-2 bg-slate-800 text-white rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {state.view === 'analytics' && state.selectedCourse && (
        <div className="flex min-h-dvh bg-slate-50">
          <div className={`${sidebarCollapsed ? 'w-16' : 'w-64'} bg-white border-r border-slate-200 hidden sm:flex flex-col transition-all duration-300 flex-shrink-0`}>
            <div className="p-4 border-b border-slate-200">
              <button
                onClick={navigateToDashboard}
                className="flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors w-full"
              >
                <ChevronLeft className="w-5 h-5" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Dashboard</span>}
              </button>
            </div>

            <nav className="flex-1 p-2 space-y-1">
              <button
                onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'gradebook'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BookOpen className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Gradebook</span>}
              </button>
              <button
                onClick={navigateToSettings}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'settings'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <Settings className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Settings</span>}
              </button>
              <button
                onClick={navigateToGrading}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'grading'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <ClipboardList className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Grading</span>}
              </button>
              <button
                onClick={navigateToAnalytics}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                  state.view === 'analytics'
                    ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    : 'text-slate-600 hover:bg-slate-50'
                } transition-colors`}
              >
                <BarChart3 className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span className="font-medium text-sm">Analytics</span>}
              </button>
            </nav>

            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-4 border-t border-slate-200 text-slate-600 hover:text-slate-900 transition-colors flex justify-center"
            >
              {sidebarCollapsed ? (
                <ChevronDown className="w-5 h-5 rotate-[-90deg]" />
              ) : (
                <ChevronDown className="w-5 h-5 rotate-90" />
              )}
            </button>
          </div>

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                    <button onClick={navigateToDashboard} className="hover:text-slate-900 transition-colors">
                      Dashboard
                    </button>
                    <span>/</span>
                    <span className="text-slate-900 font-medium truncate">Analytics</span>
                  </div>
                  <h1 className="text-xl font-semibold text-slate-900 truncate">{state.selectedCourse.name}</h1>
                </div>
              </div>
            </header>

            <div className="sm:hidden bg-white border-b border-slate-200 px-4 py-2">
              <div className="flex items-center gap-2 overflow-x-auto">
                <button onClick={() => setState(prev => ({ ...prev, view: 'gradebook' }))} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'gradebook' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Gradebook</button>
                <button onClick={navigateToSettings} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'settings' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Settings</button>
                <button onClick={navigateToGrading} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'grading' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Grading</button>
                <button onClick={navigateToAnalytics} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${state.view === 'analytics' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>Analytics</button>
              </div>
            </div>

            <div className="flex-1 flex flex-col lg:flex-row min-w-0 overflow-hidden">
              <div className="flex-1 bg-white overflow-auto">
                {actionError && (
                  <div className="px-6 py-3 bg-rose-50 border-b border-rose-200 text-rose-700 text-sm">
                    {actionError}
                  </div>
                )}
                <div className="p-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold text-slate-900">Grade Distribution</h2>
                    <p className="text-sm text-slate-600">Review outcomes after applying the curve.</p>
                  </div>

                  <div className="h-56 flex items-end justify-center gap-2 bg-slate-50 rounded-xl p-4">
                    {Object.entries(getGradeDistribution()).map(([grade, count]) => {
                      const maxCount = Math.max(...Object.values(getGradeDistribution()));
                      const height = maxCount > 0 ? Math.max((count / maxCount) * 100, 6) : 6;
                      const colors: Record<string, string> = {
                        'A+': 'from-emerald-500 to-emerald-600',
                        A: 'from-emerald-500 to-emerald-600',
                        'A-': 'from-emerald-500 to-emerald-600',
                        'B+': 'from-blue-500 to-blue-600',
                        B: 'from-blue-500 to-blue-600',
                        'B-': 'from-blue-500 to-blue-600',
                        'C+': 'from-amber-500 to-amber-600',
                        C: 'from-amber-500 to-amber-600',
                        'C-': 'from-amber-500 to-amber-600',
                        F: 'from-rose-500 to-rose-600',
                      };
                      const gradient = colors[grade] ?? 'from-slate-400 to-slate-500';

                      return (
                        <div key={grade} className="flex flex-col items-center gap-2 flex-1">
                          <div
                            className={`w-full rounded-t-md bg-gradient-to-t ${gradient} transition-all duration-300`}
                            style={{ height: `${height}%` }}
                          />
                          <span className="text-xs font-bold text-slate-700">{grade}</span>
                          <span className="text-xs text-slate-500">{count}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="text-xs uppercase tracking-wide text-slate-500">Class mean</div>
                      <div className="text-lg font-semibold text-slate-900">{relativeStats.mean.toFixed(1)}</div>
                      <div className="text-xs uppercase tracking-wide text-slate-500 mt-3">Std dev</div>
                      <div className="text-lg font-semibold text-slate-900">{relativeStats.stdDev.toFixed(1)}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4">
                      <div className="text-xs uppercase tracking-wide text-slate-500">Average</div>
                      <div className="text-2xl font-semibold text-slate-900 mt-1">
                        {state.students.length > 0
                          ? Math.round(
                              state.students.reduce((sum, s) => sum + calculateAdjustedTotal(s.id), 0) /
                                state.students.length
                            )
                          : 0}
                        %
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4">
                      <div className="text-xs uppercase tracking-wide text-slate-500">High</div>
                      <div className="text-2xl font-semibold text-emerald-600 mt-1">
                        {state.students.length > 0
                          ? Math.max(...state.students.map(s => calculateAdjustedTotal(s.id)))
                          : 0}
                        %
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4">
                      <div className="text-xs uppercase tracking-wide text-slate-500">Low</div>
                      <div className="text-2xl font-semibold text-rose-600 mt-1">
                        {state.students.length > 0
                          ? Math.min(...state.students.map(s => calculateAdjustedTotal(s.id)))
                          : 0}
                        %
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="hidden lg:flex w-80 bg-white border-l border-slate-200 flex-col flex-shrink-0 overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex-shrink-0">
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingUp className="w-5 h-5 text-slate-600 flex-shrink-0" />
                    <h2 className="text-base font-semibold text-slate-900">Bell Curve</h2>
                  </div>

                  <div className="space-y-4">
                    <label className="flex items-center justify-between">
                      <span className="text-sm text-slate-700">Auto Scaling</span>
                      <button
                        onClick={() => setState(prev => ({ ...prev, bellCurveEnabled: !prev.bellCurveEnabled }))}
                        className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
                          state.bellCurveEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                            state.bellCurveEnabled ? 'translate-x-5' : ''
                          }`}
                        />
                      </button>
                    </label>

                    <div className="w-full h-px bg-slate-200" />

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Target Mean
                      </label>
                      <input
                        type="number"
                        value={state.targetMean}
                        onChange={e => setState(prev => ({ ...prev, targetMean: parseInt(e.target.value) || 75 }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent text-slate-900 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Target Std Dev
                      </label>
                      <input
                        type="number"
                        value={state.targetStdDev}
                        onChange={e => setState(prev => ({ ...prev, targetStdDev: parseInt(e.target.value) || 12 }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent text-slate-900 text-sm"
                      />
                    </div>

                    <button
                      onClick={applyBellCurve}
                      disabled={state.loading}
                      className="w-full py-2.5 bg-gradient-to-r from-slate-800 to-slate-900 text-white font-semibold rounded-lg hover:from-slate-900 hover:to-slate-950 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm"
                    >
                      {state.loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <TrendingUp className="w-4 h-4" />
                      )}
                      Apply Curve
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showShareModal && state.selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Share Marksheet</h2>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-900">Public link</div>
                  <div className="text-sm text-slate-600">Anyone with the link can view marks (read-only).</div>
                </div>
                <button
                  onClick={() => setCourseShareEnabled(state.selectedCourse!.id, !(state.selectedCourse!.share_enabled ?? false))}
                  disabled={shareBusy}
                  className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
                    (state.selectedCourse.share_enabled ?? false) ? 'bg-emerald-500' : 'bg-slate-300'
                  } ${shareBusy ? 'opacity-60' : ''}`}
                  title={(state.selectedCourse.share_enabled ?? false) ? 'Disable sharing' : 'Enable sharing'}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      (state.selectedCourse.share_enabled ?? false) ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wide text-slate-500 mb-1.5">Share Link</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={
                      state.selectedCourse.share_token
                        ? `${window.location.origin}/?share=${state.selectedCourse.share_token}`
                        : ''
                    }
                    placeholder="Enable sharing to generate a link"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 text-sm"
                  />
                  <button
                    onClick={async () => {
                      const token = state.selectedCourse?.share_token;
                      const enabled = state.selectedCourse?.share_enabled;
                      if (!token || !enabled) return;
                      try {
                        await navigator.clipboard.writeText(`${window.location.origin}/?share=${token}`);
                        showToast('Link copied');
                      } catch {
                        showToast('Copy failed');
                      }
                    }}
                    disabled={shareBusy || !(state.selectedCourse.share_enabled ?? false) || !state.selectedCourse.share_token}
                    className="px-3 py-2 bg-slate-900 text-white rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  onClick={() => regenerateShareLink(state.selectedCourse!.id)}
                  disabled={shareBusy}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Regenerate link
                </button>
                <div className="text-xs text-slate-500">
                  Tip: disable sharing anytime to revoke access.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showEditCourseModal && editCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Edit Gradebook Name</h2>
              <button
                onClick={() => {
                  setShowEditCourseModal(false);
                  setEditCourse(null);
                }}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Gradebook Name
                </label>
                <input
                  type="text"
                  value={editCourseName}
                  onChange={e => setEditCourseName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowEditCourseModal(false);
                  setEditCourse(null);
                }}
                className="px-4 py-2 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateCourse}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddCourseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Add New Course</h2>
              <button
                onClick={() => setShowAddCourseModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Course Name
                </label>
                <input
                  type="text"
                  value={newCourseName}
                  onChange={e => setNewCourseName(e.target.value)}
                  placeholder="e.g., Data Structures"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => setShowAddCourseModal(false)}
                className="px-4 py-2 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCourse}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium"
              >
                Create Course
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddColumnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Add New Column</h2>
              <button
                onClick={() => setShowAddColumnModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Column Name
                </label>
                <input
                  type="text"
                  value={newColumn.name}
                  onChange={e => setNewColumn({ ...newColumn, name: e.target.value })}
                  placeholder="e.g., Quiz 2, Assignment 3"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={newColumn.category}
                  onChange={e => setNewColumn({ ...newColumn, category: e.target.value as GradeCategory })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                >
                  {categoryOrder.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Max Marks
                </label>
                <input
                  type="number"
                  min={0}
                  value={newColumnMaxMarks}
                  onChange={e => setNewColumnMaxMarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => setShowAddColumnModal(false)}
                className="px-4 py-2 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleAddColumn}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium"
              >
                Add Column
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditColumnModal && editColumn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Edit Column</h2>
              <button
                onClick={() => {
                  setShowEditColumnModal(false);
                  setEditColumn(null);
                }}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Column Name
                </label>
                <input
                  type="text"
                  value={editColumn.name}
                  onChange={e => setEditColumn({ ...editColumn, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={editColumn.category}
                  onChange={e => setEditColumn({ ...editColumn, category: e.target.value as GradeCategory })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                >
                  {categoryOrder.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Max Marks
                </label>
                <input
                  type="number"
                  min={0}
                  value={editColumnMaxMarks}
                  onChange={e => setEditColumnMaxMarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowEditColumnModal(false);
                  setEditColumn(null);
                }}
                className="px-4 py-2 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateColumn}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddStudentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Add Student</h2>
              <button
                onClick={() => setShowAddStudentModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Student Name
                </label>
                <input
                  type="text"
                  value={newStudent.name}
                  onChange={e => setNewStudent({ ...newStudent, name: e.target.value })}
                  placeholder="e.g., Jane Smith"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={newStudent.email}
                  onChange={e => setNewStudent({ ...newStudent, email: e.target.value })}
                  placeholder="student@school.edu"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => setShowAddStudentModal(false)}
                className="px-4 py-2 text-slate-700 hover:bg-slate-200 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleAddStudent}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium"
              >
                Add Student
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
