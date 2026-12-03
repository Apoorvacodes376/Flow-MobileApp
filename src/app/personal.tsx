import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Activity,
  Brain,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle,
  ChevronLeft,
  Circle,
  ClipboardList,
  Droplets,
  Dumbbell,
  FileText,
  GraduationCap,
  House,
  Moon,
  PenLine,
  Plus,
  User,
} from 'lucide-react-native';
import SwipeToDelete from '../components/SwipeToDelete';
import {
  useAppData,
  type HabitKind,
  type PersonalHabit,
  type PersonalTask,
} from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { colors, radius, spacing } from '../theme';

type TaskFilter = 'All' | 'Today' | 'Upcoming';
type ModalMode = 'habit' | 'task' | null;
type PersonalTab = 'Home' | 'Study' | 'Personal' | 'Calendar';
type HabitPreset = {
  name: string;
  kind: HabitKind;
  Icon: typeof Dumbbell;
};

const habitPresets: HabitPreset[] = [
  { name: 'Gym', kind: 'gym', Icon: Dumbbell },
  { name: 'Water intake', kind: 'water', Icon: Droplets },
  { name: 'Reading', kind: 'reading', Icon: BookOpen },
  { name: 'Sleep', kind: 'sleep', Icon: Moon },
  { name: 'Meditation', kind: 'meditation', Icon: Brain },
  { name: 'Running', kind: 'running', Icon: Activity },
  { name: 'Journaling', kind: 'journaling', Icon: PenLine },
  { name: 'Study', kind: 'study', Icon: GraduationCap },
];

const dateOffset = (days: number): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};

const dateText = (date: Date): string =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const dateInputText = (date: Date | null): string => {
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseOptionalDate = (value: string): Date | null | undefined => {
  if (!value.trim()) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }
  date.setHours(0, 0, 0, 0);
  return date;
};

const sameDay = (first: Date, second: Date): boolean =>
  first.getFullYear() === second.getFullYear() &&
  first.getMonth() === second.getMonth() &&
  first.getDate() === second.getDate();

function HabitIcon({ kind, color }: { kind: HabitKind; color: string }) {
  if (kind === 'water') return <Droplets color={color} size={24} />;
  if (kind === 'reading') return <BookOpen color={color} size={24} />;
  if (kind === 'sleep') return <Moon color={color} size={24} />;
  if (kind === 'meditation') return <Brain color={color} size={24} />;
  if (kind === 'running') return <Activity color={color} size={24} />;
  if (kind === 'journaling') return <PenLine color={color} size={24} />;
  if (kind === 'study') return <GraduationCap color={color} size={24} />;
  return <Dumbbell color={color} size={24} />;
}

