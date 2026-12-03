import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer } from 'expo-audio';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useToast } from './ToastContext';

export type FocusSessionPhase = 'focus' | 'short' | 'long';
export type FocusTimerDurations = Record<FocusSessionPhase, number>;

const initialDurations: FocusTimerDurations = {
  focus: 25,
  short: 5,
  long: 15,
};

export type FocusTimerSession = {
  active: boolean;
  phase: FocusSessionPhase;
  remainingSeconds: number;
  sessionLength: number;
  completedSessions: number;
  completionVersion: number;
  isRunning: boolean;
};

type FocusTimerContextValue = {
  session: FocusTimerSession | null;
  durations: FocusTimerDurations;
  setDurations: (durations: FocusTimerDurations) => void;
  startSession: (
    phase: FocusSessionPhase,
    remainingSeconds: number,
    sessionLength: number,
    completedSessions: number,
  ) => void;
  setPhase: (
    phase: FocusSessionPhase,
    sessionLength: number,
    completedSessions: number,
  ) => void;
  pauseSession: () => void;
  resumeSession: () => void;
  stopSession: () => void;
  updateSessionDuration: (seconds: number) => void;
};

const FocusTimerContext = createContext<FocusTimerContextValue | null>(null);

export function FocusTimerProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<FocusTimerSession | null>(null);
  const [durations, setDurations] = useState(initialDurations);
  const durationsRef = useRef(durations);
  const endTime = useRef(0);
  const lastCompletionVersion = useRef(0);
  const player = useAudioPlayer(require('../../assets/timer-beep.wav'));
  const showToast = useToast();

  useEffect(() => {
    durationsRef.current = durations;
  }, [durations]);

  useEffect(() => {
    if (!session?.active || !session.isRunning) return undefined;

    const interval = setInterval(() => {
      const remainingSeconds = Math.max(
        0,
        Math.ceil((endTime.current - Date.now()) / 1000),
      );
      setSession((current) => {
        if (!current?.active || !current.isRunning) return current;
        if (remainingSeconds === current.remainingSeconds) return current;
        if (remainingSeconds === 0) {
          return {
            ...current,
            remainingSeconds: 0,
            completionVersion: current.completionVersion + 1,
            isRunning: false,
          };
        }
        return { ...current, remainingSeconds };
      });
    }, 100);

    return () => clearInterval(interval);
  }, [session?.active, session?.isRunning]);

  const completionVersion = session?.completionVersion ?? 0;
  const completionPhase = session?.phase;
  const completionCount = session?.completedSessions ?? 0;

  useEffect(() => {
    if (completionVersion <= lastCompletionVersion.current) return undefined;
    lastCompletionVersion.current = completionVersion;

    void player.seekTo(0)
      .then(() => player.play())
      .catch(() => showToast('Timer completion sound could not be played.'));
    let hapticTimeout: ReturnType<typeof setTimeout> | null = null;
    if (Platform.OS === 'android') {
      Vibration.vibrate([0, 400, 200, 400]);
    } else if (Platform.OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() =>
        showToast('Timer haptic feedback could not be played.'),
      );
      hapticTimeout = setTimeout(() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() =>
          showToast('Timer haptic feedback could not be played.'),
        );
      }, 600);
    } else {
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => showToast('Timer haptic feedback could not be played.'));
    }

    const timeout = setTimeout(() => {
      setSession((current) => {
        if (
          !current?.active ||
          current.isRunning ||
          current.remainingSeconds !== 0 ||
          current.completionVersion !== completionVersion ||
          !completionPhase
        ) {
          return current;
        }

        let nextPhase: FocusSessionPhase;
        let nextCount: number;
        if (completionPhase === 'focus') {
          nextCount = completionCount + 1;
          nextPhase = nextCount === 4 ? 'long' : 'short';
        } else if (completionPhase === 'long') {
          nextPhase = 'focus';
          nextCount = 0;
        } else {
          nextPhase = 'focus';
          nextCount = completionCount;
        }
        const nextLength = durationsRef.current[nextPhase] * 60;
        endTime.current = Date.now() + nextLength * 1000;
        return {
          ...current,
          phase: nextPhase,
          remainingSeconds: nextLength,
          sessionLength: nextLength,
          completedSessions: nextCount,
        };
      });
    }, 1100);
    return () => {
      clearTimeout(timeout);
      if (hapticTimeout) clearTimeout(hapticTimeout);
    };
  }, [
    completionCount,
    completionPhase,
    completionVersion,
    player,
    showToast,
  ]);

  const startSession = (
    phase: FocusSessionPhase,
    remainingSeconds: number,
    sessionLength: number,
    completedSessions: number,
  ) => {
    endTime.current = Date.now() + remainingSeconds * 1000;
    setSession((current) => ({
      active: true,
      phase,
      remainingSeconds,
      sessionLength,
      completedSessions,
      completionVersion: current?.completionVersion ?? 0,
      isRunning: true,
    }));
  };

  const setPhase = (
    phase: FocusSessionPhase,
    sessionLength: number,
    completedSessions: number,
  ) => {
    endTime.current = Date.now() + sessionLength * 1000;
    setSession((current) =>
      current
        ? {
            ...current,
            active: true,
            phase,
            remainingSeconds: sessionLength,
            sessionLength,
            completedSessions,
            isRunning: false,
          }
        : current,
    );
  };

  const pauseSession = () => {
    setSession((current) => {
      if (!current?.active || !current.isRunning) return current;
      const remainingSeconds = Math.max(
        0,
        Math.ceil((endTime.current - Date.now()) / 1000),
      );
      return { ...current, remainingSeconds, isRunning: false };
    });
  };

  const resumeSession = () => {
    setSession((current) => {
      if (!current?.active || current.isRunning) return current;
      const remainingSeconds =
        current.remainingSeconds > 0
          ? current.remainingSeconds
          : current.sessionLength;
      endTime.current = Date.now() + remainingSeconds * 1000;
      return { ...current, remainingSeconds, isRunning: true };
    });
  };

  const stopSession = () => {
    setSession((current) =>
      current
        ? {
            ...current,
            active: false,
            isRunning: false,
            remainingSeconds: current.sessionLength,
          }
        : null,
    );
    endTime.current = 0;
  };

  const updateSessionDuration = (seconds: number) => {
    setSession((current) => {
      if (!current) return current;
      endTime.current = Date.now() + seconds * 1000;
      return {
        ...current,
        remainingSeconds: seconds,
        sessionLength: seconds,
      };
    });
  };

  return (
    <FocusTimerContext.Provider
      value={{
        session,
        durations,
        setDurations,
        startSession,
        setPhase,
        pauseSession,
        resumeSession,
        stopSession,
        updateSessionDuration,
      }}
    >
      {children}
    </FocusTimerContext.Provider>
  );
}

export function useFocusTimer() {
  const context = useContext(FocusTimerContext);
  if (!context) {
    throw new Error('useFocusTimer must be used within FocusTimerProvider.');
  }
  return context;
}
