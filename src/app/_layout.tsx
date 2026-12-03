import { createContext, useEffect } from 'react';
import { Stack } from 'expo-router';
import { registerStreakWidgetRefresh } from '../tasks/streakWidgetTask';
import { useFonts, Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import {
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from '@expo-google-fonts/playfair-display';
import { AppDataProvider } from '../context/AppDataContext';
import { FocusTimerProvider } from '../context/FocusTimerContext';
import { ToastProvider } from '../context/ToastContext';
import { colors } from '../theme';

export const FontContext = createContext({
  loaded: false,
  error: null as Error | null,
});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
  });

  useEffect(() => {
    void registerStreakWidgetRefresh().catch((taskError: unknown) => {
      console.error('Unable to register streak widget refresh:', taskError);
    });
  }, []);

  return (
    <FontContext.Provider value={{ loaded, error }}>
      <ToastProvider>
        <AppDataProvider>
          <FocusTimerProvider>
            <Stack
              screenOptions={{
                animation: 'none',
                contentStyle: { backgroundColor: colors.background },
                headerShown: false,
              }}
            />
          </FocusTimerProvider>
        </AppDataProvider>
      </ToastProvider>
    </FontContext.Provider>
  );
}
