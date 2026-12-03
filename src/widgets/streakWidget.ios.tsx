import { HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';
import type { StreakWidgetData } from './streakWidget';

function StreakWidgetView(props: StreakWidgetData) {
  'widget';

  return (
    <VStack
      spacing={7}
      modifiers={[
        containerBackground('#1A0000', 'widget'),
        padding({ all: 12 }),
        widgetURL('flow-productivity://streaks'),
      ]}
    >
      <HStack spacing={6}>
        <Image systemName="flame.fill" size={20} color="#C9A84C" />
        <Text
          modifiers={[
            font({ family: 'Playfair Display', size: 18, weight: 'semibold' }),
            foregroundStyle('#C9A84C'),
          ]}
        >
          {props.streak}
        </Text>
      </HStack>
      <HStack spacing={3}>
        {props.completedDays.map((completed, index) => (
          <Text
            key={index}
            modifiers={[
              font({ family: 'Inter', size: 11 }),
              foregroundStyle(
                completed || index === 6 ? '#C9A84C' : '#3D1A1A',
              ),
            ]}
          >
            {completed ? '●' : index === 6 ? '○' : '●'}
          </Text>
        ))}
      </HStack>
      <Text
        modifiers={[
          font({ family: 'Inter', size: 10 }),
          foregroundStyle('#B0A090'),
        ]}
      >
        Flōw
      </Text>
    </VStack>
  );
}

const widget = createWidget<StreakWidgetData>(
  'StreakWidget',
  StreakWidgetView,
  { streak: 0, completedDays: [false, false, false, false, false, false, false] },
);

export function updateStreakWidgetNative(data: StreakWidgetData): void {
  widget.updateSnapshot(data);
}

export default widget;
