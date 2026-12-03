import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle,
  ChevronLeft,
  Circle,
  FileText,
  House,
  Plus,
  Pencil,
  Trash2,
  Timer,
  User,
} from 'lucide-react-native';
import SwipeToDelete from '../components/SwipeToDelete';
import {
  useAppData,
  type StudyAssignment,
  type StudySubject,
} from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { colors, radius, spacing } from '../theme';

type ModalMode = 'subject' | 'assignment' | null;
type StudyTab = 'Home' | 'Study' | 'Personal' | 'Calendar';

const dateOffset = (days: number): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};

const dateText = (date: Date): string =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const dateInputText = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseDateInput = (value: string): Date | undefined => {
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

const isOverdue = (date: Date): boolean => date.getTime() < dateOffset(0).getTime();

export default function StudyScreen() {
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const {
    firebaseUser,
    authReady,
    notes,
    deleteNote,
    loading: dataLoading,
    dataError,
    subjects,
    assignments,
    saveSubject,
    deleteSubject,
    saveAssignment,
    deleteAssignment,
    setAssignmentCompletion,
  } = useAppData();
  const [showAllAssignments, setShowAllAssignments] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDetail, setFormDetail] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [editingAssignment, setEditingAssignment] =
    useState<StudyAssignment | null>(null);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [subjectEditMode, setSubjectEditMode] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjectNameDraft, setSubjectNameDraft] = useState('');
  const [confirmingSubjectId, setConfirmingSubjectId] = useState<string | null>(
    null,
  );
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
    setFormDetail('');
    setFormDueDate(mode === 'assignment' ? dateInputText(dateOffset(7)) : '');
    setEditingAssignment(null);
    setFormError('');
    setModalMode(mode);
  };

  const openAssignmentEditor = (assignment: StudyAssignment) => {
    setFormTitle(assignment.title);
    setFormDetail(assignment.subject);
    setFormDueDate(dateInputText(assignment.dueDate));
    setFormError('');
    setEditingAssignment(assignment);
    setModalMode('assignment');
  };

  const saveItem = () => {
    const title = formTitle.trim();
    const detail = formDetail.trim();
    if (!modalMode || submittingRef.current) return;

    if (modalMode === 'subject') {
      const attendance = Number(detail);
      if (!title || !detail || !Number.isFinite(attendance) || attendance < 0 || attendance > 100) {
        setFormError('Enter a subject name and an attendance percentage from 0 to 100.');
        return;
      }

      submittingRef.current = true;
      setIsSubmitting(true);
      setActionError('');
      const request = saveSubject({ name: title, attendance });
      setModalMode(null);
      setFormTitle('');
      setFormDetail('');
      setFormError('');
      showToast('Subject added');
      void request
        .catch((error: unknown) => {
          setActionError(
            error instanceof Error ? error.message : 'Unable to save this subject.',
          );
        })
        .finally(() => {
          submittingRef.current = false;
          setIsSubmitting(false);
        });
    } else if (modalMode === 'assignment') {
      if (!title || !detail) {
        setFormError('Enter an assignment title and subject.');
        return;
      }
      const dueDate = parseDateInput(formDueDate);
      if (!dueDate) {
        setFormError('Enter a valid deadline in YYYY-MM-DD format.');
        return;
      }

      submittingRef.current = true;
      setIsSubmitting(true);
      setActionError('');
      const request = saveAssignment({
        ...(editingAssignment ? { id: editingAssignment.id } : {}),
        title,
        subject: detail,
        dueDate,
        completed: editingAssignment?.completed ?? false,
      });
      setModalMode(null);
      setFormTitle('');
      setFormDetail('');
      setFormDueDate('');
      setFormError('');
      setEditingAssignment(null);
      setShowAllAssignments(true);
      showToast(editingAssignment ? 'Assignment updated' : 'Assignment added');
      void request
        .catch((error: unknown) => {
          setActionError(
            error instanceof Error
              ? error.message
              : 'Unable to save this assignment.',
          );
        })
        .finally(() => {
          submittingRef.current = false;
          setIsSubmitting(false);
        });
    }
  };

  const deleteOne = (id: string, type: 'subject' | 'assignment') => {
    setActionError('');
    if (type === 'subject') setConfirmingSubjectId(null);
    const request = type === 'subject' ? deleteSubject(id) : deleteAssignment(id);
    void request.catch((error: unknown) => {
      setActionError(
        error instanceof Error ? error.message : `Unable to delete this ${type}.`,
      );
    });
  };

  const startSubjectEdit = (subject: StudySubject) => {
    setEditingSubjectId(subject.id);
    setSubjectNameDraft(subject.name);
    setActionError('');
  };

  const saveSubjectName = (subject: StudySubject) => {
    const name = subjectNameDraft.trim();
    if (!name) {
      setActionError('Enter a subject name.');
      return;
    }
    if (submittingRef.current) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    setActionError('');
    const request = saveSubject({
      id: subject.id,
      name,
      attendance: subject.attendance,
    });
    setEditingSubjectId(null);
    setSubjectNameDraft('');
    showToast('Subject updated');
    void request
      .catch((error: unknown) => {
        setActionError(
          error instanceof Error ? error.message : 'Unable to update this subject.',
        );
      })
      .finally(() => {
        submittingRef.current = false;
        setIsSubmitting(false);
      });
  };

  const toggleAssignment = (assignment: StudyAssignment) => {
    setActionError('');
    void setAssignmentCompletion({
      ...assignment,
      completed: !assignment.completed,
    })
      .then(() =>
        showToast(
          assignment.completed
            ? 'Assignment marked incomplete'
            : 'Assignment marked complete',
        ),
      )
      .catch((error: unknown) => {
        setActionError(
          error instanceof Error ? error.message : 'Unable to update this assignment.',
        );
      });
  };

  if (!authReady || !firebaseUser) {
    return <View style={styles.screen} />;
  }

  const visibleAssignments = showAllAssignments ? assignments : assignments.slice(0, 3);

  const modalTitle =
    modalMode === 'assignment'
      ? editingAssignment
        ? 'Edit assignment'
        : 'Add assignment'
      : 'Add subject';
  const studyNotes = notes
    .filter((note) => note.workspace === 'Study')
    .sort((first, second) => Number(second.pinned) - Number(first.pinned));

  const tabItems: { title: StudyTab; Icon: typeof House }[] = [
    { title: 'Home', Icon: House },
    { title: 'Study', Icon: BookOpen },
    { title: 'Personal', Icon: User },
    { title: 'Calendar', Icon: CalendarDays },
  ];

  return (
    <Animated.View style={[styles.screen, { opacity: screenFade }]}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.xs, paddingBottom: 12 },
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
          <Text style={styles.headerTitle}>Study</Text>
          <Pressable
            accessibilityLabel="Add a subject"
            accessibilityRole="button"
            onPress={() => openModal('subject')}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Plus color={colors.accent} size={24} />
          </Pressable>
        </View>
        <View style={styles.headerDivider} />

        <View style={styles.section}>
          <View style={styles.attendanceHeadingRow}>
            <Text style={styles.sectionLabel}>Attendance</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSubjectEditMode((editing) => !editing);
                setEditingSubjectId(null);
                setSubjectNameDraft('');
              }}
              style={({ pressed }) => [styles.subjectEditButton, pressed && styles.pressed]}
            >
              {subjectEditMode ? (
                <Text style={styles.subjectEditText}>Done</Text>
              ) : (
                <>
                  <Pencil color={colors.accent} size={18} />
                  <Text style={styles.subjectEditText}>Edit</Text>
                </>
              )}
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.subjectRow}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {subjects.map((subject) => (
              <SwipeToDelete
                key={subject.id}
                confirming={confirmingSubjectId === subject.id}
                onDelete={() => deleteOne(subject.id, 'subject')}
                onCancelConfirm={() => setConfirmingSubjectId(null)}
                style={styles.subjectSwipeWrapper}
                confirmWidth={260}
              >
                  <View style={styles.subjectCard}>
                    <View style={styles.subjectTopRow}>
                      {editingSubjectId === subject.id ? (
                        <TextInput
                          accessibilityLabel="Edit subject name"
                          onChangeText={setSubjectNameDraft}
                          onSubmitEditing={() => saveSubjectName(subject)}
                          returnKeyType="done"
                          style={[styles.subjectName, styles.subjectNameInput]}
                          value={subjectNameDraft}
                        />
                      ) : (
                        <Pressable
                          accessibilityRole={subjectEditMode ? 'button' : undefined}
                          onPress={
                            subjectEditMode
                              ? () => startSubjectEdit(subject)
                              : undefined
                          }
                          style={styles.subjectNamePressable}
                        >
                          <Text numberOfLines={1} style={styles.subjectName}>
                            {subject.name}
                          </Text>
                        </Pressable>
                      )}
                      {subjectEditMode && editingSubjectId === subject.id ? (
                        <Pressable
                          accessibilityLabel="Save subject name"
                          accessibilityRole="button"
                          disabled={isSubmitting}
                          onPress={() => saveSubjectName(subject)}
                          style={[
                            styles.subjectIconButton,
                            isSubmitting && styles.submittingButton,
                          ]}
                        >
                          <Check color={colors.accent} size={18} />
                        </Pressable>
                      ) : subjectEditMode ? (
                        <Pressable
                          accessibilityLabel={`Delete ${subject.name}`}
                          accessibilityRole="button"
                          onPress={() => setConfirmingSubjectId(subject.id)}
                          style={styles.subjectIconButton}
                        >
                          <Trash2 color={colors.destructive} size={18} />
                        </Pressable>
                      ) : null}
                    </View>
                    <Text style={styles.attendancePercent}>{subject.attendance}%</Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${subject.attendance}%` },
                        ]}
                      />
                    </View>
                  </View>
              </SwipeToDelete>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => openModal('subject')}
              style={({ pressed }) => [
                styles.addSubjectCard,
                pressed && styles.pressed,
              ]}
            >
              <Plus color={colors.accent} size={22} />
              <Text style={styles.addSubjectLabel}>Add subject</Text>
            </Pressable>
          </ScrollView>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeadingRow}>
            <Text style={styles.sectionLabel}>Assignments</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAllAssignments((current) => !current)}
              hitSlop={8}
            >
              <Text style={styles.sectionAction}>
                {showAllAssignments ? 'Show less' : 'View all'}
              </Text>
            </Pressable>
          </View>
          {dataError || actionError ? (
            <Text style={styles.storageError}>{actionError || dataError}</Text>
          ) : null}
          <View style={styles.assignmentList}>
            {visibleAssignments.map((assignment) => {
              const ToggleIcon = assignment.completed ? CheckCircle : Circle;
              const overdue = !assignment.completed && isOverdue(assignment.dueDate);

              return (
                <SwipeToDelete
                  key={assignment.id}
                  onDelete={() => deleteOne(assignment.id, 'assignment')}
                  onEdit={() => openAssignmentEditor(assignment)}
                  style={styles.assignmentSwipeWrapper}
                >
                <Pressable
                  accessibilityLabel={`${assignment.completed ? 'Mark incomplete' : 'Complete'} ${assignment.title}`}
                  accessibilityRole="button"
                  onPress={() => toggleAssignment(assignment)}
                  style={({ pressed }) => [
                    styles.assignmentCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <ToggleIcon
                    color={colors.accent}
                    size={20}
                    style={styles.assignmentIcon}
                  />
                  <View style={styles.assignmentDetails}>
                    <Text
                      style={[
                        styles.assignmentTitle,
                        assignment.completed && styles.completedTitle,
                      ]}
                    >
                      {assignment.title}
                    </Text>
                    <View style={styles.assignmentMeta}>
                      <Text style={styles.subjectTag}>{assignment.subject}</Text>
                      <Text
                        style={[
                          styles.dueDate,
                          overdue && styles.overdueDate,
                        ]}
                      >
                        Due {dateText(assignment.dueDate)}
                      </Text>
                    </View>
                  </View>
                </Pressable>
                </SwipeToDelete>
              );
            })}
            {!dataLoading && visibleAssignments.length === 0 ? (
              <Text style={styles.emptyNotes}>No assignments yet.</Text>
            ) : null}
            <Pressable
              accessibilityLabel="Add an assignment"
              accessibilityRole="button"
              onPress={() => openModal('assignment')}
              style={({ pressed }) => [
                styles.assignmentCard,
                styles.addAssignmentCard,
                pressed && styles.pressed,
              ]}
            >
              <Plus color={colors.accent} size={20} style={styles.assignmentIcon} />
              <Text style={styles.addAssignmentText}>Add assignment...</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeadingRow}>
            <Text style={styles.sectionLabel}>Notes</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/note-editor',
                  params: { workspace: 'Study' },
                })
              }
              hitSlop={8}
            >
              <Text style={styles.sectionAction}>New note</Text>
            </Pressable>
          </View>
          <View style={styles.notesGrid}>
            {dataError ? <Text style={styles.storageError}>{dataError}</Text> : null}
            {studyNotes.map((note) => (
              <SwipeToDelete
                key={note.id}
                onDelete={() =>
                  void deleteNote(note.id).catch((error: unknown) =>
                    setActionError(
                      error instanceof Error
                        ? error.message
                        : 'Unable to delete this note.',
                    ),
                  )
                }
                style={styles.noteSwipeWrapper}
                confirmWidth={260}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/note-editor',
                      params: { workspace: 'Study', noteId: note.id },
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
            {!dataLoading && studyNotes.length === 0 && !dataError ? (
              <Text style={styles.emptyNotes}>
                {notes.length === 0 ? 'No notes yet. Create one to get started.' : 'No Study notes yet.'}
              </Text>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/focus-timer')}
          style={({ pressed }) => [styles.timerBanner, pressed && styles.pressed]}
        >
          <View style={styles.timerBannerLabel}>
            <Timer color={colors.accent} size={20} />
            <Text style={styles.timerBannerText}>Focus timer</Text>
          </View>
          <View style={styles.startButton}>
            <Text style={styles.startButtonText}>Start</Text>
          </View>
        </Pressable>
        <View style={styles.bottomNav}>
          {tabItems.map(({ title, Icon }) => (
            <Pressable
              accessibilityLabel={title}
              accessibilityRole="tab"
              accessibilityState={{ selected: title === 'Study' }}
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
                color={title === 'Study' ? colors.accent : colors.textSecondary}
                size={24}
              />
              {title === 'Study' && <Text style={styles.navLabel}>Study</Text>}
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
                <TextInput
                  onChangeText={setFormTitle}
                  placeholder={
                    modalMode === 'subject'
                      ? 'Subject name'
                      : 'Assignment title'
                  }
                  placeholderTextColor={colors.textSecondary}
                  style={styles.input}
                  value={formTitle}
                />
                <TextInput
                  keyboardType={modalMode === 'subject' ? 'number-pad' : 'default'}
                  onChangeText={setFormDetail}
                  placeholder={
                    modalMode === 'subject'
                      ? 'Attendance percentage'
                      : 'Subject'
                  }
                  placeholderTextColor={colors.textSecondary}
                  style={styles.input}
                  value={formDetail}
                />
                {modalMode === 'assignment' ? (
                  <>
                    <Text style={styles.deadlineLabel}>Deadline</Text>
                    <TextInput
                      accessibilityLabel="Deadline"
                      onChangeText={setFormDueDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textSecondary}
                      style={styles.input}
                      value={formDueDate}
                    />
                  </>
                ) : null}
                {formError ? <Text style={styles.formError}>{formError}</Text> : null}
                <View style={styles.modalActions}>
                  <Pressable
                    onPress={() => setModalMode(null)}
                    style={styles.cancelButton}
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityState={{ disabled: isSubmitting }}
                    disabled={isSubmitting}
                    onPress={saveItem}
                    style={[
                      styles.saveButton,
                      isSubmitting && styles.submittingButton,
                    ]}
                  >
                    <Text style={styles.saveText}>
                      {modalMode === 'assignment' && editingAssignment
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
  subjectRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  attendanceHeadingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  subjectEditButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    minHeight: 28,
  },
  subjectEditText: {
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  subjectSwipeWrapper: {
    borderRadius: radius.card,
    height: 90,
    width: 120,
  },
  subjectCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    elevation: 4,
    height: 90,
    justifyContent: 'space-between',
    overflow: 'hidden',
    padding: 10,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    width: 120,
  },
  subjectTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 20,
  },
  subjectNamePressable: {
    flex: 1,
    minWidth: 0,
  },
  subjectName: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 15,
    letterSpacing: 0.3,
  },
  subjectNameInput: {
    borderBottomColor: colors.accent,
    borderBottomWidth: 1,
    flex: 1,
    minWidth: 0,
    padding: 0,
  },
  subjectIconButton: {
    alignItems: 'center',
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  attendancePercent: {
    color: colors.accent,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 22,
    lineHeight: 26,
  },
  progressTrack: {
    backgroundColor: colors.border,
    borderRadius: 2,
    height: 3,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: colors.accent,
    borderRadius: 2,
    height: 3,
  },
  addSubjectCard: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.card,
    borderStyle: 'dashed',
    borderWidth: 1,
    height: 90,
    justifyContent: 'center',
    width: 120,
  },
  addSubjectLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 4,
  },
  sectionHeadingRow: {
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
  assignmentList: {
    gap: spacing.xs,
  },
  assignmentSwipeWrapper: {
    borderRadius: radius.card,
  },
  assignmentCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    elevation: 4,
    flexDirection: 'row',
    minHeight: 56,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  addAssignmentCard: {
    height: 56,
  },
  addAssignmentText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  assignmentIcon: {
    marginRight: spacing.xs,
  },
  assignmentDetails: {
    flex: 1,
  },
  assignmentTitle: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  completedTitle: {
    color: colors.textSecondary,
    textDecorationLine: 'line-through',
  },
  assignmentMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: 6,
  },
  subjectTag: {
    backgroundColor: colors.border,
    borderRadius: radius.chip,
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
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
  emptyNotes: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingVertical: spacing.sm,
  },
  storageError: {
    color: colors.destructive,
    flexBasis: '100%',
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginBottom: spacing.xs,
  },
  footer: {
    backgroundColor: colors.surface,
  },
  timerBanner: {
    alignItems: 'center',
    borderTopColor: colors.accent,
    borderTopWidth: 1,
    flexDirection: 'row',
    height: 52,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  timerBannerLabel: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  timerBannerText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  startButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    minWidth: 64,
    paddingHorizontal: 12,
  },
  startButtonText: {
    color: '#000000',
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
  saveText: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
