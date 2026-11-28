import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";

const CONTROLS_KEY = "becho_dashboard_controls_v1";

export interface DashboardControls {
  scrollToTopEnabled: boolean;
  animationsEnabled: boolean;
  autoRedirectOnPublish: boolean;
  draftNudgeEnabled: boolean;
  draftNudgeSeconds: number;
  compactCards: boolean;
}

const DEFAULT_CONTROLS: DashboardControls = {
  scrollToTopEnabled: true,
  animationsEnabled: true,
  autoRedirectOnPublish: true,
  draftNudgeEnabled: true,
  draftNudgeSeconds: 45,
  compactCards: false,
};

const DashboardControlsContext = createContext<{
  controls: DashboardControls;
  updateControl: <K extends keyof DashboardControls>(key: K, value: DashboardControls[K]) => void;
  resetControls: () => void;
}>({
  controls: DEFAULT_CONTROLS,
  updateControl: () => {},
  resetControls: () => {},
});

export function DashboardControlsProvider({ children }: { children: React.ReactNode }) {
  const [controls, setControls] = useState<DashboardControls>(DEFAULT_CONTROLS);

  useEffect(() => {
    AsyncStorage.getItem(CONTROLS_KEY).then((raw) => {
      if (raw) {
        try { setControls({ ...DEFAULT_CONTROLS, ...JSON.parse(raw) }); } catch {}
      }
    });
  }, []);

  const updateControl = <K extends keyof DashboardControls>(key: K, value: DashboardControls[K]) => {
    setControls((prev) => {
      const next = { ...prev, [key]: value };
      AsyncStorage.setItem(CONTROLS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const resetControls = () => {
    setControls(DEFAULT_CONTROLS);
    AsyncStorage.setItem(CONTROLS_KEY, JSON.stringify(DEFAULT_CONTROLS)).catch(() => {});
  };

  return (
    <DashboardControlsContext.Provider value={{ controls, updateControl, resetControls }}>
      {children}
    </DashboardControlsContext.Provider>
  );
}

export function useDashboardControls() {
  return useContext(DashboardControlsContext);
}
