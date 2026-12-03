import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { StreakWidgetData } from './streakWidget';

export async function updateStreakWidget(
  data: StreakWidgetData,
): Promise<void> {
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) {
    return;
  }

  const { updateStreakWidgetNative } = await import('./streakWidget.ios');
  updateStreakWidgetNative(data);
}
