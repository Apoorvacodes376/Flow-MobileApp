import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle } from 'react-native-svg';
import {
  BellRing,
  Check,
  ChevronLeft,
  Pencil,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react-native';
import { useAppData } from '../context/AppDataContext';
import { useFocusTimer } from '../context/FocusTimerContext';
import { useToast } from '../context/ToastContext';
import { colors, spacing } from '../theme';

type SessionPhase = 'focus' | 'short' | 'long';
type DurationKey = SessionPhase;
type Durations = Record<DurationKey, number>;

const initialDurations: Durations = {
  focus: 25,
  short: 5,
  long: 15,
};
const durationStorageKey = 'flow.focusTimer.durations.v1';
const ringSize = 280;
const ringStroke = 8;
const ringRadius = (ringSize - ringStroke) / 2;
const ringCircumference = 2 * Math.PI * ringRadius;

const phaseLabels: Record<SessionPhase, string> = {
  focus: 'Focus session',
  short: 'Short break',
  long: 'Long break',
};

const formatTime = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
};

function parseDurations(value: string | null): Durations {
  if (value === null) return initialDurations;
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Saved timer durations have an invalid format.');
  }

  const values = parsed as Record<string, unknown>;
  const result = { ...initialDurations };
  for (const key of Object.keys(initialDurations) as DurationKey[]) {
    const saved = values[key];
    if (saved === undefined) continue;
    if (
      typeof saved !== 'number' ||
      !Number.isInteger(saved) ||
      saved < 1 ||
      saved > 180
    ) {
      throw new Error('Saved timer durations must be between 1 and 180 minutes.');
    }
    result[key] = saved;
  }
  return result;
}

