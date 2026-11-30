import { Ionicons } from '@expo/vector-icons';
import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text, AppTextInput as TextInput } from '../../components/app-text';
import { MultiShotCamera, type CapturedShot } from '../../components/multi-shot-camera';
import { isPlatformOwner, useAuth } from '../../lib/auth-context';
import { BECHO_CATEGORIES } from '../../lib/constants';
import { usePlatformSettings } from '../../lib/platform-settings';
import { supabase } from '../../lib/supabase';
import { BECHO_COLORS } from '../../lib/theme';

interface SelectedPhoto {
  uri: string;
  base64: string;
  mimeType: string;
}

const steps = ['Details', 'Photos & location', 'Review'];
const MAX_PHOTOS = 5;
const GRID_GAP = 10;

export default function PostListingScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const { settings } = usePlatformSettings();
  const params = useLocalSearchParams<{
    title?: string;
    price?: string;
    category?: string;
  }>();
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<string>(
    BECHO_CATEGORIES.includes(params.category as (typeof BECHO_CATEGORIES)[number])
      ? (params.category as string)
      : BECHO_CATEGORIES[0]
  );
  const [title, setTitle] = useState(params.title ?? '');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(params.price ?? '');
  const [city, setCity] = useState(profile?.city ?? 'Chennai');
  const [locality, setLocality] = useState('');
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [gridWidth, setGridWidth] = useState(0);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile?.city) setCity(profile.city);
  }, [profile?.city]);

  // Turns picker results into listing photos (shared by gallery, camera and recovery).
  const addAssets = (assets: ImagePicker.ImagePickerAsset[]) => {
    const selected = assets
      .filter((asset): asset is ImagePicker.ImagePickerAsset & { base64: string } =>
        Boolean(asset.base64)
      )
      .map((asset) => ({
        uri: asset.uri,
        base64: asset.base64,
        mimeType: asset.mimeType || 'image/jpeg',
      }));
    if (selected.length === 0) {
      Alert.alert('Photo not added', 'That photo could not be read. Please try another one.');
      return;
    }
    setPhotos((current) => [...current, ...selected].slice(0, MAX_PHOTOS));
  };

  // Android can kill the app while the picker or camera is open (low memory). Expo keeps the
  // result, and this hands it back when the screen mounts again.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    ImagePicker.getPendingResultAsync()
      .then((pending) => {
        if (active && pending && 'assets' in pending && pending.assets) {
          addAssets(pending.assets);
        }
      })
      .catch((recoverError) => {
        console.warn('[Becho] Could not recover the picked photo:', recoverError);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickPhotos = async () => {
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert('Photo limit reached', 'Add up to five photos to show your item clearly.');
      return;
    }
    try {
      // Expo docs: no permission request is needed to open the image library on Android.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_PHOTOS - photos.length,
        quality: 0.6,
        base64: true,
      });
      if (!result.canceled) addAssets(result.assets);
    } catch (pickError) {
      console.warn('[Becho] Could not open the photo library:', pickError);
      Alert.alert('Could not open photos', 'Please try again, or take a photo with the camera.');
    }
  };

  const openCamera = () => {
    Keyboard.dismiss();
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert('Photo limit reached', 'Add up to five photos to show your item clearly.');
      return;
    }
    setCameraOpen(true);
  };

  const handleCameraDone = (shots: CapturedShot[]) => {
    setPhotos((current) => [...current, ...shots].slice(0, MAX_PHOTOS));
    setCameraOpen(false);
  };

  const detectLocation = async () => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Location not shared', 'You can enter your city and neighborhood manually.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoordinates({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      const [place] = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      if (place) {
        setCity(place.city || place.subregion || city);
        setLocality(place.district || place.name || place.street || '');
      }
    } catch (locationError) {
      console.error('[Becho] Could not detect listing location:', locationError);
      Alert.alert('Location unavailable', 'Enter your city and neighborhood manually.');
    } finally {
      setLocating(false);
    }
  };

  const validateStep = () => {
    if (step === 0) {
      const numericPrice = Number(price);
      if (title.trim().length < 4) {
        Alert.alert('Add a clear title', 'Use at least four characters to describe your item.');
        return false;
      }
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        Alert.alert('Check the price', 'Enter an amount greater than zero.');
        return false;
      }
    }
    if (step === 1 && !city.trim()) {
      Alert.alert('Add a location', 'Enter the city where the item is available.');
      return false;
    }
    return true;
  };

  const publishListing = async () => {
    if (!user || submitting) return;
    if (!settings.allow_listings && !isPlatformOwner(user)) {
      Alert.alert('Listings paused', 'The platform is not accepting new listings right now.');
      return;
    }
    if (!city.trim() || !title.trim() || !Number.isFinite(Number(price)) || Number(price) <= 0) {
      Alert.alert('Listing needs attention', 'Check the title, price, and city before publishing.');
      setStep(0);
      return;
    }

    setSubmitting(true);
    const uploadedPaths: string[] = [];
    try {
      if (settings.require_verified_sellers) {
        const { data: verification, error: verificationError } = await supabase
          .from('verified_sellers')
          .select('status')
          .eq('user_id', user.id)
          .maybeSingle();
        if (verificationError) throw verificationError;
        if (verification?.status !== 'verified' && !isPlatformOwner(user)) {
          Alert.alert(
            'Seller verification required',
            'Complete seller verification before publishing while this platform requirement is enabled.'
          );
          return;
        }
      }

      const imageUrls: string[] = [];
      for (const [index, photo] of photos.entries()) {
        const extension = photo.mimeType.includes('png') ? 'png' : 'jpg';
        const path = `${user.id}/${Date.now()}_${index}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from('listing-images')
          .upload(path, decode(photo.base64), {
            contentType: photo.mimeType,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
        imageUrls.push(supabase.storage.from('listing-images').getPublicUrl(path).data.publicUrl);
      }

      const { data, error } = await supabase
        .from('listings')
        .insert({
          seller_id: user.id,
          title: title.trim(),
          description: description.trim() || null,
          listing_type: 'SELL', // Becho is buy & sell only
          category,
          price: Number(price),
          rent_period: null,
          security_deposit: 0,
          city: city.trim(),
          locality: locality.trim() || null,
          latitude: coordinates?.latitude ?? null,
          longitude: coordinates?.longitude ?? null,
          images: imageUrls,
          status: 'ACTIVE',
        })
        .select('id')
        .single();

      if (error) throw error;
      router.replace(`/listing/${data.id}`);
    } catch (publishError) {
      console.warn('[Becho] Could not publish listing:', publishError);
      if (uploadedPaths.length > 0) {
        const { error: cleanupError } = await supabase.storage
          .from('listing-images')
          .remove(uploadedPaths);
        if (cleanupError) {
          console.error('[Becho] Could not clean up uploaded listing photos:', cleanupError);
        }
      }

      const message =
        publishError && typeof publishError === 'object' && 'message' in publishError
          ? String((publishError as { message?: string }).message)
          : publishError instanceof Error
            ? publishError.message
            : 'Please try again in a moment.';
      const code =
        publishError && typeof publishError === 'object' && 'code' in publishError
          ? String((publishError as { code?: string }).code)
          : '';
      const hint =
        /bucket|storage|not found|row-level security|permission|policy/i.test(message)
          ? '\n\nCheck that the listing-images storage bucket exists and RLS policies allow upload/insert on the Supabase project this app build is connected to.'
          : /jwt|auth|session/i.test(message)
            ? '\n\nSign out and sign in again, then retry.'
            : '';

      Alert.alert(
        'Could not publish listing',
        code ? `${message} [${code}]${hint}` : `${message}${hint}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <View className="flex-1 items-center justify-center bg-[#0b0f19] px-8">
        <View className="h-16 w-16 items-center justify-center rounded-lg bg-[#7FA99A]/15">
          <Ionicons name="storefront-outline" size={30} color={BECHO_COLORS.primary} />
        </View>
        <Text className="mt-5 text-xl font-bold text-white">Sell with Becho</Text>
        <Text className="mt-2 text-center text-sm leading-5 text-gray-400">
          Sign in to publish a listing and talk directly with local buyers.
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/profile')}
          className="mt-6 rounded-lg bg-[#7FA99A] px-6 py-3"
        >
          <Text className="font-bold text-[#0B1713]">Sign in</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!settings.allow_listings && !isPlatformOwner(user)) {
    return (
      <View className="flex-1 items-center justify-center bg-[#0b0f19] px-8">
        <Ionicons name="pause-circle-outline" size={40} color={BECHO_COLORS.textMuted} />
        <Text className="mt-4 text-lg font-bold text-white">New listings are paused</Text>
        <Text className="mt-2 text-center text-sm leading-5 text-gray-400">
          You can still browse the marketplace. Check back soon to list an item.
        </Text>
      </View>
    );
  }

  // Gallery grid: 3 columns on phones, 4 on wider screens, sized from the measured width.
  const gridColumns = gridWidth >= 520 ? 4 : 3;
  const tileSize =
    gridWidth > 0 ? Math.floor((gridWidth - GRID_GAP * (gridColumns - 1)) / gridColumns) : 96;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-[#0b0f19]"
      // Edge-to-edge Android no longer resizes for the keyboard; offset = status bar + app header.
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : insets.top + 60}
    >
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mb-5 flex-row items-center justify-between">
          <View>
            <Text className="text-2xl font-extrabold text-white">Create a listing</Text>
            <Text className="mt-1 text-sm text-gray-400">A few details help buyers decide.</Text>
          </View>
          <View className="rounded-full bg-[#18232D] px-3 py-2">
            <Text className="text-xs font-semibold text-gray-300">{step + 1} of 3</Text>
          </View>
        </View>

        <View className="mb-6 flex-row">
          {steps.map((label, index) => (
            <View key={label} className="mr-2 flex-1">
              <View className={`h-1 rounded-full ${index <= step ? 'bg-[#7FA99A]' : 'bg-[#18232D]'}`} />
              <Text className={`mt-2 text-[10px] ${index === step ? 'text-[#A7C8BC]' : 'text-gray-500'}`}>
                {label}
              </Text>
            </View>
          ))}
        </View>

        {step === 0 && (
          <View className="rounded-xl border border-[#27343D] bg-[#121B23] p-4">
            <Text className="mb-2 text-xs font-semibold text-gray-300">Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
              {BECHO_CATEGORIES.map((item) => (
                <TouchableOpacity
                  key={item}
                  onPress={() => setCategory(item)}
                  className={`mr-2 rounded-full border px-3 py-2 ${
                    category === item ? 'border-[#7FA99A] bg-[#7FA99A]/15' : 'border-[#27343D]'
                  }`}
                >
                  <Text className={`text-xs ${category === item ? 'text-[#A7C8BC]' : 'text-gray-400'}`}>
                    {item}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text className="mb-2 text-xs font-semibold text-gray-300">Title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Example: iPhone 15 Pro, excellent condition"
              placeholderTextColor={BECHO_COLORS.textMuted}
              maxLength={90}
              className="mb-4 rounded-lg border border-[#27343D] bg-[#0B1117] px-3 py-3 text-white"
              accessibilityLabel="Listing title"
            />
            <Text className="mb-2 text-xs font-semibold text-gray-300">Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Condition, age, included accessories…"
              placeholderTextColor={BECHO_COLORS.textMuted}
              multiline
              maxLength={1200}
              textAlignVertical="top"
              className="mb-4 min-h-28 rounded-lg border border-[#27343D] bg-[#0B1117] px-3 py-3 text-white"
              accessibilityLabel="Listing description"
            />
            <Text className="mb-2 text-xs font-semibold text-gray-300">
              Price (₹)
            </Text>
            <TextInput
              value={price}
              onChangeText={setPrice}
              placeholder="0"
              placeholderTextColor={BECHO_COLORS.textMuted}
              keyboardType="decimal-pad"
              className="rounded-lg border border-[#27343D] bg-[#0B1117] px-3 py-3 text-white"
              accessibilityLabel="Price"
            />
          </View>
        )}

        {step === 1 && (
          <View className="rounded-xl border border-[#27343D] bg-[#121B23] p-4">
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-white">Photos</Text>
              <Text className="text-xs text-gray-500">{photos.length}/{MAX_PHOTOS}</Text>
            </View>
            <Text className="mb-3 text-xs leading-5 text-gray-400">
              Add clear photos from different angles. The first photo is the cover.
            </Text>
            <View className="mb-3 flex-row" style={{ gap: 10 }}>
              <TouchableOpacity
                onPress={openCamera}
                disabled={photos.length >= MAX_PHOTOS}
                accessibilityRole="button"
                accessibilityLabel="Open camera"
                className="flex-1 flex-row items-center justify-center rounded-lg border border-dashed border-[#7FA99A]/40 bg-[#7FA99A]/5 py-4"
                style={{ opacity: photos.length >= MAX_PHOTOS ? 0.5 : 1 }}
              >
                <Ionicons name="camera-outline" size={20} color={BECHO_COLORS.primary} />
                <Text className="ml-2 text-sm font-semibold text-[#A7C8BC]">Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void pickPhotos()}
                disabled={photos.length >= MAX_PHOTOS}
                accessibilityRole="button"
                accessibilityLabel="Choose photos from gallery"
                className="flex-1 flex-row items-center justify-center rounded-lg border border-dashed border-[#7FA99A]/40 bg-[#7FA99A]/5 py-4"
                style={{ opacity: photos.length >= MAX_PHOTOS ? 0.5 : 1 }}
              >
                <Ionicons name="images-outline" size={20} color={BECHO_COLORS.primary} />
                <Text className="ml-2 text-sm font-semibold text-[#A7C8BC]">Gallery</Text>
              </TouchableOpacity>
            </View>

            <View className="mb-6" onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
              {photos.length === 0 ? (
                <View className="items-center rounded-xl border border-[#27343D] bg-[#0f172a] py-8">
                  <Ionicons name="image-outline" size={28} color={BECHO_COLORS.textMuted} />
                  <Text className="mt-2 text-xs text-gray-500">No photos yet</Text>
                </View>
              ) : (
                <View className="flex-row flex-wrap" style={{ gap: GRID_GAP }}>
                  {photos.map((photo, index) => (
                    <View
                      key={`${photo.uri}-${index}`}
                      className="overflow-hidden rounded-xl"
                      style={{ width: tileSize, height: tileSize }}
                    >
                      <Image source={{ uri: photo.uri }} className="h-full w-full" resizeMode="cover" />
                      {index === 0 && (
                        <View className="absolute bottom-1 left-1 rounded-full bg-black/70 px-2 py-0.5">
                          <Text className="text-[10px] font-bold text-white">Cover</Text>
                        </View>
                      )}
                      <TouchableOpacity
                        onPress={() => setPhotos((current) => current.filter((_, i) => i !== index))}
                        className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/70"
                        accessibilityLabel="Remove photo"
                      >
                        <Ionicons name="close" size={14} color="white" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-white">Pickup location</Text>
              <TouchableOpacity
                onPress={() => void detectLocation()}
                disabled={locating}
                className="flex-row items-center rounded-full bg-[#7FA99A]/10 px-3 py-2"
              >
                {locating ? (
                  <ActivityIndicator size="small" color={BECHO_COLORS.primary} />
                ) : (
                  <>
                    <Ionicons name="locate-outline" size={15} color={BECHO_COLORS.primary} />
                    <Text className="ml-1 text-xs font-semibold text-[#A7C8BC]">Use GPS</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
            <TextInput
              value={city}
              onChangeText={setCity}
              placeholder="City"
              placeholderTextColor={BECHO_COLORS.textMuted}
              className="mb-3 rounded-lg border border-[#27343D] bg-[#0B1117] px-3 py-3 text-white"
              accessibilityLabel="City"
            />
            <TextInput
              value={locality}
              onChangeText={setLocality}
              placeholder="Neighborhood or area"
              placeholderTextColor={BECHO_COLORS.textMuted}
              className="rounded-lg border border-[#27343D] bg-[#0B1117] px-3 py-3 text-white"
              accessibilityLabel="Neighborhood"
            />
          </View>
        )}

        {step === 2 && (
          <View className="rounded-xl border border-[#27343D] bg-[#121B23] p-4">
            <Text className="text-base font-bold text-white">Ready to publish?</Text>
            <Text className="mb-4 mt-1 text-sm text-gray-400">
              Check your details before your listing goes live.
            </Text>
            {photos[0] && (
              <Image source={{ uri: photos[0].uri }} className="mb-4 h-48 w-full rounded-xl" resizeMode="cover" />
            )}
            <Text className="text-lg font-extrabold text-[#8DB6A7]">
              ₹{Number(price || 0).toLocaleString('en-IN')}
            </Text>
            <Text className="mt-1 text-base font-bold text-white">{title || 'Your listing title'}</Text>
            <Text className="mt-2 text-xs text-gray-400">{category} · {city || 'Add city'}</Text>
            <Text className="mt-3 text-sm leading-5 text-gray-300">
              {description || 'No description added.'}
            </Text>
            <View className="mt-4 flex-row items-center rounded-lg bg-[#7FA99A]/10 p-3">
              <Ionicons name="shield-checkmark-outline" size={17} color={BECHO_COLORS.primary} />
              <Text className="ml-2 flex-1 text-xs leading-4 text-emerald-200">
                Keep conversations and payments on trusted channels. Never share verification codes.
              </Text>
            </View>
          </View>
        )}

        <View className="mt-5 flex-row">
          {step > 0 && (
            <TouchableOpacity
              onPress={() => setStep((current) => current - 1)}
              className="mr-3 flex-1 items-center rounded-xl border border-white/15 py-3.5"
            >
              <Text className="font-semibold text-gray-300">Back</Text>
            </TouchableOpacity>
          )}
          {step < 2 ? (
            <TouchableOpacity
              onPress={() => {
                if (validateStep()) setStep((current) => current + 1);
              }}
              className="flex-1 items-center rounded-lg bg-[#7FA99A] py-3.5"
            >
              <Text className="font-bold text-[#0B1713]">Continue</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => void publishListing()}
              disabled={submitting}
              className="flex-1 flex-row items-center justify-center rounded-lg bg-[#7FA99A] py-3.5"
            >
              {submitting && <ActivityIndicator size="small" color="#052e16" />}
              <Text className={`font-bold text-[#0B1713] ${submitting ? 'ml-2' : ''}`}>
                {submitting ? 'Publishing…' : 'Publish listing'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
      {cameraOpen && (
        <MultiShotCamera
          existingCount={photos.length}
          maxPhotos={MAX_PHOTOS}
          onDone={handleCameraDone}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
}
