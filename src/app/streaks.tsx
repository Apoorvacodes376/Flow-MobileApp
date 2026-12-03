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
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Trophy,
} from 'lucide-react-native';
import { useAppData } from '../context/AppDataContext';
import { colors, radius, spacing } from '../theme';

type DayStatus = 'completed' | 'missed' | 'today' | 'future';

const startOfDay = (date: Date): Date => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const sameDay = (first: Date, second: Date): boolean =>
  first.getFullYear() === second.getFullYear() &&
  first.getMonth() === second.getMonth() &&
  first.getDate() === second.getDate();

const shiftDate = (date: Date, days: number): Date => {
  const result = startOfDay(date);
  result.setDate(result.getDate() + days);
  return result;
};

const dateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const dateStatus = (
  date: Date,
  today: Date,
  completedDates: string[],
): DayStatus => {
  const normalizedDate = startOfDay(date);
  const normalizedToday = startOfDay(today);
  if (sameDay(normalizedDate, normalizedToday)) return 'today';
  if (normalizedDate > normalizedToday) return 'future';
  return completedDates.includes(dateKey(date)) ? 'completed' : 'missed';
};

const getWeekDates = (today: Date): Date[] => {
  const mondayOffset = (today.getDay() + 6) % 7;
  const monday = shiftDate(today, -mondayOffset);
  return Array.from({ length: 7 }, (_, index) => shiftDate(monday, index));
};

