import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { TouchableOpacity } from "react-native";
import { useAppPreferences } from "../lib/app-preferences";
import { useDashboardControls } from "../lib/dashboard-controls";

export function ScrollToTopButton({
  visible,
  onPress,
}: {
  visible: boolean;
  onPress: () => void;
}) {
  const { theme } = useAppPreferences();
  const { controls } = useDashboardControls();

  if (!controls.scrollToTopEnabled || !visible) return null;

  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Scroll to top"
      style={{
        position: "absolute",
        right: 20,
        bottom: 24,
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: theme.primary,
        alignItems: "center",
        justifyContent: "center",
        shadowColor: theme.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.45,
        shadowRadius: 12,
        elevation: 8,
        zIndex: 50,
      }}
    >
      <Ionicons name="arrow-up" size={22} color="#052e16" />
    </TouchableOpacity>
  );
}
