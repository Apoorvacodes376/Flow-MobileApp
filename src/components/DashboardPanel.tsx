import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Plus,
  User,
  X,
} from 'lucide-react-native';
import { useAppData, type CalendarEvent } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { colors, radius, spacing } from '../theme';

type EventCategory = CalendarEvent['category'];
type CalendarFilter = 'All' | EventCategory;

type DashboardPanelProps = {
  visible: boolean;
  signOutMessage: string;
  onClose: () => void;
  onSignOut: () => void;
  standalone?: boolean;
};

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const filters: CalendarFilter[] = ['All', 'Study', 'Personal'];

function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
}

function formatEventDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export default function DashboardPanel({
  visible,
  signOutMessage,
  onClose,
  onSignOut,
  standalone = false,
}: DashboardPanelProps) {
  const { events, tasks, assignments, saveEvent, dataError } = useAppData();
  const showToast = useToast();
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const panelWidth = standalone ? screenWidth : screenWidth * 0.85;
  const [translateX] = useState(
    () => new Animated.Value(standalone ? 0 : panelWidth),
  );
  const [filter, setFilter] = useState<CalendarFilter>('All');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [displayMonth, setDisplayMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<EventCategory>('Study');
  const [eventError, setEventError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    const animation = Animated.timing(translateX, {
      toValue: visible ? 0 : panelWidth,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [panelWidth, translateX, visible]);

  const todayKey = getDateKey(new Date());
  const selectedDateKey = selectedDate ? getDateKey(selectedDate) : todayKey;
  const selectedDateFilterKey = selectedDate ? getDateKey(selectedDate) : null;
  const calendarItems = [
    ...tasks.flatMap((task) =>
      task.dueDate
        ? [
            {
              id: `task-${task.id}`,
              title: task.title,
              date: getDateKey(task.dueDate),
              category: 'Personal' as const,
              completed: task.completed,
            },
          ]
        : [],
    ),
    ...assignments.map((assignment) => ({
      id: `assignment-${assignment.id}`,
      title: assignment.title,
      date: getDateKey(assignment.dueDate),
      category: 'Study' as const,
      completed: assignment.completed,
    })),
    ...events.map((event) => ({
      id: `event-${event.id}`,
      title: event.title,
      date: event.date,
      category: event.category,
      completed: false,
    })),
  ];
  const filteredCalendarItems = calendarItems.filter(
    (item) => filter === 'All' || item.category === filter,
  );
  const upcomingItems = filteredCalendarItems
    .filter(
      (item) =>
        !item.completed &&
        (selectedDateFilterKey === null ||
          item.date === selectedDateFilterKey),
    )
    .sort((first, second) => first.date.localeCompare(second.date));
  const monthStart = new Date(
    displayMonth.getFullYear(),
    displayMonth.getMonth(),
    1,
  );
  const daysInMonth = new Date(
    displayMonth.getFullYear(),
    displayMonth.getMonth() + 1,
    0,
  ).getDate();
  const firstDayOffset = (monthStart.getDay() + 6) % 7;
  const calendarCells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstDayOffset + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });

  const changeMonth = (amount: number) => {
    setDisplayMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + amount, 1),
    );
  };

  const handleSaveEvent = () => {
    const title = eventTitle.trim();
    if (submittingRef.current) return;
    if (!title) {
      setEventError('Enter an event name.');
      return;
    }

    setEventError('');
    submittingRef.current = true;
    setIsSubmitting(true);
    const request = saveEvent({
      title,
      category: eventCategory,
      date: selectedDateKey,
    });
    setIsAddingEvent(false);
    setEventTitle('');
    setEventCategory('Study');
    showToast('Event added');
    void request
      .catch((error: unknown) => {
        setEventError(
          error instanceof Error ? error.message : 'Unable to save this event.',
        );
      })
      .finally(() => {
        submittingRef.current = false;
        setIsSubmitting(false);
      });
  };

  const closeAddEvent = () => {
    setEventTitle('');
    setEventError('');
    setIsAddingEvent(false);
  };

  const dismissPanel = () => {
    closeAddEvent();
    onClose();
  };

  return (
    <View
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      pointerEvents={visible ? 'auto' : 'none'}
      style={styles.overlayLayer}
    >
      {!standalone && (
        <Pressable
          accessibilityLabel="Close dashboard"
          accessibilityRole="button"
          onPress={dismissPanel}
          style={[styles.scrim, { opacity: visible ? 1 : 0 }]}
        />
      )}
      <Animated.View
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        pointerEvents={visible ? 'auto' : 'none'}
        style={[
          styles.panel,
          standalone && styles.standalonePanel,
          {
            paddingBottom: insets.bottom + spacing.md,
            paddingTop: insets.top + (standalone ? spacing.md : 48),
            transform: [{ translateX }],
            width: panelWidth,
          },
        ]}
      >
        <ScrollView
          contentContainerStyle={styles.panelContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>
              {standalone ? 'Calendar' : 'Dashboard'}
            </Text>
            <Pressable
              accessibilityLabel={standalone ? 'Back' : 'Close dashboard'}
              accessibilityRole="button"
              onPress={dismissPanel}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
            >
              {standalone ? (
                <ChevronLeft color={colors.accent} size={24} />
              ) : (
                <X color={colors.textSecondary} size={24} />
              )}
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>Calendar</Text>
          <View style={styles.filters}>
            {filters.map((item) => {
              const active = item === filter;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  key={item}
                  onPress={() => setFilter(item)}
                  style={({ pressed }) => [
                    styles.filterButton,
                    active ? styles.filterActive : styles.filterInactive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active ? styles.filterTextActive : styles.filterTextInactive,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.calendar}>
            <View style={styles.monthHeader}>
              <Pressable
                accessibilityLabel="Previous month"
                accessibilityRole="button"
                onPress={() => changeMonth(-1)}
                style={({ pressed }) => [styles.monthButton, pressed && styles.pressed]}
              >
                <ChevronLeft color={colors.accent} size={20} />
              </Pressable>
              <Text style={styles.monthTitle}>{formatMonth(displayMonth)}</Text>
              <Pressable
                accessibilityLabel="Next month"
                accessibilityRole="button"
                onPress={() => changeMonth(1)}
                style={({ pressed }) => [styles.monthButton, pressed && styles.pressed]}
              >
                <ChevronRight color={colors.accent} size={20} />
              </Pressable>
            </View>
            {dataError || eventError ? (
              <Text style={styles.eventError}>{eventError || dataError}</Text>
            ) : null}

            <View style={styles.weekdayRow}>
              {weekDays.map((day) => (
                <Text key={day} style={styles.weekday}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.dateGrid}>
              {calendarCells.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={styles.dateCell} />;
                }

                const date = new Date(
                  displayMonth.getFullYear(),
                  displayMonth.getMonth(),
                  day,
                );
                const dateKey = getDateKey(date);
                const isToday = dateKey === todayKey;
                const isSelected =
                  selectedDate !== null && dateKey === selectedDateKey;
                const dateCategories = new Set(
                  filteredCalendarItems
                    .filter((item) => item.date === dateKey)
                    .map((item) => item.category),
                );
                const dateDots: EventCategory[] =
                  filter === 'All'
                    ? (['Study', 'Personal'] as const).filter((category) =>
                        dateCategories.has(category),
                      )
                    : dateCategories.has(filter)
                      ? [filter]
                      : [];

                return (
                  <Pressable
                    accessibilityLabel={`${date.toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}${isToday ? ', today' : ''}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    key={dateKey}
                    onPress={() => setSelectedDate(date)}
                    style={({ pressed }) => [
                      styles.dateCell,
                      pressed && styles.datePressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.dateCircle,
                        isToday && !isSelected && styles.todayCircle,
                        isSelected && styles.selectedCircle,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dateNumber,
                          isToday && !isSelected && styles.todayNumber,
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                    <View style={styles.eventDots}>
                      {dateDots.map((category) => (
                        <View
                          key={category}
                          style={[
                            styles.eventDot,
                            category === 'Personal' && styles.personalEventDot,
                          ]}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.upcomingHeader}>
            <View style={styles.upcomingTitleRow}>
              <Text style={styles.sectionLabel}>Upcoming</Text>
              {selectedDate !== null ? (
                <Pressable
                  accessibilityLabel="Clear date filter"
                  accessibilityRole="button"
                  onPress={() => setSelectedDate(null)}
                  style={styles.clearDateFilter}
                >
                  <Text style={styles.clearDateFilterText}>x</Text>
                </Pressable>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel="Add event"
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => {
                setEventCategory(filter === 'All' ? 'Study' : filter);
                setIsAddingEvent((current) => !current);
                setEventError('');
              }}
              style={({ pressed }) => [
                styles.addButton,
                pressed && styles.pressed,
                isSubmitting && styles.submittingButton,
              ]}
            >
              <Plus color={colors.accent} size={20} />
            </Pressable>
          </View>

          {isAddingEvent && (
            <View style={styles.addEventForm}>
              <TextInput
                accessibilityLabel="Event name"
                onChangeText={setEventTitle}
                placeholder="Event name"
                placeholderTextColor={colors.textSecondary}
                style={styles.eventInput}
                value={eventTitle}
              />
              <View style={styles.eventCategoryRow}>
                {(['Study', 'Personal'] as const).map((category) => {
                  const active = category === eventCategory;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      key={category}
                      onPress={() => setEventCategory(category)}
                      style={[
                        styles.eventCategory,
                        active && styles.eventCategoryActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.eventCategoryText,
                          active && styles.eventCategoryTextActive,
                        ]}
                      >
                        {category}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.addEventActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmitting}
                  onPress={() => void handleSaveEvent()}
                  style={({ pressed }) => [
                    styles.saveEventButton,
                    pressed && styles.pressed,
                    isSubmitting && styles.submittingButton,
                  ]}
                >
                  <Text style={styles.saveEventText}>Add event</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={closeAddEvent}
                  style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}

          {upcomingItems.length === 0 ? (
            <Text style={styles.emptyState}>
              {selectedDate !== null
                ? 'Nothing due on this day.'
                : 'No upcoming items.'}
            </Text>
          ) : (
            <View style={styles.eventList}>
              {upcomingItems.map((item) => {
                const EventIcon = item.category === 'Study' ? BookOpen : User;
                const overdue = item.date < todayKey;
                return (
                  <View key={item.id} style={styles.eventRow}>
                    <View style={styles.eventBar} />
                    <EventIcon
                      color={
                        item.category === 'Study'
                          ? colors.accent
                          : colors.textSecondary
                      }
                      size={16}
                    />
                    <View style={styles.eventCopy}>
                      <Text style={styles.eventTitle}>{item.title}</Text>
                      <Text
                        style={[
                          styles.eventSubtitle,
                          overdue && styles.overdueEventSubtitle,
                        ]}
                      >
                        Due {formatEventDate(item.date)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {!standalone && (
            <View style={styles.panelFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={onSignOut}
                style={({ pressed }) => [
                  styles.signOutButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.signOutText}>Sign out</Text>
              </Pressable>
              {signOutMessage.length > 0 && (
                <Text accessibilityLiveRegion="polite" style={styles.signOutError}>
                  {signOutMessage}
                </Text>
              )}
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    zIndex: 10,
    ...StyleSheet.absoluteFill,
  },
  scrim: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    ...StyleSheet.absoluteFill,
  },
  panel: {
    backgroundColor: colors.surface,
    borderLeftColor: colors.accent,
    borderLeftWidth: 1,
    bottom: 0,
    elevation: 12,
    position: 'absolute',
    right: 0,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    top: 0,
  },
  standalonePanel: {
    borderLeftWidth: 0,
  },
  panelContent: {
    paddingBottom: spacing.md,
    paddingHorizontal: 20,
  },
  panelHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  panelTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 20,
    letterSpacing: 0.3,
  },
  closeButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  filterButton: {
    alignItems: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    flex: 1,
    height: 36,
    justifyContent: 'center',
  },
  filterActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  filterInactive: {
    backgroundColor: 'transparent',
    borderColor: colors.accent,
  },
  filterText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  filterTextActive: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
  },
  filterTextInactive: {
    color: colors.accent,
  },
  calendar: {
    backgroundColor: colors.background,
    borderRadius: radius.card,
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  monthHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  monthButton: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  monthTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 16,
    letterSpacing: 0.3,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  weekday: {
    color: colors.textSecondary,
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'center',
  },
  dateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dateCell: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'flex-start',
    paddingTop: 2,
    width: '14.2857%',
  },
  datePressed: {
    opacity: 0.75,
  },
  dateCircle: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: 16,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  todayCircle: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  selectedCircle: {
    borderColor: colors.accent,
  },
  dateNumber: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  todayNumber: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
  },
  eventDot: {
    backgroundColor: colors.accent,
    borderRadius: 2,
    height: 4,
    marginTop: 2,
    width: 4,
  },
  personalEventDot: {
    backgroundColor: colors.textSecondary,
  },
  eventDots: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    height: 4,
    marginTop: 2,
  },
  upcomingTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  clearDateFilter: {
    alignItems: 'center',
    backgroundColor: colors.border,
    borderRadius: radius.chip,
    height: 20,
    justifyContent: 'center',
    marginBottom: spacing.xs,
    width: 20,
  },
  clearDateFilterText: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  upcomingHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  addButton: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    marginBottom: spacing.xs,
    width: 32,
  },
  addEventForm: {
    backgroundColor: colors.background,
    borderRadius: radius.control,
    marginBottom: spacing.sm,
    padding: spacing.sm,
  },
  eventInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    height: 44,
    paddingHorizontal: spacing.sm,
  },
  eventCategoryRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  eventCategory: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.chip,
    borderWidth: 1,
    flex: 1,
    height: 32,
    justifyContent: 'center',
  },
  eventCategoryActive: {
    backgroundColor: colors.accent,
  },
  eventCategoryText: {
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  eventCategoryTextActive: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
  },
  addEventActions: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  saveEventButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.control,
    flex: 1,
    height: 40,
    justifyContent: 'center',
  },
  submittingButton: {
    opacity: 0.5,
  },
  saveEventText: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  cancelButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: radius.control,
    borderWidth: 1,
    flex: 1,
    height: 40,
    justifyContent: 'center',
  },
  cancelText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  eventError: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: spacing.xs,
  },
  emptyState: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingVertical: spacing.md,
    textAlign: 'center',
  },
  eventList: {
    gap: spacing.xs,
  },
  eventRow: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 56,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  eventBar: {
    alignSelf: 'stretch',
    backgroundColor: colors.accent,
    borderRadius: 2,
    width: 3,
  },
  eventCopy: {
    flex: 1,
    marginLeft: spacing.xs,
  },
  eventTitle: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  eventSubtitle: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 2,
  },
  overdueEventSubtitle: {
    color: colors.destructive,
  },
  panelFooter: {
    marginTop: spacing.lg,
  },
  signOutButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: radius.control,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
  },
  signOutText: {
    color: colors.textSecondary,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  signOutError: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: spacing.xs,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