export default function StreaksScreen() {
  const insets = useSafeAreaInsets();
  const { firebaseUser, authReady, streak, completedDates, dataError } =
    useAppData();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [screenFade] = useState(() => new Animated.Value(0));
  const today = new Date();
  const weekDates = getWeekDates(today);
  const monthDays = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const firstDayOffset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const monthLabel = month.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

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

  if (!authReady || !firebaseUser) {
    return <View style={styles.screen} />;
  }

  const changeMonth = (amount: number) => {
    setMonth((current) =>
      new Date(current.getFullYear(), current.getMonth() + amount, 1),
    );
  };

  return (
    <Animated.View style={[styles.screen, { opacity: screenFade }]}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.xs,
            paddingBottom: insets.bottom + spacing.md,
          },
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
          <Text style={styles.headerTitle}>Your streak</Text>
          <View style={styles.headerButton} />
        </View>

        <View style={styles.hero}>
          <Flame color={colors.accent} size={64} />
          <Text style={styles.streakCount}>{streak.currentDays}</Text>
          <Text style={styles.streakLabel}>day streak</Text>
          <Text style={styles.longestStreak}>
            Longest streak: {streak.longestDays} days
          </Text>
        </View>
        {dataError ? <Text style={styles.dataError}>{dataError}</Text> : null}

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>This week</Text>
          <ScrollView
            contentContainerStyle={styles.weekRow}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {weekDates.map((date) => {
              const status = dateStatus(date, today, completedDates);
              const isToday = sameDay(date, today);
              const isCompleted = status === 'completed' || (isToday && streak.todayCompleted);
              const DayIcon = isToday ? Flame : Check;
              return (
                <View
                  accessibilityLabel={`${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric' })}: ${isCompleted ? 'completed' : isToday ? 'today' : status}`}
                  key={date.toISOString()}
                  style={styles.weekDay}
                >
                  <Text style={styles.weekDayLabel}>
                    {date.toLocaleDateString('en-GB', { weekday: 'short' })}
                  </Text>
                  <View
                    style={[
                      styles.weekCircle,
                      isCompleted && styles.completedCircle,
                      status === 'missed' && styles.missedCircle,
                      status === 'today' &&
                        !isCompleted &&
                        styles.todayCircle,
                      status === 'future' && styles.futureCircle,
                    ]}
                  >
                    {isCompleted ? (
                      <DayIcon color="#000000" size={16} />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>This month</Text>
          <View style={styles.monthHeader}>
            <Pressable
              accessibilityLabel="Previous month"
              accessibilityRole="button"
              onPress={() => changeMonth(-1)}
              style={({ pressed }) => [
                styles.monthButton,
                pressed && styles.pressed,
              ]}
            >
              <ChevronLeft color={colors.accent} size={22} />
            </Pressable>
            <Text style={styles.monthTitle}>{monthLabel}</Text>
            <Pressable
              accessibilityLabel="Next month"
              accessibilityRole="button"
              onPress={() => changeMonth(1)}
              style={({ pressed }) => [
                styles.monthButton,
                pressed && styles.pressed,
              ]}
            >
              <ChevronRight color={colors.accent} size={22} />
            </Pressable>
          </View>
          <View style={styles.weekdayGrid}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <Text key={day} style={styles.monthWeekday}>
                {day}
              </Text>
            ))}
          </View>
          <View style={styles.monthGrid}>
            {Array.from({ length: firstDayOffset }, (_, index) => (
              <View key={`empty-${index}`} style={styles.monthCell} />
            ))}
            {Array.from({ length: monthDays }, (_, index) => {
              const date = new Date(
                month.getFullYear(),
                month.getMonth(),
                index + 1,
              );
              const status = dateStatus(date, today, completedDates);
              const isToday = sameDay(date, today);
              return (
                <View
                  accessibilityLabel={`${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}: ${status}`}
                  key={date.toISOString()}
                  style={styles.monthCell}
                >
                  <View
                    style={[
                      styles.monthDateCircle,
                      status === 'completed' && styles.monthCompleted,
                      status === 'missed' && styles.monthMissed,
                      isToday && styles.monthToday,
                    ]}
                  >
                    <Text
                      style={[
                        styles.monthDateText,
                        status === 'completed' && styles.monthCompletedText,
                        status === 'missed' && styles.monthMissedText,
                        isToday && styles.monthTodayText,
                      ]}
                    >
                      {index + 1}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.motivationCard}>
          <Trophy color={colors.accent} size={24} />
          <View style={styles.motivationCopy}>
            <Text style={styles.motivationTitle}>Keep it up</Text>
            <Text style={styles.motivationSubtitle}>
              You are in the top 10% of consistent users this week.
            </Text>
          </View>
        </View>
      </ScrollView>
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
  hero: {
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  streakCount: {
    color: colors.accent,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 56,
    letterSpacing: 0.3,
    lineHeight: 64,
    marginTop: spacing.xs,
  },
  streakLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    marginTop: 2,
  },
  longestStreak: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: spacing.xs,
  },
  dataError: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  section: {
    marginTop: spacing.sm,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  weekRow: {
    alignItems: 'center',
    gap: spacing.xs,
    justifyContent: 'center',
  },
  weekDay: {
    alignItems: 'center',
    width: 36,
  },
  weekDayLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginBottom: spacing.xs,
  },
  weekCircle: {
    alignItems: 'center',
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  completedCircle: {
    backgroundColor: colors.accent,
  },
  missedCircle: {
    backgroundColor: colors.border,
  },
  todayCircle: {
    backgroundColor: 'transparent',
    borderColor: colors.accent,
    borderWidth: 2,
  },
  futureCircle: {
    backgroundColor: colors.surface,
  },
  monthHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  monthButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  monthTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 16,
    letterSpacing: 0.3,
  },
  weekdayGrid: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  monthWeekday: {
    color: colors.textSecondary,
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'center',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: spacing.xs,
  },
  monthCell: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: '14.2857%',
  },
  monthDateCircle: {
    alignItems: 'center',
    borderRadius: 18,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  monthCompleted: {
    backgroundColor: colors.accent,
  },
  monthMissed: {
    backgroundColor: colors.border,
  },
  monthToday: {
    backgroundColor: 'transparent',
    borderColor: colors.accent,
    borderWidth: 2,
  },
  monthDateText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
  },
  monthCompletedText: {
    color: '#000000',
  },
  monthMissedText: {
    color: colors.textSecondary,
  },
  monthTodayText: {
    color: colors.accent,
  },
  motivationCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    elevation: 4,
    flexDirection: 'row',
    marginTop: spacing.md,
    padding: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  motivationCopy: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  motivationTitle: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 15,
    letterSpacing: 0.3,
  },
  motivationSubtitle: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
