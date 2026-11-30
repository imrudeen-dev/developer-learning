// Two installable variants of the same codebase:
//   preview     -> "Becho Dev"  (com.imrudeen.becho.dev), talks to the DEV Supabase project
//   production  -> "Becho"      (com.imrudeen.becho),     talks to the PROD Supabase project
// APP_VARIANT is set per build profile in eas.json. Everything else comes from app.json.
const IS_PREVIEW = process.env.APP_VARIANT === 'preview';

module.exports = ({ config }) => ({
  ...config,
  // expo-camera: the in-app multi-shot camera. We never record video, so no microphone permission.
  plugins: [...(config.plugins ?? []), ['expo-camera', { cameraPermission: 'Allow Becho to use your camera to photograph items you want to sell.', recordAudioAndroid: false }]],
  name: IS_PREVIEW ? 'Becho Dev' : config.name,
  scheme: IS_PREVIEW ? 'becho-dev' : config.scheme,
  android: {
    ...config.android,
    package: IS_PREVIEW ? 'com.imrudeen.becho.dev' : config.android.package,
  },
});
