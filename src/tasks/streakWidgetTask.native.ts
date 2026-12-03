import { Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { collection, getDocs } from 'firebase/firestore';
import { onAuthStateChanged, type Auth, type User } from 'firebase/auth';
import { auth, db, firebaseSetupMessage } from '../auth/firebase';
import {
  getLastSevenCompletionDays,
  getStreakSummary,
} from '../context/streak-utils';
import { updateStreakWidget } from '../widgets/streakWidgetUpdater';

const STREAK_WIDGET_TASK = 'flow-streak-widget-refresh';

function waitForCurrentUser(firebaseAuth: Auth): Promise<User | null> {
  if (firebaseAuth.currentUser) {
    return Promise.resolve(firebaseAuth.currentUser);
  }

  return new Promise((resolve, reject) => {
    let unsubscribe: (() => void) | undefined;
    unsubscribe = onAuthStateChanged(
      firebaseAuth,
      (user) => {
        unsubscribe?.();
        resolve(user);
      },
      (error) => {
        unsubscribe?.();
        reject(error);
      },
    );
  });
}

TaskManager.defineTask(STREAK_WIDGET_TASK, async ({ error }) => {
  if (error) {
    console.error('Streak widget refresh task failed to start:', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }

  const firebaseAuth = auth;
  const database = db;
  if (!firebaseAuth || !database) {
    console.error(
      firebaseSetupMessage ?? 'Firebase is unavailable for widget refresh.',
    );
    return BackgroundTask.BackgroundTaskResult.Failed;
  }

  try {
    const user = await waitForCurrentUser(firebaseAuth);
    if (!user) {
      await updateStreakWidget({
        streak: 0,
        completedDays: [false, false, false, false, false, false, false],
      });
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const [snapshot, legacySnapshot] = await Promise.all([
      getDocs(collection(database, 'users', user.uid, 'streak')),
      getDocs(collection(database, 'users', user.uid, 'dailyCompletions')),
    ]);
    const completedDates = [...snapshot.docs, ...legacySnapshot.docs].flatMap((record) => {
      const data = record.data();
      return data.completed === true && typeof data.dateKey === 'string'
        ? [data.dateKey]
        : [];
    });
    const streak = getStreakSummary(completedDates);

    await updateStreakWidget({
      streak: streak.currentDays,
      completedDays: getLastSevenCompletionDays(completedDates),
    });
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.error('Unable to refresh streak widget data:', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerStreakWidgetRefresh(): Promise<void> {
  if (Platform.OS !== 'ios') return;

  const isRegistered = await TaskManager.isTaskRegisteredAsync(STREAK_WIDGET_TASK);
  if (!isRegistered) {
    await BackgroundTask.registerTaskAsync(STREAK_WIDGET_TASK, {
      minimumInterval: 30,
    });
  }
}
