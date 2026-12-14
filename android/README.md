# Al-Ittihad Android prototype

This is an isolated Android wrapper for the existing mobile pricing-board page.

## Safety boundary

- Work happens on `feature/android-adhan-prototype` only.
- The published website, Render service, desktop layout, and existing PWA files are not changed by this prototype.
- The app initially loads the existing mobile page:
  `https://alittihad1977.github.io/pricing-server/asd.html`

## Current prototype scope

- Native Android application shell using WebView.
- Existing website remains the source of the current mobile interface.
- GitHub Actions builds a debug APK and uploads it as a workflow artifact.

## Adhan implementation status

Full adhan playback while the app is backgrounded or the screen is off is **not implemented yet**. It needs a properly sourced audio file and Android-native alarm/audio handling, including exact-alarm and foreground-playback behavior appropriate to supported Android versions. Do not describe this shell APK as having full adhan functionality until that work is implemented and tested on a physical device.

## Build

From this directory, with Android SDK installed and Gradle available:

```sh
gradle assembleDebug
```

The debug APK is created at:
`app/build/outputs/apk/debug/app-debug.apk`