export default function FocusTimerScreen() {
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const { firebaseUser, authReady } = useAppData();
  const {
    session: sharedSession,
    setDurations: setSharedDurations,
    startSession,
    setPhase: setSharedPhase,
    pauseSession,
    resumeSession,
    stopSession,
    updateSessionDuration,
  } = useFocusTimer();
  const [phase, setPhase] = useState<SessionPhase>('focus');
  const [durations, setDurations] = useState<Durations>(initialDurations);
  const [remainingSeconds, setRemainingSeconds] = useState(
    initialDurations.focus * 60,
  );
  const [sessionLength, setSessionLength] = useState(
    initialDurations.focus * 60,
  );
  const [completedSessions, setCompletedSessions] = useState(0);
  const [showBell, setShowBell] = useState(false);
  const [durationsLoaded, setDurationsLoaded] = useState(false);
  const [editingDuration, setEditingDuration] = useState<DurationKey | null>(
    null,
  );
  const [durationInput, setDurationInput] = useState('');
  const [durationError, setDurationError] = useState('');
  const [screenFade] = useState(() => new Animated.Value(0));
  const finishTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCompletionVersion = useRef(
    sharedSession?.completionVersion ?? 0,
  );
  const isRunning = sharedSession?.active === true && sharedSession.isRunning;
  const visiblePhase = sharedSession?.phase ?? phase;
  const visibleRemainingSeconds =
    sharedSession?.remainingSeconds ?? remainingSeconds;
  const visibleSessionLength =
    sharedSession?.sessionLength ?? sessionLength;
  const visibleCompletedSessions =
    sharedSession?.completedSessions ?? completedSessions;
  const completionVersion = sharedSession?.completionVersion ?? 0;
  const ringProgress =
    visibleSessionLength > 0
      ? visibleRemainingSeconds / visibleSessionLength
      : 1;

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

  useEffect(() => {
    let active = true;
    const loadDurations = async () => {
      try {
        const saved = parseDurations(
          await AsyncStorage.getItem(durationStorageKey),
        );
        if (!active) return;
        const seconds = saved.focus * 60;
        setDurations(saved);
        setSharedDurations(saved);
        setRemainingSeconds(seconds);
        setSessionLength(seconds);
      } catch {
        if (active) {
          showToast('Saved timer durations could not be loaded.');
        }
      } finally {
        if (active) setDurationsLoaded(true);
      }
    };

    void loadDurations();
    return () => {
      active = false;
    };
  }, [setSharedDurations, showToast]);

  const setLocalSession = useCallback((nextPhase: SessionPhase, nextCount: number) => {
    const seconds = durations[nextPhase] * 60;
    setPhase(nextPhase);
    setCompletedSessions(nextCount);
    setRemainingSeconds(seconds);
    setSessionLength(seconds);
    setSharedPhase(nextPhase, seconds, nextCount);
  }, [durations, setSharedPhase]);

  const advanceSession = useCallback(() => {
    if (visiblePhase === 'focus') {
      const nextCount = visibleCompletedSessions + 1;
      if (nextCount === 4) {
        setLocalSession('long', 4);
      } else {
        setLocalSession('short', nextCount);
      }
      return;
    }

    if (visiblePhase === 'long') {
      setLocalSession('focus', 0);
      return;
    }

    setLocalSession('focus', visibleCompletedSessions);
  }, [setLocalSession, visibleCompletedSessions, visiblePhase]);

  useEffect(() => {
    if (completionVersion === 0) return;
    if (completionVersion <= lastCompletionVersion.current) return;
    lastCompletionVersion.current = completionVersion;
    setShowBell(true);
    finishTimeout.current = setTimeout(() => {
      setShowBell(false);
    }, 1100);
  }, [completionVersion]);

  useEffect(
    () => () => {
      if (finishTimeout.current) clearTimeout(finishTimeout.current);
    },
    [],
  );

  const startOrPause = () => {
    if (!durationsLoaded) return;
    if (isRunning) {
      pauseSession();
      return;
    }

    if (sharedSession?.active) {
      resumeSession();
      return;
    }
    const nextRemaining =
      visibleRemainingSeconds <= 0
        ? visibleSessionLength
        : visibleRemainingSeconds;
    lastCompletionVersion.current = completionVersion;
    setRemainingSeconds(nextRemaining);
    startSession(
      visiblePhase,
      nextRemaining,
      visibleSessionLength,
      visibleCompletedSessions,
    );
  };

  const resetTimer = () => {
    stopSession();
    setShowBell(false);
    if (finishTimeout.current) clearTimeout(finishTimeout.current);
    setRemainingSeconds(visibleSessionLength);
  };

  const skipSession = () => {
    if (!durationsLoaded) return;
    pauseSession();
    setShowBell(false);
    if (finishTimeout.current) clearTimeout(finishTimeout.current);
    advanceSession();
  };

  const openDurationEditor = (key: DurationKey) => {
    setEditingDuration(key);
    setDurationInput(String(durations[key]));
    setDurationError('');
  };

  const saveDuration = async () => {
    const minutes = Number(durationInput);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      setDurationError('Enter a duration between 1 and 180 minutes.');
      return;
    }

    const key = editingDuration;
    if (!key) return;
    const nextDurations = { ...durations, [key]: minutes };
    try {
      await AsyncStorage.setItem(
        durationStorageKey,
        JSON.stringify(nextDurations),
      );
    } catch {
      setDurationError('Unable to save this duration. Try again.');
      return;
    }
    const seconds = minutes * 60;
    setDurations(nextDurations);
    setSharedDurations(nextDurations);
    if (visiblePhase === key) {
      setRemainingSeconds(seconds);
      setSessionLength(seconds);
      if (sharedSession) updateSessionDuration(seconds);
    }
    setEditingDuration(null);
    setDurationError('');
    showToast('Focus duration updated');
  };

  if (!authReady || !firebaseUser) {
    return <View style={styles.screen} />;
  }

  const progressOffset = ringCircumference * (1 - ringProgress);
  const durationOptions: { key: DurationKey; label: string }[] = [
    { key: 'focus', label: `${durations.focus} min focus` },
    { key: 'short', label: `${durations.short} min break` },
    { key: 'long', label: `${durations.long} min long break` },
  ];

  return (
    <Animated.View style={[styles.screen, { opacity: screenFade }]}>
      <StatusBar style="light" />
      <View
        style={[
          styles.header,
          { height: 56 + insets.top, paddingTop: insets.top },
        ]}
      >
        <Pressable
          accessibilityLabel="Back to Study"
          accessibilityRole="button"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/study');
          }}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <ChevronLeft color={colors.accent} size={24} />
        </Pressable>
        <Text style={styles.headerTitle}>Focus timer</Text>
        <View style={styles.headerButton} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.md },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.timerSection}>
          <View style={styles.ringContainer}>
            <Svg height={ringSize} width={ringSize}>
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                fill="none"
                r={ringRadius}
                stroke={colors.border}
                strokeWidth={ringStroke}
              />
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                fill="none"
                r={ringRadius}
                rotation={-90}
                origin={`${ringSize / 2}, ${ringSize / 2}`}
                stroke={colors.accent}
                strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                strokeDashoffset={progressOffset}
                strokeLinecap="round"
                strokeWidth={ringStroke}
              />
            </Svg>
            <View style={styles.ringCenter}>
              <Text style={styles.timeText}>
                {formatTime(visibleRemainingSeconds)}
              </Text>
              <Text style={styles.phaseLabel}>{phaseLabels[visiblePhase]}</Text>
            </View>
          </View>

          <View
            accessibilityLabel={`${visibleCompletedSessions} completed focus sessions`}
            style={styles.sessionDots}
          >
            {[0, 1, 2, 3].map((index) => (
              <View
                accessibilityLabel={
                  index < visibleCompletedSessions
                    ? `Session ${index + 1} completed`
                    : index === visibleCompletedSessions &&
                        visibleCompletedSessions < 4
                      ? `Session ${index + 1} current`
                      : `Session ${index + 1} remaining`
                }
                key={index}
                style={[
                  styles.sessionDot,
                  index < visibleCompletedSessions && styles.completedDot,
                  index === visibleCompletedSessions &&
                    visibleCompletedSessions < 4 &&
                    styles.currentDot,
                ]}
              />
            ))}
          </View>

          <View style={styles.controls}>
            <Pressable
              accessibilityLabel="Reset timer"
              accessibilityRole="button"
              onPress={resetTimer}
              style={({ pressed }) => [
                styles.secondaryControl,
                pressed && styles.pressed,
              ]}
            >
              <RotateCcw color={colors.accent} size={20} />
            </Pressable>
            <Pressable
              accessibilityLabel={isRunning ? 'Pause timer' : 'Start timer'}
              accessibilityRole="button"
              disabled={!durationsLoaded}
              onPress={startOrPause}
              style={({ pressed }) => [
                styles.primaryControl,
                !durationsLoaded && styles.disabledControl,
                pressed && styles.pressed,
              ]}
            >
              {isRunning ? (
                <Pause color="#000000" fill="#000000" size={24} />
              ) : (
                <Play color="#000000" fill="#000000" size={24} />
              )}
            </Pressable>
            <Pressable
              accessibilityLabel="Skip to next session"
              accessibilityRole="button"
              onPress={skipSession}
              style={({ pressed }) => [
                styles.secondaryControl,
                pressed && styles.pressed,
              ]}
            >
              <SkipForward color={colors.accent} size={20} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.durationChips}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {durationOptions.map(({ key, label }) => (
              <View
                key={key}
                style={[
                  styles.durationChip,
                  editingDuration === key && styles.editingDurationChip,
                ]}
              >
                {editingDuration === key ? (
                  <>
                    <Text style={styles.durationEditLabel}>
                      {key === 'focus'
                        ? 'Focus'
                        : key === 'short'
                          ? 'Break'
                          : 'Long break'}
                    </Text>
                    <TextInput
                      accessibilityLabel={`${key} duration in minutes`}
                      autoFocus
                      keyboardType="number-pad"
                      onChangeText={setDurationInput}
                      onSubmitEditing={() => void saveDuration()}
                      selectTextOnFocus
                      style={styles.durationInput}
                      underlineColorAndroid="transparent"
                      value={durationInput}
                    />
                    <Text style={styles.durationEditLabel}>min</Text>
                    <Pressable
                      accessibilityLabel="Save duration"
                      accessibilityRole="button"
                      onPress={() => void saveDuration()}
                      style={({ pressed }) => [
                        styles.durationAction,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Check color={colors.accent} size={18} />
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={styles.durationChipText}>{label}</Text>
                    <Pressable
                      accessibilityLabel={`Edit ${key} duration`}
                      accessibilityRole="button"
                      disabled={!durationsLoaded}
                      onPress={() => openDurationEditor(key)}
                      style={({ pressed }) => [
                        styles.durationAction,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Pencil color={colors.accent} size={16} />
                    </Pressable>
                  </>
                )}
              </View>
            ))}
          </ScrollView>
          {durationError ? (
            <Text accessibilityLiveRegion="polite" style={styles.durationError}>
              {durationError}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      {showBell && (
        <View pointerEvents="none" style={styles.bellOverlay}>
          <BellRing color={colors.accent} size={44} />
        </View>
      )}

    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 56,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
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
    fontSize: 20,
    letterSpacing: 0.3,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: spacing.md,
  },
  timerSection: {
    alignItems: 'center',
  },
  ringContainer: {
    alignItems: 'center',
    height: ringSize,
    justifyContent: 'center',
    width: ringSize,
  },
  ringCenter: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  timeText: {
    color: colors.textPrimary,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 52,
    letterSpacing: 0.3,
    fontVariant: ['tabular-nums'],
  },
  phaseLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    marginTop: 2,
  },
  sessionDots: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  sessionDot: {
    backgroundColor: colors.border,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  completedDot: {
    backgroundColor: colors.accent,
  },
  currentDot: {
    backgroundColor: 'transparent',
    borderColor: colors.accent,
    borderWidth: 1,
  },
  controls: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 32,
    marginTop: spacing.md,
  },
  secondaryControl: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  primaryControl: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  disabledControl: {
    opacity: 0.55,
  },
  durationChips: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  durationChip: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.accent,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  editingDurationChip: {
    minWidth: 154,
  },
  durationChipText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  durationEditLabel: {
    color: colors.textSecondary,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },
  durationAction: {
    alignItems: 'center',
    height: 28,
    justifyContent: 'center',
    width: 24,
  },
  durationInput: {
    borderBottomColor: colors.accent,
    borderBottomWidth: 1,
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    height: 28,
    padding: 0,
    textAlign: 'center',
    width: 36,
  },
  bellOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(26, 0, 0, 0.82)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  durationError: {
    color: colors.destructive,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
});