export default function PersonalScreen() {
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const {
    firebaseUser,
    authReady,
    notes,
    habits,
    tasks,
    reminders,
    loading: notesLoading,
    dataError,
    saveHabit,
    deleteHabit,
    setHabitCompletion,
    saveTask,
    deleteTask,
    setTaskCompletion,
    saveReminders,
    deleteNote,
  } = useAppData();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('All');
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [editingTask, setEditingTask] = useState<PersonalTask | null>(null);
  const [formKind, setFormKind] = useState<HabitKind>('movement');
  const [selectedHabitPreset, setSelectedHabitPreset] = useState<HabitPreset | null>(null);
  const [habitNameTouched, setHabitNameTouched] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [remindersVisible, setRemindersVisible] = useState(false);
  const [reminderDraft, setReminderDraft] = useState(reminders);
  const [screenFade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      router.replace('/auth');
      return;
    }

    const animation = Animated.timing(screenFade, {
      toValue: 1,
      duration: 300,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [authReady, firebaseUser, screenFade]);

  const openModal = (mode: Exclude<ModalMode, null>) => {
    setFormTitle('');
    setFormDueDate('');
    setEditingTask(null);
    setFormError('');
    setFormKind('movement');
    setSelectedHabitPreset(null);
    setHabitNameTouched(false);
    setModalMode(mode);
  };

  const openTaskEditor = (task: PersonalTask) => {
    setFormTitle(task.title);
    setFormDueDate(dateInputText(task.dueDate));
    setFormError('');
    setEditingTask(task);
    setModalMode('task');
  };

  const saveItem = () => {
    const enteredTitle = formTitle.trim();
    const title =
      enteredTitle ||
      (modalMode === 'habit' ? selectedHabitPreset?.name ?? '' : '');
    if (!modalMode || submittingRef.current) return;
    if (!title) {
      if (modalMode === 'habit') {
        setHabitNameTouched(true);
        setFormError('Please enter a habit name');
      } else {
        setFormError('Enter a task name.');
      }
      return;
    }

    if (modalMode === 'habit') {
      submittingRef.current = true;
      setIsSubmitting(true);
      setActionError('');
      const request = saveHabit({
        name: title,
        streak: 0,
        completedToday: false,
        kind: selectedHabitPreset?.kind ?? formKind,
      });
      setModalMode(null);
      setFormTitle('');
      setFormError('');
      setSelectedHabitPreset(null);
      setFormKind('movement');
      setHabitNameTouched(false);
      showToast('Habit added');
      void request
        .catch((error: unknown) => {
          setActionError(
            error instanceof Error ? error.message : 'Unable to save this habit.',
          );
        })
        .finally(() => {
          submittingRef.current = false;
          setIsSubmitting(false);
        });
    } else if (modalMode === 'task') {
      const dueDate = parseOptionalDate(formDueDate);
      if (dueDate === undefined) {
        setFormError('Enter a valid deadline in YYYY-MM-DD format.');
        return;
      }
      submittingRef.current = true;
      setIsSubmitting(true);
      setActionError('');
      const request = saveTask({
        ...(editingTask ? { id: editingTask.id } : {}),
        title,
        dueDate,
        completed: editingTask?.completed ?? false,
      });
      setModalMode(null);
      setFormTitle('');
      setFormDueDate('');
      setFormError('');
      setEditingTask(null);
      setTaskFilter('All');
      showToast(editingTask ? 'Task updated' : 'Task added');
      void request
        .catch((error: unknown) => {
          setActionError(
            error instanceof Error ? error.message : 'Unable to save this task.',
          );
        })
        .finally(() => {
          submittingRef.current = false;
          setIsSubmitting(false);
        });
    }
  };

  const toggleHabit = (habit: PersonalHabit) => {
    const completedToday = !habit.completedToday;
    setActionError('');
    void setHabitCompletion({
      ...habit,
      completedToday,
      streak: Math.max(0, habit.streak + (completedToday ? 1 : -1)),
    })
      .then(() =>
        showToast(
          completedToday ? 'Habit marked complete' : 'Habit marked incomplete',
        ),
      )
      .catch((error: unknown) => {
        setActionError(
          error instanceof Error ? error.message : 'Unable to update this habit.',
        );
      });
  };

  const toggleTask = (task: PersonalTask) => {
    setActionError('');
    void setTaskCompletion({ ...task, completed: !task.completed })
      .then(() =>
        showToast(task.completed ? 'Task marked incomplete' : 'Task marked complete'),
      )
      .catch((error: unknown) => {
        setActionError(
          error instanceof Error ? error.message : 'Unable to update this task.',
        );
      });
  };

  const deleteOne = (id: string, type: 'habit' | 'task' | 'note') => {
    setActionError('');
    const request =
      type === 'habit'
        ? deleteHabit(id)
        : type === 'task'
          ? deleteTask(id)
          : deleteNote(id);
    void request.catch((error: unknown) => {
      setActionError(
        error instanceof Error ? error.message : `Unable to delete this ${type}.`,
      );
    });
  };

  const openReminderSettings = () => {
    setReminderDraft(reminders);
    setActionError('');
    setRemindersVisible(true);
  };

  const saveReminderSettings = () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setActionError('');
    const request = saveReminders(reminderDraft);
    setRemindersVisible(false);
    showToast('Reminder settings saved');
    void request
      .catch((error: unknown) => {
      setActionError(
        error instanceof Error ? error.message : 'Unable to update reminders.',
      );
      })
      .finally(() => {
        submittingRef.current = false;
        setIsSubmitting(false);
      });
  };

  const today = dateOffset(0);
  const personalNotes = notes
    .filter((note) => note.workspace === 'Personal')
    .sort((first, second) => Number(second.pinned) - Number(first.pinned));
  const visibleTasks = tasks.filter((task) => {
    if (taskFilter === 'Today') {
      return task.dueDate !== null && sameDay(task.dueDate, today);
    }
    if (taskFilter === 'Upcoming') {
      return (
        !task.completed &&
        task.dueDate !== null &&
        task.dueDate.getTime() > today.getTime()
      );
    }
    return true;
  });
  const modalTitle =
    modalMode === 'task'
      ? editingTask
        ? 'Edit task'
        : 'Add task'
      : 'Add habit';
  const habitNameError =
    modalMode === 'habit' &&
    !selectedHabitPreset &&
    !formTitle.trim() &&
    habitNameTouched;
  const habitSaveDisabled =
    modalMode === 'habit' && !selectedHabitPreset && !formTitle.trim();
  const tabs: { title: PersonalTab; Icon: typeof House }[] = [
    { title: 'Home', Icon: House },
    { title: 'Study', Icon: BookOpen },
    { title: 'Personal', Icon: User },
    { title: 'Calendar', Icon: CalendarDays },
  ];

  if (!authReady || !firebaseUser) {
    return <View style={styles.screen} />;
  }

  return (
    <Animated.View style={[styles.screen, { opacity: screenFade }]}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.xs, paddingBottom: spacing.sm },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Back"
            accessibilityRole="button"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/home');
            }}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <ChevronLeft color={colors.accent} size={24} />
          </Pressable>
          <Text style={styles.headerTitle}>Personal</Text>
          <Pressable
            accessibilityLabel="New note"
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: '/note-editor',
                params: { workspace: 'Personal' },
              })
            }
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Plus color={colors.accent} size={24} />
          </Pressable>
        </View>
        <View style={styles.headerDivider} />

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Habits</Text>
          <ScrollView
            contentContainerStyle={styles.habitsRow}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {habits.map((habit) => {
              const iconColor = habit.completedToday
                ? colors.accent
                : colors.textSecondary;
              return (
                <SwipeToDelete
                  key={habit.id}
                  onDelete={() => deleteOne(habit.id, 'habit')}
                  style={styles.habitSwipeWrapper}
                  confirmWidth={260}
                >
                  <Pressable
                    accessibilityLabel={`${habit.name}, ${habit.streak} day streak${habit.completedToday ? ', completed today' : ''}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: habit.completedToday }}
                    onPress={() => toggleHabit(habit)}
                    style={({ pressed }) => [
                      styles.habitCard,
                      habit.completedToday
                        ? styles.habitCardComplete
                        : styles.habitCardIncomplete,
                      pressed && styles.pressed,
                    ]}
                  >
                    <HabitIcon kind={habit.kind} color={iconColor} />
                    <Text numberOfLines={1} style={styles.habitName}>
                      {habit.name}
                    </Text>
                    <Text style={styles.habitStreak}>
                      {habit.streak} day{habit.streak === 1 ? '' : 's'}
                    </Text>
                  </Pressable>
                </SwipeToDelete>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => openModal('habit')}
              style={({ pressed }) => [
                styles.addHabitCard,
                pressed && styles.pressed,
              ]}
            >
              <Plus color={colors.accent} size={22} />
              <Text style={styles.addHabitLabel}>Add habit</Text>
            </Pressable>
          </ScrollView>
        </View>

        <View style={styles.section}>
          <View style={styles.taskHeading}>
            <Text style={styles.sectionLabel}>Tasks</Text>
            <View style={styles.filters}>
              {(['All', 'Today', 'Upcoming'] as const).map((filter) => {
                const active = taskFilter === filter;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    key={filter}
                    onPress={() => setTaskFilter(filter)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      active && styles.filterChipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active && styles.filterTextActive,
                      ]}
                    >
                      {filter}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            {visibleTasks.map((task) => {
              const ToggleIcon = task.completed ? CheckCircle : Circle;
              const overdue =
                !task.completed &&
                task.dueDate !== null &&
                task.dueDate.getTime() < today.getTime();
              return (
                <SwipeToDelete
                  key={task.id}
                  onDelete={() => deleteOne(task.id, 'task')}
                  onEdit={() => openTaskEditor(task)}
                  style={styles.taskSwipeWrapper}
                >
                  <Pressable
                    accessibilityLabel={`${task.completed ? 'Mark incomplete' : 'Complete'} ${task.title}`}
                    accessibilityRole="button"
                    onPress={() => toggleTask(task)}
                    style={({ pressed }) => [
                      styles.taskRow,
                      styles.taskDivider,
                      pressed && styles.pressed,
                    ]}
                  >
                    <ToggleIcon
                      color={colors.accent}
                      size={20}
                      style={styles.taskIcon}
                    />
                    <View style={styles.taskDetails}>
                      <Text
                        style={[
                          styles.taskTitle,
                          task.completed && styles.taskTitleCompleted,
                        ]}
                      >
                        {task.title}
                      </Text>
                      {task.dueDate && !task.completed ? (
                        <View style={styles.taskMeta}>
                          <Text
                            style={[
                              styles.dueDate,
                              overdue && styles.overdueDate,
                            ]}
                          >
                            Due {dateText(task.dueDate)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                </SwipeToDelete>
              );
            })}
            {visibleTasks.length === 0 ? (
              <View style={styles.emptyTasks}>
              <ClipboardList color={colors.textSecondary} size={40} />
                <Text style={styles.emptyTasksText}>No tasks yet.</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityLabel="Add a task"
              accessibilityRole="button"
              onPress={() => openModal('task')}
              style={({ pressed }) => [
                styles.taskRow,
                styles.addTaskRow,
                pressed && styles.pressed,
              ]}
            >
              <Plus color={colors.accent} size={20} style={styles.taskIcon} />
              <Text style={styles.addTaskText}>Add a task...</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionLabel}>Notes</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/note-editor',
                  params: { workspace: 'Personal' },
                })
              }
              hitSlop={8}
            >
              <Text style={styles.sectionAction}>New note</Text>
            </Pressable>
          </View>
          {dataError || actionError ? (
            <Text style={styles.storageError}>{actionError || dataError}</Text>
          ) : null}
          {!notesLoading && personalNotes.length === 0 ? (
            <Text style={styles.emptyNotes}>
              No notes yet. Create one to keep ideas close.
            </Text>
          ) : null}
          <View style={styles.notesGrid}>
            {personalNotes.map((note) => (
              <SwipeToDelete
                key={note.id}
                onDelete={() => deleteOne(note.id, 'note')}
                style={styles.noteSwipeWrapper}
                confirmWidth={260}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/note-editor',
                      params: { workspace: 'Personal', noteId: note.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.noteCard,
                    { backgroundColor: note.color },
                    pressed && styles.pressed,
                  ]}
                >
                  <FileText color={colors.accent} size={18} />
                  <Text numberOfLines={1} style={styles.noteTitle}>
                    {note.title}
                  </Text>
                  <Text numberOfLines={2} style={styles.notePreview}>
                    {note.body}
                  </Text>
                  <Text style={styles.noteDate}>
                    {dateText(new Date(note.updatedAt))}
                  </Text>
                </Pressable>
              </SwipeToDelete>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <View style={styles.reminderBanner}>
          <View style={styles.reminderLabel}>
            <Bell color={colors.accent} size={20} />
            <Text style={styles.reminderText}>Reminders</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={openReminderSettings}
            style={({ pressed }) => [
              styles.manageButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.manageText}>Manage</Text>
          </Pressable>
        </View>
        <View style={styles.bottomNav}>
          {tabs.map(({ title, Icon }) => (
            <Pressable
              accessibilityLabel={title}
              accessibilityRole="tab"
              accessibilityState={{ selected: title === 'Personal' }}
              key={title}
              onPress={() => {
                if (title === 'Home') router.replace('/home');
                if (title === 'Study') router.replace('/study');
                if (title === 'Personal') router.replace('/personal');
                if (title === 'Calendar') router.push('/calendar');
              }}
              style={({ pressed }) => [
                styles.navItem,
                pressed && styles.pressed,
              ]}
            >
              <Icon
                color={
                  title === 'Personal' ? colors.accent : colors.textSecondary
                }
                size={24}
              />
              {title === 'Personal' && (
                <Text style={styles.navLabel}>Personal</Text>
              )}
            </Pressable>
          ))}
        </View>
      </View>

      <Modal
        animationType="fade"
        onRequestClose={() => setModalMode(null)}
        transparent
        visible={modalMode !== null}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessibilityLabel="Close dialog"
            accessibilityRole="button"
            onPress={() => setModalMode(null)}
            style={StyleSheet.absoluteFill}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            pointerEvents="box-none"
            style={[styles.modalContent, styles.bottomSheetContent]}
          >
          <View
            onStartShouldSetResponder={() => true}
            style={[styles.modalCard, styles.bottomSheetCard]}
          >
            <Text style={styles.modalTitle}>{modalTitle}</Text>
            <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {modalMode === 'habit' ? (
                  <>
                    <View style={styles.presetGrid}>
                      {habitPresets.map(({ name, kind, Icon }) => {
                        const selected = selectedHabitPreset?.name === name;
                        return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        key={name}
                        onPress={() => {
                          if (selected) {
                            setSelectedHabitPreset(null);
                            setFormKind('movement');
                            setFormTitle((current) =>
                              current === name ? '' : current,
                            );
                          } else {
                            setSelectedHabitPreset({ name, kind, Icon });
                            setFormKind(kind);
                            setFormTitle(name);
                            setHabitNameTouched(false);
                            setFormError('');
                          }
                        }}
                        style={({ pressed }) => [
                          styles.presetChip,
                          selected && styles.presetChipActive,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Icon color={colors.accent} size={16} />
                        <Text
                          style={[
                            styles.presetText,
                            selected && styles.presetTextActive,
                          ]}
                        >
                          {name}
                        </Text>
                      </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      onBlur={() => {
                        if (!selectedHabitPreset && !formTitle.trim()) {
                          setHabitNameTouched(true);
                        }
                      }}
                      onChangeText={(value) => {
                        setFormTitle(value);
                        setHabitNameTouched(true);
                        if (value.trim()) setFormError('');
                      }}
                      onSubmitEditing={() => setHabitNameTouched(true)}
                      placeholder="Habit name"
                      placeholderTextColor={colors.textSecondary}
                      returnKeyType="done"
                      style={styles.input}
                      value={formTitle}
                    />
                    {habitNameError ? (
                      <Text style={styles.formError}>Please enter a habit name</Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <TextInput
                      onChangeText={setFormTitle}
                      placeholder="Task title"
                      placeholderTextColor={colors.textSecondary}
                      style={styles.input}
                      value={formTitle}
                    />
                    <Text style={styles.deadlineLabel}>Deadline (optional)</Text>
                    <TextInput
                      accessibilityLabel="Deadline (optional)"
                      onChangeText={setFormDueDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textSecondary}
                      style={styles.input}
                      value={formDueDate}
                    />
                  </>
                )}
                {formError && !habitNameError ? (
                  <Text style={styles.formError}>{formError}</Text>
                ) : null}
                <View style={styles.modalActions}>
                  <Pressable
                    onPress={() => setModalMode(null)}
                    style={styles.cancelButton}
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityState={{
                      disabled: habitSaveDisabled || isSubmitting,
                    }}
                    disabled={habitSaveDisabled || isSubmitting}
                    onPress={saveItem}
                    style={[
                      styles.saveButton,
                      habitSaveDisabled && styles.saveButtonDisabled,
                      isSubmitting && styles.submittingButton,
                    ]}
                  >
                    <Text
                      style={[
                        styles.saveText,
                        habitSaveDisabled && styles.saveTextDisabled,
                      ]}
                    >
                      {modalMode === 'task' && editingTask
                        ? 'Save changes'
                        : 'Save'}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
          </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setRemindersVisible(false)}
        transparent
        visible={remindersVisible}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessibilityLabel="Close reminders"
            accessibilityRole="button"
            onPress={() => setRemindersVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <View
            onStartShouldSetResponder={() => true}
            style={styles.reminderModalContent}
          >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reminders</Text>
            <View style={styles.reminderSetting}>
              <Text style={styles.reminderSettingText}>Habit reminders</Text>
              <Switch
                onValueChange={(habitsEnabled) =>
                  setReminderDraft((current) => ({ ...current, habitsEnabled }))
                }
                thumbColor={
                  reminderDraft.habitsEnabled ? colors.accent : colors.textSecondary
                }
                trackColor={{ false: colors.border, true: colors.accentPressed }}
                value={reminderDraft.habitsEnabled}
              />
            </View>
            <View style={styles.reminderSetting}>
              <Text style={styles.reminderSettingText}>Task reminders</Text>
              <Switch
                onValueChange={(tasksEnabled) =>
                  setReminderDraft((current) => ({ ...current, tasksEnabled }))
                }
                thumbColor={
                  reminderDraft.tasksEnabled ? colors.accent : colors.textSecondary
                }
                trackColor={{ false: colors.border, true: colors.accentPressed }}
                value={reminderDraft.tasksEnabled}
              />
            </View>
            {actionError ? <Text style={styles.formError}>{actionError}</Text> : null}
            <Pressable
              disabled={isSubmitting}
              onPress={saveReminderSettings}
              style={[
                styles.saveButton,
                isSubmitting && styles.submittingButton,
              ]}
            >
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </View>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.md,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 48,
    justifyContent: 'space-between',
  },
  headerButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 22,
    letterSpacing: 0.3,
  },
  headerDivider: {
    backgroundColor: colors.accent,
    height: 1,
    marginTop: spacing.xs,
    opacity: 0.65,
  },
  section: {
    marginTop: spacing.md,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  habitsRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  habitSwipeWrapper: {
    borderRadius: radius.card,
    height: 110,
    width: 110,
  },
  habitCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    elevation: 4,
    height: 110,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    width: 110,
  },
  habitCardComplete: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  habitCardIncomplete: {
    borderColor: colors.border,
    borderWidth: 1,
  },
  habitName: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: spacing.xs,
  },
  habitStreak: {
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 4,
  },
  addHabitCard: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.card,
    borderStyle: 'dashed',
    borderWidth: 1,
    height: 110,
    justifyContent: 'center',
    width: 110,
  },
  addHabitLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 4,
  },
  taskHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  filters: {
    flexDirection: 'row',
    gap: 4,
  },
  filterChip: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: 16,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  filterChipActive: {
    backgroundColor: colors.accent,
  },
  filterText: {
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  filterTextActive: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
  },
  taskRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 56,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  taskSwipeWrapper: {
    width: '100%',
  },
  addTaskRow: {
    height: 56,
  },
  addTaskText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  taskDivider: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  taskIcon: {
    marginRight: spacing.xs,
  },
  taskDetails: {
    flex: 1,
  },
  taskTitle: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  taskTitleCompleted: {
    color: colors.textSecondary,
    textDecorationLine: 'line-through',
  },
  taskMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: 6,
  },
  deadlineLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  dueDate: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  overdueDate: {
    color: colors.destructive,
  },
  emptyTasks: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  emptyTasksText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  sectionHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  sectionAction: {
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  storageError: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginBottom: spacing.xs,
  },
  emptyNotes: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingVertical: spacing.sm,
  },
  notesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  noteSwipeWrapper: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 140,
  },
  noteCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    elevation: 4,
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 140,
    padding: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  noteTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 15,
    letterSpacing: 0.3,
    marginTop: spacing.xs,
  },
  notePreview: {
    color: colors.textSecondary,
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  noteDate: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    marginTop: spacing.xs,
  },
  footer: {
    backgroundColor: colors.surface,
  },
  reminderBanner: {
    alignItems: 'center',
    borderTopColor: colors.accent,
    borderTopWidth: 1,
    flexDirection: 'row',
    height: 52,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  reminderLabel: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  reminderText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  manageButton: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: 16,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  manageText: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  bottomNav: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    height: 56,
    justifyContent: 'space-around',
  },
  navItem: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  navLabel: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    marginTop: 2,
  },
  modalOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    flex: 1,
  },
  modalContent: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
  reminderModalContent: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.card,
    borderWidth: 1,
    maxHeight: '80%',
    padding: spacing.md,
    width: '100%',
  },
  modalTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 20,
    letterSpacing: 0.3,
    marginBottom: spacing.sm,
  },
  bottomSheetContent: {
    justifyContent: 'center',
    padding: spacing.md,
  },
  bottomSheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: spacing.lg,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    height: 48,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  presetChip: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  presetChipActive: {
    backgroundColor: colors.border,
    borderColor: colors.accent,
  },
  presetText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  presetTextActive: {
    color: colors.textPrimary,
  },
  formError: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginBottom: spacing.xs,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'flex-end',
    marginTop: spacing.xs,
  },
  cancelButton: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.control,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    minWidth: 88,
    paddingHorizontal: spacing.sm,
  },
  cancelText: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.control,
    height: 44,
    justifyContent: 'center',
    minWidth: 88,
    paddingHorizontal: spacing.sm,
  },
  submittingButton: {
    opacity: 0.5,
  },
  saveButtonDisabled: {
    backgroundColor: colors.border,
  },
  saveText: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  saveTextDisabled: {
    color: colors.textSecondary,
  },
  reminderSetting: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 56,
  },
  reminderSettingText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
