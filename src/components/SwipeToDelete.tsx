import { useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Pencil, Trash2 } from 'lucide-react-native';
import { colors, radius, spacing } from '../theme';

type SwipeToDeleteProps = {
  children: ReactNode;
  confirming?: boolean;
  confirmWidth?: number;
  onDelete: () => void;
  onEdit?: () => void;
  onCancelConfirm?: () => void;
  style?: StyleProp<ViewStyle>;
};

const deleteWidth = 80;

export default function SwipeToDelete({
  children,
  confirming: externallyConfirming = false,
  confirmWidth,
  onDelete,
  onEdit,
  onCancelConfirm,
  style,
}: SwipeToDeleteProps) {
  const actionWidth = onEdit ? deleteWidth * 2 : deleteWidth;
  const [translateX] = useState(() => new Animated.Value(0));
  const isOpen = useRef(false);
  const touchStart = useRef({
    x: 0,
    y: 0,
    origin: 0,
    offset: 0,
    active: false,
  });
  const [confirming, setConfirming] = useState(false);
  const showConfirmation = confirming || externallyConfirming;

  const getTouch = (event: GestureResponderEvent) =>
    event.nativeEvent.changedTouches[0] ?? event.nativeEvent.touches[0];

  const handleTouchStart = (event: GestureResponderEvent) => {
    const touch = getTouch(event);
    if (!touch) return;
    const origin = isOpen.current ? -actionWidth : 0;
    touchStart.current = {
      x: touch.pageX,
      y: touch.pageY,
      origin,
      offset: origin,
      active: false,
    };
  };

  const handleTouchMove = (event: GestureResponderEvent) => {
    const touch = getTouch(event);
    if (!touch) return;
    const dx = touch.pageX - touchStart.current.x;
    const dy = touch.pageY - touchStart.current.y;
    if (
      Math.abs(dx) <= 8 ||
      Math.abs(dx) <= Math.abs(dy) ||
      (dx >= 0 && !isOpen.current)
    ) {
      return;
    }

    touchStart.current.active = true;
    const offset = Math.max(
      -actionWidth,
      Math.min(0, touchStart.current.origin + dx),
    );
    touchStart.current.offset = offset;
    translateX.setValue(offset);
  };

  const handleTouchEnd = () => {
    if (!touchStart.current.active) return;
    const open = touchStart.current.offset < -actionWidth / 2;
    isOpen.current = open;
    Animated.timing(translateX, {
      toValue: open ? -actionWidth : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  };

  const closeRow = () => {
    isOpen.current = false;
    setConfirming(false);
    onCancelConfirm?.();
    Animated.timing(translateX, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  };

  return (
    <View
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
      onTouchStart={handleTouchStart}
      style={[
        styles.container,
        style,
        showConfirmation && confirmWidth
          ? {
              flexBasis: confirmWidth,
              flexGrow: 0,
              width: confirmWidth,
              zIndex: 1,
            }
          : null,
      ]}
    >
      {showConfirmation ? (
        <View style={styles.confirmRow}>
          <Text style={styles.confirmText}>Delete this?</Text>
          <View style={styles.confirmActions}>
            <Pressable
              accessibilityRole="button"
              onPress={closeRow}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onDelete}
              style={styles.deleteConfirmButton}
            >
              <Text style={styles.deleteConfirmText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          {onEdit ? (
            <Pressable
              accessibilityLabel="Edit item"
              accessibilityRole="button"
              onPress={() => {
                closeRow();
                onEdit();
              }}
              style={styles.editZone}
            >
              <Pencil color={colors.accent} size={20} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Delete item"
            accessibilityRole="button"
            onPress={() => setConfirming(true)}
            style={styles.deleteZone}
          >
            <Trash2 color="#FFFFFF" size={20} />
          </Pressable>
          <Animated.View
            style={[styles.content, { transform: [{ translateX }] }]}
          >
            {children}
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  content: {
    width: '100%',
  },
  deleteZone: {
    alignItems: 'center',
    backgroundColor: colors.destructive,
    bottom: 0,
    justifyContent: 'center',
    position: 'absolute',
    right: 0,
    top: 0,
    width: deleteWidth,
  },
  editZone: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    bottom: 0,
    justifyContent: 'center',
    position: 'absolute',
    right: deleteWidth,
    top: 0,
    width: deleteWidth,
  },
  confirmRow: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.sm,
  },
  confirmText: {
    color: colors.textPrimary,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  cancelButton: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: radius.control,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: spacing.sm,
  },
  cancelText: {
    color: colors.accent,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  deleteConfirmButton: {
    alignItems: 'center',
    backgroundColor: colors.destructive,
    borderRadius: radius.control,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: spacing.sm,
  },
  deleteConfirmText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
});
