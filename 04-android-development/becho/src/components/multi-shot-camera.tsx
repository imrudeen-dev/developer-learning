import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from './app-text';
import { BECHO_COLORS } from '../lib/theme';

export interface CapturedShot {
  uri: string;
  base64: string;
  mimeType: string;
}

interface MultiShotCameraProps {
  /** Photos already on the listing. */
  existingCount: number;
  maxPhotos: number;
  onDone: (shots: CapturedShot[]) => void;
  onClose: () => void;
}

/**
 * An in-app camera that stays open between shots, so a seller can take several photos in a row.
 * It renders in a dedicated full-screen Modal so the camera preview is not clipped by the Create form or keyboard.
 */
export function MultiShotCamera({ existingCount, maxPhotos, onDone, onClose }: MultiShotCameraProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [shots, setShots] = useState<CapturedShot[]>([]);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);

  const total = existingCount + shots.length;
  const isFull = total >= maxPhotos;

  const requestClose = () => {
    if (shots.length === 0) {
      onClose();
      return;
    }
    Alert.alert('Discard these photos?', `You took ${shots.length} photo${shots.length === 1 ? '' : 's'} that are not added yet.`, [
      { text: 'Keep taking', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  };

  // Android back button closes the camera instead of leaving the Create screen.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestClose();
      return true;
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shots.length]);

  const capture = async () => {
    if (!cameraRef.current || !ready || capturing) return;
    if (isFull) {
      Alert.alert('Photo limit reached', `A listing can have up to ${maxPhotos} photos.`);
      return;
    }
    setCapturing(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({ quality: 0.6, base64: true });
      if (!picture?.base64) throw new Error('The camera returned no image data.');
      const base64 = picture.base64;
      setShots((current) => [...current, { uri: picture.uri, base64, mimeType: 'image/jpeg' }]);
    } catch (captureError) {
      console.warn('[Becho] Could not take the photo:', captureError);
      Alert.alert('Could not take the photo', 'Please try again.');
    } finally {
      setCapturing(false);
    }
  };

  if (!permission) {
    return (
      <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={requestClose}>
        <View style={[styles.root, styles.center]}>
          <ActivityIndicator color={BECHO_COLORS.primary} />
        </View>
      </Modal>
    );
  }

  if (!permission.granted) {
    return (
      <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={requestClose}>
      <View style={[styles.root, styles.center, { paddingHorizontal: 32 }]}>
        <Ionicons name="camera-outline" size={44} color={BECHO_COLORS.primary} />
        <Text className="mt-4 text-center text-lg font-bold text-white">Camera access needed</Text>
        <Text className="mt-2 text-center text-sm leading-5 text-gray-400">
          Allow camera access to take photos of your item.
        </Text>
        {permission.canAskAgain ? (
          <TouchableOpacity
            onPress={() => void requestPermission()}
            className="mt-6 rounded-xl bg-[#7FA99A] px-6 py-3"
            accessibilityRole="button"
          >
            <Text className="font-bold text-[#0B1713]">Allow camera</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={() => void Linking.openSettings()}
            className="mt-6 rounded-xl bg-[#7FA99A] px-6 py-3"
            accessibilityRole="button"
          >
            <Text className="font-bold text-[#0B1713]">Open settings</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onClose} className="mt-4 px-4 py-2" accessibilityRole="button">
          <Text className="text-sm font-semibold text-gray-300">Not now</Text>
        </TouchableOpacity>
      </View>
      </Modal>
    );
  }

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={requestClose}>
    <View style={styles.root}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        onCameraReady={() => setReady(true)}
        onMountError={() => Alert.alert('Camera unavailable', 'We could not start the camera on this device.')}
      />

      {/* top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={requestClose}
          style={styles.roundButton}
          accessibilityRole="button"
          accessibilityLabel="Close camera"
        >
          <Ionicons name="close" size={22} color="white" />
        </TouchableOpacity>
        <View style={styles.counter}>
          <Text className="text-xs font-bold text-white">
            {total}/{maxPhotos}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setFacing((current) => (current === 'back' ? 'front' : 'back'))}
          style={styles.roundButton}
          accessibilityRole="button"
          accessibilityLabel="Switch camera"
        >
          <Ionicons name="camera-reverse-outline" size={22} color="white" />
        </TouchableOpacity>
      </View>

      {/* bottom controls */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 8) + 12 }]}>
        {shots.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
            style={{ marginBottom: 14, flexGrow: 0 }}
          >
            {shots.map((shot, index) => (
              <View key={`${shot.uri}-${index}`} style={styles.thumb}>
                <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <TouchableOpacity
                  onPress={() => setShots((current) => current.filter((_, i) => i !== index))}
                  style={styles.thumbRemove}
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                >
                  <Ionicons name="close" size={12} color="white" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        <View style={styles.controlsRow}>
          <View style={{ flex: 1 }} />
          <TouchableOpacity
            onPress={() => void capture()}
            disabled={!ready || capturing || isFull}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            style={[styles.shutterOuter, { opacity: !ready || isFull ? 0.4 : 1 }]}
          >
            {capturing ? (
              <ActivityIndicator color="#111827" />
            ) : (
              <View style={styles.shutterInner} />
            )}
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'flex-end', paddingRight: 20 }}>
            <TouchableOpacity
              onPress={() => onDone(shots)}
              disabled={shots.length === 0}
              accessibilityRole="button"
              accessibilityLabel="Add photos to listing"
              style={[styles.doneButton, { opacity: shots.length === 0 ? 0.4 : 1 }]}
            >
              <Text className="text-sm font-bold text-[#0B1713]">
                Done{shots.length > 0 ? ` (${shots.length})` : ''}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 50, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  counter: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  controlsRow: { flexDirection: 'row', alignItems: 'center' },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'white' },
  doneButton: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: BECHO_COLORS.primary,
  },
  thumb: { width: 54, height: 54, borderRadius: 10, overflow: 'hidden' },
  thumbRemove: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
});
