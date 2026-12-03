import {
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type PropsWithChildren,
  type SetStateAction,
} from 'react';
import { auth, db, firebaseSetupMessage } from '../auth/firebase';
import {
  getLastSevenCompletionDays,
  getStreakSummary,
  localDateKey,
} from './streak-utils';
import { updateStreakWidget } from '../widgets/streakWidgetUpdater';

export type NoteWorkspace = 'Study' | 'Personal';
export const noteColors = [
  '#2C0A0A',
  '#1A2C0A',
  '#0A1A2C',
  '#2C1A0A',
  '#2C0A1A',
] as const;
export type NoteColor = (typeof noteColors)[number];
export const defaultNoteColor: NoteColor = noteColors[0];

export type HabitKind =
  | 'movement'
  | 'gym'
  | 'water'
  | 'reading'
  | 'sleep'
  | 'meditation'
  | 'running'
  | 'journaling'
  | 'study';
export type EventCategory = NoteWorkspace;

export type AppNote = {
  id: string;
  workspace: NoteWorkspace;
  title: string;
  body: string;
  color: NoteColor;
  pinned: boolean;
  updatedAt: string;
};

export type PersonalHabit = {
  id: string;
  name: string;
  streak: number;
  completedToday: boolean;
  kind: HabitKind;
};

export type PersonalTask = {
  id: string;
  title: string;
  dueDate: Date | null;
  completed: boolean;
};

export type StudySubject = {
  id: string;
  name: string;
  attendance: number;
};

export type StudyAssignment = {
  id: string;
  title: string;
  subject: string;
  dueDate: Date;
  completed: boolean;
};

export type CalendarEvent = {
  id: string;
  title: string;
  category: EventCategory;
  date: string;
};

export type ReminderSettings = {
  habitsEnabled: boolean;
  tasksEnabled: boolean;
};

export type StreakSummary = {
  currentDays: number;
  longestDays: number;
  todayCompleted: boolean;
};

type DailyCompletion = {
  id: string;
  dateKey: string;
  completed: boolean;
};

type NoteDraft = Omit<AppNote, 'id' | 'updatedAt' | 'color' | 'pinned'> &
  Partial<Pick<AppNote, 'color' | 'pinned'>> & { id?: string };
type CollectionName =
  | 'notes'
  | 'habits'
  | 'tasks'
  | 'subjects'
  | 'assignments'
  | 'events'
  | 'streak'
  | 'dailyCompletions';

