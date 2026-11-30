import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { TouchableOpacity, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAppPreferences } from '../lib/app-preferences';
import { useDashboardControls } from '../lib/dashboard-controls';

export function ScrollToTopButton({
  visible,
  onPress,
  bottom = 24,
}: {
  visible: boolean;
  onPress: () => void;
  bottom?: number;
}) {
  const { theme } = useAppPreferences();
  const { controls } = useDashboardControls();
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(visible && controls.scrollToTopEnabled ? 1 : 0, { duration: 170 });
  }, [visible, controls.scrollToTopEnabled, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: (1 - progress.value) * 9 },
      { scale: 0.94 + progress.value * 0.06 },
    ],
  }));

  if (!controls.scrollToTopEnabled) return null;

  const wrapperStyle: ViewStyle = {
    position: 'absolute',
    right: 20,
    bottom,
    zIndex: 50,
  };

  return (
    <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[wrapperStyle, animatedStyle]}>
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Scroll to top"
        style={{
          width: 42,
          height: 42,
          borderRadius: 9,
          backgroundColor: theme.primary,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: theme.primary,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.35,
          shadowRadius: 12,
          elevation: 8,
        }}
      >
        <Ionicons name="arrow-up" size={20} color="#0B1713" />
      </TouchableOpacity>
    </Animated.View>
  );
}
