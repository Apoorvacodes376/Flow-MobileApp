import { useEffect, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { signOut } from '@firebase/auth';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  FileText,
  Flame,
  House,
  Menu,
  Plus,
  Timer,
  User,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DashboardPanel from '../components/DashboardPanel';
import { auth } from '../auth/firebase';
import { useAppData } from '../context/AppDataContext';
import { useFocusTimer } from '../context/FocusTimerContext';
import { useToast } from '../context/ToastContext';
import { colors, radius, spacing } from '../theme';

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const workspaces = [
  {
    title: 'Study',
    subtitle: 'Attendance · Assignments · Notes',
    Icon: BookOpen,
  },
  {
    title: 'Personal',
    subtitle: 'Tasks · Habits · Notes',
    Icon: User,
  },
];

const quickActions = [
  { title: 'Add task', Icon: Plus },
  { title: 'New note', Icon: FileText },
  { title: 'Start timer', Icon: Timer },
  { title: 'Open calendar', Icon: Calendar },
];

const navigationTabs = [
  { title: 'Home', Icon: House, active: true },
  { title: 'Study', Icon: BookOpen, active: false },
  { title: 'Personal', Icon: User, active: false },
  { title: 'Calendar', Icon: CalendarDays, active: false },
];

const durationStorageKey = 'flow.focusTimer.durations.v1';

function getDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  });
}