type AppDataContextValue = {
  firebaseUser: User | null;
  authReady: boolean;
  notes: AppNote[];
  habits: PersonalHabit[];
  tasks: PersonalTask[];
  subjects: StudySubject[];
  assignments: StudyAssignment[];
  events: CalendarEvent[];
  completedDates: string[];
  streak: StreakSummary;
  reminders: ReminderSettings;
  loading: boolean;
  dataError: string;
  saveNote: (note: NoteDraft) => Promise<string>;
  deleteNote: (id: string) => Promise<void>;
  saveHabit: (habit: Omit<PersonalHabit, 'id'>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  setHabitCompletion: (habit: PersonalHabit) => Promise<void>;
  saveTask: (task: Omit<PersonalTask, 'id'> & { id?: string }) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  setTaskCompletion: (task: PersonalTask) => Promise<void>;
  saveSubject: (
    subject: Omit<StudySubject, 'id'> & { id?: string },
  ) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  saveAssignment: (
    assignment: Omit<StudyAssignment, 'id'> & { id?: string },
  ) => Promise<void>;
  deleteAssignment: (id: string) => Promise<void>;
  setAssignmentCompletion: (assignment: StudyAssignment) => Promise<void>;
  saveEvent: (event: Omit<CalendarEvent, 'id'>) => Promise<void>;
  saveReminders: (settings: ReminderSettings) => Promise<void>;
};

const collectionNames: CollectionName[] = [
  'notes',
  'habits',
  'tasks',
  'subjects',
  'assignments',
  'events',
  'streak',
  'dailyCompletions',
];

const defaultReminders: ReminderSettings = {
  habitsEnabled: true,
  tasksEnabled: true,
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

function requiredString(data: DocumentData, key: string): string {
  const value: unknown = data[key];
  if (typeof value !== 'string') {
    throw new Error(`Firestore record is missing a valid ${key}.`);
  }
  return value;
}

function requiredNumber(data: DocumentData, key: string): number {
  const value: unknown = data[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Firestore record is missing a valid ${key}.`);
  }
  return value;
}

function requiredBoolean(data: DocumentData, key: string): boolean {
  const value: unknown = data[key];
  if (typeof value !== 'boolean') {
    throw new Error(`Firestore record is missing a valid ${key}.`);
  }
  return value;
}

function requiredDate(data: DocumentData, key: string): Date {
  const value: unknown = data[key];
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new Error(`Firestore record is missing a valid ${key}.`);
}

function parseNote(id: string, data: DocumentData): AppNote {
  const color = data.color === undefined ? defaultNoteColor : data.color;
  if (!noteColors.some((candidate) => candidate === color)) {
    throw new Error('Firestore note has an invalid card color.');
  }
  const pinned =
    data.pinned === undefined ? false : requiredBoolean(data, 'pinned');
  const workspace = requiredString(data, 'workspace');
  if (workspace !== 'Study' && workspace !== 'Personal') {
    throw new Error('Firestore note has an invalid workspace.');
  }
  return {
    id,
    workspace,
    title: requiredString(data, 'title'),
    body: requiredString(data, 'body'),
    color,
    pinned,
    updatedAt: requiredString(data, 'updatedAt'),
  };
}

function parseHabit(id: string, data: DocumentData): PersonalHabit {
  const kind = requiredString(data, 'kind');
  if (
    kind !== 'movement' &&
    kind !== 'gym' &&
    kind !== 'water' &&
    kind !== 'reading' &&
    kind !== 'sleep' &&
    kind !== 'meditation' &&
    kind !== 'running' &&
    kind !== 'journaling' &&
    kind !== 'study'
  ) {
    throw new Error('Firestore habit has an invalid icon kind.');
  }
  const lastCompletedDate = data.lastCompletedDate;
  if (lastCompletedDate !== null && typeof lastCompletedDate !== 'string') {
    throw new Error('Firestore habit has an invalid completion date.');
  }
  return {
    id,
    name: requiredString(data, 'name'),
    streak: requiredNumber(data, 'streak'),
    completedToday: lastCompletedDate === localDateKey(new Date()),
    kind,
  };
}

function parseTask(id: string, data: DocumentData): PersonalTask {
  const dueDate = data.dueDate;
  return {
    id,
    title: requiredString(data, 'title'),
    dueDate: dueDate === null ? null : requiredDate(data, 'dueDate'),
    completed: requiredBoolean(data, 'completed'),
  };
}

function parseSubject(id: string, data: DocumentData): StudySubject {
  return {
    id,
    name: requiredString(data, 'name'),
    attendance: requiredNumber(data, 'attendance'),
  };
}

function parseAssignment(id: string, data: DocumentData): StudyAssignment {
  return {
    id,
    title: requiredString(data, 'title'),
    subject: requiredString(data, 'subject'),
    dueDate: requiredDate(data, 'dueDate'),
    completed: requiredBoolean(data, 'completed'),
  };
}

function parseEvent(id: string, data: DocumentData): CalendarEvent {
  const category = requiredString(data, 'category');
  if (category !== 'Study' && category !== 'Personal') {
    throw new Error('Firestore event has an invalid category.');
  }
  return {
    id,
    title: requiredString(data, 'title'),
    category,
    date: requiredString(data, 'date'),
  };
}

function parseDailyCompletion(id: string, data: DocumentData): DailyCompletion {
  return {
    id,
    dateKey: requiredString(data, 'dateKey'),
    completed: requiredBoolean(data, 'completed'),
  };
}

function parseReminders(data: DocumentData): ReminderSettings {
  return {
    habitsEnabled: requiredBoolean(data, 'habitsEnabled'),
    tasksEnabled: requiredBoolean(data, 'tasksEnabled'),
  };
}

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : 'Firestore request failed.';
}

function firestoreErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return 'unknown';
}

async function withFirestoreOperationLog<T>(
  operation: string,
  path: string,
  request: () => Promise<T>,
): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (__DEV__) {
      console.error(
        `[Firestore dev] ${operation} failed (${firestoreErrorCode(error)}): ${path}`,
      );
    }
    throw error;
  }
}

async function updateStreakCompletion(
  database: NonNullable<typeof db>,
  uid: string,
  dateKey: string,
  activityId: string,
  activityType: 'habit' | 'task' | 'assignment',
  completed: boolean,
): Promise<void> {
  const filters = [
    where('dateKey', '==', dateKey),
    where('activityId', '==', activityId),
    where('activityType', '==', activityType),
  ];
  const streakCollection = collection(database, 'users', uid, 'streak');
  const legacyCollection = collection(
    database,
    'users',
    uid,
    'dailyCompletions',
  );
  const [streakMatches, legacyMatches] = await Promise.all([
    withFirestoreOperationLog('query', `users/${uid}/streak`, () =>
      getDocs(query(streakCollection, ...filters)),
    ),
    withFirestoreOperationLog(
      'query',
      `users/${uid}/dailyCompletions`,
      () => getDocs(query(legacyCollection, ...filters)),
    ),
  ]);
  const matches = [...streakMatches.docs, ...legacyMatches.docs];

  if (completed) {
    if (!matches.some((item) => item.data().completed === true)) {
      await withFirestoreOperationLog(
        'create',
        `users/${uid}/streak`,
        () =>
          addDoc(streakCollection, {
            dateKey,
            activityId,
            activityType,
            completed: true,
          }),
      );
    }
    return;
  }

  if (matches.length === 0) return;

  const batch = writeBatch(database);
  for (const item of matches) {
    if (__DEV__) {
      console.info(`[Firestore dev] delete ${item.ref.path}`);
    }
    batch.delete(item.ref);
  }
  const paths = matches.map((item) => item.ref.path).join(', ');
  await withFirestoreOperationLog('batch delete', paths, () =>
    batch.commit(),
  );
}

export function AppDataProvider({ children }: PropsWithChildren) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(
    () => auth?.currentUser ?? null,
  );
  const [authReady, setAuthReady] = useState(!auth);
  const [notes, setNotes] = useState<AppNote[]>([]);
  const [habits, setHabits] = useState<PersonalHabit[]>([]);
  const [tasks, setTasks] = useState<PersonalTask[]>([]);
  const [subjects, setSubjects] = useState<StudySubject[]>([]);
  const [assignments, setAssignments] = useState<StudyAssignment[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [dailyCompletions, setDailyCompletions] = useState<DailyCompletion[]>([]);
  const [legacyDailyCompletions, setLegacyDailyCompletions] = useState<
    DailyCompletion[]
  >([]);
  const [reminders, setReminders] = useState(defaultReminders);
  const [loading, setLoading] = useState(Boolean(auth && db));
  const [dataError, setDataError] = useState('');
  const userId = useRef<string | null>(auth?.currentUser?.uid ?? null);

  useEffect(() => {
    if (!auth || !db) return undefined;
    const database = db;
    const firebaseAuth = auth;
    let active = true;
    let subscriptions: (() => void)[] = [];

    const unsubscribeAuth = onAuthStateChanged(firebaseAuth, (user: User | null) => {
      subscriptions.forEach((unsubscribe) => unsubscribe());
      subscriptions = [];
      userId.current = user?.uid ?? null;
      setFirebaseUser(user);
      setAuthReady(true);

      setNotes([]);
      setHabits([]);
      setTasks([]);
      setSubjects([]);
      setAssignments([]);
      setEvents([]);
      setDailyCompletions([]);
      setLegacyDailyCompletions([]);
      setReminders(defaultReminders);
      setDataError('');

      if (!user || !active) {
        setLoading(false);
        return;
      }

      setLoading(true);
      const pending = new Set([...collectionNames, 'reminders']);
      const markReady = (name: string) => {
        if (!active || userId.current !== user.uid) return;
        pending.delete(name);
        if (pending.size === 0) setLoading(false);
      };
      const watchCollection = <T,>(
        name: CollectionName,
        parser: (id: string, data: DocumentData) => T,
        setter: Dispatch<SetStateAction<T[]>>,
      ) => {
        const unsubscribe = onSnapshot(
          collection(database, 'users', user.uid, name),
          (snapshot) => {
            if (!active || userId.current !== user.uid) return;
            try {
              const records = snapshot.docs.map((item) =>
                parser(item.id, item.data()),
              );
              setter(records);
            } catch (error) {
              setDataError(messageFromError(error));
            }
            markReady(name);
          },
          (error) => {
            setDataError(messageFromError(error));
            markReady(name);
          },
        );
        subscriptions.push(unsubscribe);
      };

      watchCollection('notes', parseNote, setNotes);
      watchCollection('habits', parseHabit, setHabits);
      watchCollection('tasks', parseTask, setTasks);
      watchCollection('subjects', parseSubject, setSubjects);
      watchCollection('assignments', parseAssignment, setAssignments);
      watchCollection('events', parseEvent, setEvents);
      watchCollection('streak', parseDailyCompletion, setDailyCompletions);
      watchCollection(
        'dailyCompletions',
        parseDailyCompletion,
        setLegacyDailyCompletions,
      );

      const remindersSubscription = onSnapshot(
        doc(database, 'users', user.uid, 'settings', 'reminders'),
        (snapshot) => {
          if (!active || userId.current !== user.uid) return;
          if (snapshot.exists()) {
            try {
              setReminders(parseReminders(snapshot.data()));
            } catch (error) {
              setDataError(messageFromError(error));
            }
          }
          markReady('reminders');
        },
        (error) => {
          setDataError(messageFromError(error));
          markReady('reminders');
        },
      );
      subscriptions.push(remindersSubscription);
    });

    return () => {
      active = false;
      userId.current = null;
      unsubscribeAuth();
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, []);

  const getWriteTarget = useCallback(() => {
    if (!db) {
      throw new Error(firebaseSetupMessage ?? 'Firestore is not configured.');
    }
    if (!userId.current) throw new Error('Sign in before saving app data.');
    return { database: db, uid: userId.current };
  }, []);

  const saveNote = useCallback(
    async (note: NoteDraft) => {
      const { database, uid } = getWriteTarget();
      const noteData = {
        workspace: note.workspace,
        title: note.title,
        body: note.body,
        color: note.color ?? defaultNoteColor,
        pinned: note.pinned ?? false,
        updatedAt: new Date().toISOString(),
      };
      if (note.id) {
        const noteId = note.id;
        const path = `users/${uid}/notes/${noteId}`;
        await withFirestoreOperationLog('update', path, () =>
          updateDoc(doc(database, 'users', uid, 'notes', noteId), noteData),
        );
        return noteId;
      } else {
        const path = `users/${uid}/notes`;
        const createdNote = await withFirestoreOperationLog(
          'create',
          path,
          () =>
            addDoc(
              collection(database, 'users', uid, 'notes'),
              noteData,
            ),
        );
        return createdNote.id;
      }
    },
    [getWriteTarget],
  );

  const deleteNote = useCallback(
    async (id: string) => {
      const { database, uid } = getWriteTarget();
      setNotes((current) => current.filter((note) => note.id !== id));
      await deleteDoc(doc(database, 'users', uid, 'notes', id));
    },
    [getWriteTarget],
  );

  const saveHabit = useCallback(
    async (habit: Omit<PersonalHabit, 'id'>) => {
      const { database, uid } = getWriteTarget();
      await addDoc(collection(database, 'users', uid, 'habits'), {
        name: habit.name,
        streak: habit.streak,
        kind: habit.kind,
        lastCompletedDate: habit.completedToday
          ? localDateKey(new Date())
          : null,
        updatedAt: new Date().toISOString(),
      });
    },
    [getWriteTarget],
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      const { database, uid } = getWriteTarget();
      setHabits((current) => current.filter((habit) => habit.id !== id));
      await deleteDoc(doc(database, 'users', uid, 'habits', id));
    },
    [getWriteTarget],
  );

  const setHabitCompletion = useCallback(
    async (habit: PersonalHabit) => {
      const { database, uid } = getWriteTarget();
      const todayKey = localDateKey(new Date());
      const path = `users/${uid}/habits/${habit.id}`;
      await withFirestoreOperationLog('update', path, () =>
        updateDoc(doc(database, 'users', uid, 'habits', habit.id), {
          name: habit.name,
          streak: habit.streak,
          kind: habit.kind,
          lastCompletedDate: habit.completedToday ? todayKey : null,
          updatedAt: new Date().toISOString(),
        }),
      );
      await updateStreakCompletion(
        database,
        uid,
        todayKey,
        habit.id,
        'habit',
        habit.completedToday,
      );
    },
    [getWriteTarget],
  );

  const saveTask = useCallback(
    async (task: Omit<PersonalTask, 'id'> & { id?: string }) => {
      const { database, uid } = getWriteTarget();
      const taskData = {
        title: task.title,
        dueDate: task.dueDate ? Timestamp.fromDate(task.dueDate) : null,
        completed: task.completed,
        updatedAt: new Date().toISOString(),
      };

      if (task.id) {
        const taskId = task.id;
        const path = `users/${uid}/tasks/${taskId}`;
        await withFirestoreOperationLog('update', path, () =>
          updateDoc(
            doc(database, 'users', uid, 'tasks', taskId),
            { ...taskData, category: deleteField() },
          ),
        );
      } else {
        const path = `users/${uid}/tasks`;
        await withFirestoreOperationLog('create', path, () =>
          addDoc(collection(database, 'users', uid, 'tasks'), taskData),
        );
      }
    },
    [getWriteTarget],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const { database, uid } = getWriteTarget();
      setTasks((current) => current.filter((task) => task.id !== id));
      await deleteDoc(doc(database, 'users', uid, 'tasks', id));
    },
    [getWriteTarget],
  );

  const setTaskCompletion = useCallback(
    async (task: PersonalTask) => {
      const { database, uid } = getWriteTarget();
      const todayKey = localDateKey(new Date());
      const path = `users/${uid}/tasks/${task.id}`;
      await withFirestoreOperationLog('update', path, () =>
        updateDoc(doc(database, 'users', uid, 'tasks', task.id), {
          title: task.title,
          dueDate: task.dueDate ? Timestamp.fromDate(task.dueDate) : null,
          completed: task.completed,
          updatedAt: new Date().toISOString(),
          category: deleteField(),
        }),
      );
      await updateStreakCompletion(
        database,
        uid,
        todayKey,
        task.id,
        'task',
        task.completed,
      );
    },
    [getWriteTarget],
  );

  const saveSubject = useCallback(
    async (subject: Omit<StudySubject, 'id'> & { id?: string }) => {
      const { database, uid } = getWriteTarget();
      const subjectData = {
        name: subject.name.trim(),
        attendance: subject.attendance,
        updatedAt: new Date().toISOString(),
      };

      if (!subjectData.name) {
        throw new Error('Subject name cannot be empty.');
      }

      if (subject.id) {
        const path = `users/${uid}/subjects/${subject.id}`;
        await withFirestoreOperationLog('update', path, () =>
          updateDoc(
            doc(database, 'users', uid, 'subjects', subject.id!),
            subjectData,
          ),
        );
      } else {
        const path = `users/${uid}/subjects`;
        await withFirestoreOperationLog('create', path, () =>
          addDoc(collection(database, 'users', uid, 'subjects'), subjectData),
        );
      }
    },
    [getWriteTarget],
  );

  const deleteSubject = useCallback(
    async (id: string) => {
      const { database, uid } = getWriteTarget();
      setSubjects((current) => current.filter((subject) => subject.id !== id));
      await deleteDoc(doc(database, 'users', uid, 'subjects', id));
    },
    [getWriteTarget],
  );

  const saveAssignment = useCallback(
    async (
      assignment: Omit<StudyAssignment, 'id'> & { id?: string },
    ) => {
      const { database, uid } = getWriteTarget();
      const assignmentData = {
        title: assignment.title,
        subject: assignment.subject,
        dueDate: Timestamp.fromDate(assignment.dueDate),
        completed: assignment.completed,
        updatedAt: new Date().toISOString(),
      };

      if (assignment.id) {
        const assignmentId = assignment.id;
        const path = `users/${uid}/assignments/${assignmentId}`;
        await withFirestoreOperationLog('update', path, () =>
          updateDoc(
            doc(database, 'users', uid, 'assignments', assignmentId),
            assignmentData,
          ),
        );
      } else {
        const path = `users/${uid}/assignments`;
        await withFirestoreOperationLog('create', path, () =>
          addDoc(collection(database, 'users', uid, 'assignments'), assignmentData),
        );
      }
    },
    [getWriteTarget],
  );

  const deleteAssignment = useCallback(
    async (id: string) => {
      const { database, uid } = getWriteTarget();
      setAssignments((current) =>
        current.filter((assignment) => assignment.id !== id),
      );
      await deleteDoc(doc(database, 'users', uid, 'assignments', id));
    },
    [getWriteTarget],
  );

  const setAssignmentCompletion = useCallback(
    async (assignment: StudyAssignment) => {
      const { database, uid } = getWriteTarget();
      const todayKey = localDateKey(new Date());
      const path = `users/${uid}/assignments/${assignment.id}`;
      await withFirestoreOperationLog('update', path, () =>
        updateDoc(doc(database, 'users', uid, 'assignments', assignment.id), {
          title: assignment.title,
          subject: assignment.subject,
          dueDate: Timestamp.fromDate(assignment.dueDate),
          completed: assignment.completed,
          updatedAt: new Date().toISOString(),
        }),
      );
      await updateStreakCompletion(
        database,
        uid,
        todayKey,
        assignment.id,
        'assignment',
        assignment.completed,
      );
    },
    [getWriteTarget],
  );

  const saveEvent = useCallback(
    async (event: Omit<CalendarEvent, 'id'>) => {
      const { database, uid } = getWriteTarget();
      await addDoc(collection(database, 'users', uid, 'events'), {
        title: event.title,
        category: event.category,
        date: event.date,
        updatedAt: new Date().toISOString(),
      });
    },
    [getWriteTarget],
  );

  const saveReminders = useCallback(
    async (settings: ReminderSettings) => {
      const { database, uid } = getWriteTarget();
      await setDoc(
        doc(database, 'users', uid, 'settings', 'reminders'),
        settings,
      );
    },
    [getWriteTarget],
  );

  const completedDates = [...dailyCompletions, ...legacyDailyCompletions]
    .filter((completion) => completion.completed)
    .map((completion) => completion.dateKey);
  const streak = getStreakSummary(completedDates);
  const completedDateSignature = completedDates.join(',');
  const visibleError =
    dataError || (!auth || !db ? firebaseSetupMessage ?? '' : '');

  useEffect(() => {
    void updateStreakWidget({
      streak: streak.currentDays,
      completedDays: getLastSevenCompletionDays(
        completedDateSignature ? completedDateSignature.split(',') : [],
      ),
    }).catch((error: unknown) => {
      console.error('Unable to update streak widget:', error);
    });
  }, [completedDateSignature, streak.currentDays]);

  return (
    <AppDataContext.Provider
      value={{
        firebaseUser,
        authReady,
        notes,
        habits,
        tasks,
        subjects,
        assignments,
        events,
        completedDates: [...new Set(completedDates)].sort(),
        streak,
        reminders,
        loading,
        dataError: visibleError,
        saveNote,
        deleteNote,
        saveHabit,
        deleteHabit,
        setHabitCompletion,
        saveTask,
        deleteTask,
        setTaskCompletion,
        saveSubject,
        deleteSubject,
        saveAssignment,
        deleteAssignment,
        setAssignmentCompletion,
        saveEvent,
        saveReminders,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useAppData must be used inside AppDataProvider.');
  }
  return context;
}
