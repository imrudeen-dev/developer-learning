import React from 'react';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  type EdgeInsets,
} from 'react-native-safe-area-context';

const ZERO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * A React Native <Modal> is its own native window, so the safe-area insets measured at the app
 * root can be wrong inside it (the sidebar and sheets then slide under the system navigation bar).
 * Expo's docs for react-native-safe-area-context say to add a SafeAreaProvider at the root of any
 * modal. Wrap a Modal's content with this and read the insets from the render prop.
 */
export function WithModalInsets({
  children,
}: {
  children: (insets: EdgeInsets) => React.ReactNode;
}) {
  return (
    <SafeAreaProvider style={{ flex: 1 }}>
      <SafeAreaInsetsContext.Consumer>
        {(insets) => children(insets ?? ZERO_INSETS)}
      </SafeAreaInsetsContext.Consumer>
    </SafeAreaProvider>
  );
}