function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function HomeScreen() {
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const { session, pauseSession, resumeSession, stopSession } = useFocusTimer();
  const [dashboardVisible, setDashboardVisible] = useState(false);
  const [signOutMessage, setSignOutMessage] = useState('');
  const [focusDuration, setFocusDuration] = useState(25);
  const [timerBorderOpacity] = useState(() => new Animated.Value(1));
  const [screenFade] = useState(() => new Animated.Value(0));
  const hasActiveTimer = session?.active === true;
  const { streak, completedDates, dataError, firebaseUser, authReady } =
    useAppData();
  const currentUser = firebaseUser;
  const displayName =
    currentUser?.displayName?.trim() ||
    currentUser?.email?.split('@')[0] ||
    'there';
  const today = new Date();
  const todayIndex = (today.getDay() + 6) % 7;
  const monday = new Date(today);
  monday.setDate(today.getDate() - todayIndex);
  monday.setHours(0, 0, 0, 0);
  const weekDates = weekDays.map((_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(durationStorageKey)
      .then((stored) => {
        if (!stored || !active) return;
        const parsed: unknown = JSON.parse(stored);
        if (
          typeof parsed !== 'object' ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          throw new Error('Saved timer durations have an invalid format.');
        }
        const focus = (parsed as Record<string, unknown>).focus;
        if (
          typeof focus !== 'number' ||
          !Number.isInteger(focus) ||
          focus < 1 ||
          focus > 180
        ) {
          throw new Error('Saved focus duration must be between 1 and 180 minutes.');
        }
        setFocusDuration(focus);
      })
      .catch(() => {
        if (active) showToast('Saved focus duration could not be loaded.');
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  useEffect(() => {
    if (!hasActiveTimer) {
      timerBorderOpacity.setValue(1);
      return undefined;
    }

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(timerBorderOpacity, {
          toValue: 0.5,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(timerBorderOpacity, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [hasActiveTimer, timerBorderOpacity]);

  useEffect(() => {
    if (!authReady) return;
    if (!currentUser) {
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
  }, [authReady, currentUser, screenFade]);

  const handleSignOut = async () => {
    if (!auth) {
      router.replace('/auth');
      return;
    }

    setSignOutMessage('');
    try {
      await signOut(auth);
      router.replace('/auth');
    } catch (error) {
      setSignOutMessage(
        error instanceof Error ? error.message : 'Unable to sign out. Try again.',
      );
    }
  };

  if (!currentUser) {
    return <View style={styles.screen} />;
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <Animated.View style={[styles.homeContent, { opacity: screenFade }]}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + spacing.md },
          ]}
          showsVerticalScrollIndicator={false}
          style={styles.homeScroll}
        >
        <View style={styles.topBar}>
          <Text numberOfLines={1} style={styles.greeting}>
            Good morning, {displayName}
          </Text>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityLabel="Notifications"
              accessibilityRole="button"
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
            >
              <Bell color={colors.accent} size={24} />
            </Pressable>
            <Pressable
              accessibilityLabel="Open dashboard"
              accessibilityRole="button"
              onPress={() => setDashboardVisible(true)}
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
            >
              <Menu color={colors.accent} size={24} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.date}>{getDisplayDate(today)}</Text>
        {notice && <Text style={styles.notice}>{notice}</Text>}
        {dataError ? <Text style={styles.notice}>{dataError}</Text> : null}

        <Pressable
          accessibilityLabel={`${streak.currentDays} day streak. View streak details`}
          accessibilityRole="button"
          onPress={() => router.push('/streaks')}
          style={({ pressed }) => [
            styles.streakCard,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.streakTitleRow}>
            <Flame color={colors.accent} size={28} />
            <Text style={styles.streakTitle}>
              {streak.currentDays} day streak
            </Text>
          </View>
          <View accessibilityLabel="This week's streak" style={styles.streakDays}>
            {weekDays.map((day, index) => {
              const isToday = index === todayIndex;
              const isComplete = completedDates.includes(getDateKey(weekDates[index]));

              return (
                <View
                  accessibilityLabel={`${day}: ${isToday ? 'today' : isComplete ? 'completed' : 'upcoming'}`}
                  key={day}
                  style={[
                    styles.streakDot,
                    isComplete && styles.streakDotComplete,
                    isToday && styles.streakDotToday,
                    !isToday && !isComplete && styles.streakDotUpcoming,
                  ]}
                />
              );
            })}
          </View>
          <Text style={styles.streakHint}>
            Keep going — don&apos;t break your streak
          </Text>
        </Pressable>

        <View style={styles.workspaceSection}>
          <Text style={styles.sectionLabel}>Your workspaces</Text>
          <View style={styles.workspaceRow}>
            {workspaces.map(({ title, subtitle, Icon }) => (
              <Pressable
                accessibilityRole="button"
                key={title}
                onPress={() => {
                  if (title === 'Home') router.replace('/home');
                  if (title === 'Study') router.push('/study');
                  if (title === 'Personal') router.push('/personal');
                  if (title === 'Calendar') router.push('/calendar');
                }}
                style={({ pressed }) => [
                  styles.workspaceCard,
                  pressed && styles.pressed,
                ]}
              >
                <Icon color={colors.accent} size={24} />
                <Text style={styles.workspaceTitle}>{title}</Text>
                <Text style={styles.workspaceSubtitle}>{subtitle}</Text>
                <ArrowRight
                  color={colors.accent}
                  size={20}
                  style={styles.workspaceArrow}
                />
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.focusTimerCard}>
          {hasActiveTimer && session ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.focusTimerActiveBorder,
                { opacity: timerBorderOpacity },
              ]}
            />
          ) : null}
          <View style={styles.focusTimerCopy}>
            <View style={styles.focusTimerLabelRow}>
              <Timer color={colors.accent} size={20} />
              <Text style={styles.focusTimerLabel}>Focus timer</Text>
            </View>
            <Text style={styles.focusTimerValue}>
              {hasActiveTimer && session
                ? `${String(Math.floor(session.remainingSeconds / 60)).padStart(2, '0')}:${String(session.remainingSeconds % 60).padStart(2, '0')} remaining`
                : `${focusDuration} min focus`}
            </Text>
            {hasActiveTimer && session ? (
              <View style={styles.focusTimerProgressTrack}>
                <View
                  style={[
                    styles.focusTimerProgressFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.max(
                          0,
                          (session.remainingSeconds / session.sessionLength) *
                            100,
                        ),
                      )}%`,
                    },
                  ]}
                />
              </View>
            ) : null}
          </View>
          {hasActiveTimer && session ? (
            <View style={styles.focusTimerControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={session.isRunning ? 'Pause timer' : 'Resume timer'}
                onPress={() =>
                  session.isRunning ? pauseSession() : resumeSession()
                }
                style={({ pressed }) => [
                  styles.focusTimerSecondaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.focusTimerSecondaryText}>
                  {session.isRunning ? 'Pause' : 'Resume'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Stop timer"
                onPress={stopSession}
                style={({ pressed }) => [
                  styles.focusTimerStopButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.focusTimerStopText}>Stop</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/focus-timer')}
              style={({ pressed }) => [
                styles.focusTimerStartButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.focusTimerStartText}>Start</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          contentContainerStyle={styles.quickActions}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.quickActionsScroll}
        >
          {quickActions.map(({ title, Icon }) => (
            <Pressable
              accessibilityRole="button"
              key={title}
              onPress={() => {
                if (title === 'Add task') router.push('/personal');
                if (title === 'New note') {
                  router.push({
                    pathname: '/note-editor',
                    params: { workspace: 'Personal' },
                  });
                }
                if (title === 'Start timer') router.push('/focus-timer');
                if (title === 'Open calendar') setDashboardVisible(true);
              }}
              style={({ pressed }) => [
                styles.quickAction,
                pressed && styles.pressed,
              ]}
            >
              <Icon color={colors.accent} size={16} />
              <Text style={styles.quickActionText}>{title}</Text>
            </Pressable>
          ))}
        </ScrollView>
        </ScrollView>

        <View style={[styles.bottomNav, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          {navigationTabs.map(({ title, Icon, active }) => (
            <Pressable
              accessibilityLabel={title}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              key={title}
              onPress={() => {
                if (title === 'Study') router.push('/study');
                if (title === 'Personal') router.push('/personal');
              }}
              style={({ pressed }) => [
                styles.navItem,
                pressed && styles.pressed,
              ]}
            >
              <Icon
                color={active ? colors.accent : colors.textSecondary}
                size={24}
              />
              {active && <Text style={styles.navLabel}>{title}</Text>}
            </Pressable>
          ))}
        </View>
      </Animated.View>

      <DashboardPanel
        onClose={() => setDashboardVisible(false)}
        onSignOut={() => void handleSignOut()}
        signOutMessage={signOutMessage}
        visible={dashboardVisible}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  homeContent: {
    flex: 1,
  },
  homeScroll: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  greeting: {
    color: colors.textPrimary,
    flex: 1,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 20,
    letterSpacing: 0.3,
    marginRight: spacing.xs,
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  headerButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  date: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: spacing.xs,
  },
  notice: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: spacing.xs,
  },
  streakCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    marginTop: spacing.md,
    padding: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  streakTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  streakTitle: {
    color: colors.accent,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 18,
    letterSpacing: 0.3,
    marginLeft: spacing.xs,
  },
  streakDays: {
    flexDirection: 'row',
    gap: 6,
    marginTop: spacing.sm,
  },
  streakDot: {
    borderRadius: 14,
    height: 28,
    width: 28,
  },
  streakDotComplete: {
    backgroundColor: colors.accent,
  },
  streakDotToday: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  streakDotUpcoming: {
    backgroundColor: colors.border,
  },
  streakHint: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: spacing.xs,
  },
  workspaceSection: {
    marginTop: spacing.md,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginBottom: 12,
  },
  workspaceRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  workspaceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    flex: 1,
    height: 160,
    overflow: 'hidden',
    padding: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  workspaceTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 17,
    letterSpacing: 0.3,
    marginTop: 12,
  },
  workspaceSubtitle: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 15,
    marginTop: spacing.xs,
    paddingRight: spacing.xs,
  },
  workspaceArrow: {
    bottom: spacing.sm,
    position: 'absolute',
    right: spacing.sm,
  },
  focusTimerCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 18,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  focusTimerActiveBorder: {
    backgroundColor: colors.accent,
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
    width: 3,
  },
  focusTimerCopy: {
    flex: 1,
    minWidth: 0,
  },
  focusTimerLabelRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  focusTimerLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  focusTimerValue: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 18,
    letterSpacing: 0.3,
    marginTop: spacing.xs,
  },
  focusTimerProgressTrack: {
    backgroundColor: colors.border,
    borderRadius: 2,
    height: 3,
    marginTop: spacing.xs,
    overflow: 'hidden',
    width: '100%',
  },
  focusTimerProgressFill: {
    backgroundColor: colors.accent,
    borderRadius: 2,
    height: 3,
  },
  focusTimerStartButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.control,
    height: 36,
    justifyContent: 'center',
    marginLeft: spacing.sm,
    width: 80,
  },
  focusTimerStartText: {
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  focusTimerControls: {
    gap: spacing.xs,
    marginLeft: spacing.sm,
  },
  focusTimerSecondaryButton: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.control,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    minWidth: 72,
    paddingHorizontal: spacing.xs,
  },
  focusTimerSecondaryText: {
    color: colors.accent,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  focusTimerStopButton: {
    alignItems: 'center',
    borderColor: colors.destructive,
    borderRadius: radius.control,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    minWidth: 72,
    paddingHorizontal: spacing.xs,
  },
  focusTimerStopText: {
    color: colors.destructive,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  quickActionsScroll: {
    marginHorizontal: -spacing.md,
    marginTop: spacing.md,
  },
  quickActions: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  quickAction: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.control,
    borderWidth: 1,
    flexDirection: 'row',
    height: 36,
    paddingHorizontal: 12,
  },
  quickActionText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginLeft: spacing.xs,
  },
  bottomNav: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: spacing.xs,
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
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
