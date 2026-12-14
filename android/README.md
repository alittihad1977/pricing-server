# Al-Ittihad Android prototype

An isolated Android wrapper for the existing mobile pricing-board page.

## Safety boundary
- All work is on `feature/android-adhan-prototype`.
- The published website, Render service, desktop layout, and existing PWA files are untouched.
- The app loads the existing mobile page: `https://alittihad1977.github.io/pricing-server/asd.html`.

## Native adhan prototype
- Uses Aleppo coordinates (36.2021, 37.1343), Asia/Damascus, AlAdhan method 3 and school 0.
- Schedules the five daily prayer alarms with Android exact alarms.
- Uses a foreground media-playback service so audio can continue with the screen off.
- Rebuilds today's remaining schedule after an alarm and after device reboot.
- Downloads the candidate CC0 recording at build time from Wikimedia Commons. The recording is 2m34s and is dedicated under CC0 1.0:
  https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg
- Recording has not been auditioned in this environment; confirm the sound is suitable before public release.

## Important limitations
This is still an experimental prototype. Exact-alarm access must be granted by the user. Device-specific battery restrictions and Android background-start rules require physical-device testing. The app must not be described as production-ready until tested with the screen off and after reboot.

## Build
From this directory with Android SDK and Gradle installed:

```sh
gradle assembleDebug
```

The debug APK is created at `app/build/outputs/apk/debug/app-debug.apk`.
