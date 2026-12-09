# Expo HAS CHANGED

This project runs **Expo SDK 58** (upgraded from SDK 54 in December 2026, because the
App Store Expo Go only runs the newest SDK). Read the exact versioned docs at
https://docs.expo.dev/versions/v58.0.0/ before writing any code.

Notes from the upgrade:

- Expo Router no longer depends on React Navigation. Import tab types from `expo-router/tabs`
  and native tabs from `expo-router/native-tabs`, never from `@react-navigation/*`.
- There is no `.npmrc`. Do not add `legacy-peer-deps=true` back: it stops npm installing
  the `ws` 8 peer that `expo start --tunnel` needs, and the tunnel then fails to start.
- To open the app in Expo Go, run `npx expo start --go` from this folder (add `--tunnel` when
  the phone cannot reach this computer). Without `--go` it starts in development-build mode,
  because `expo-dev-client` is installed, and Expo Go cannot open that QR code.
