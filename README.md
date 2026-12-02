# Splashcam

Beta mobile app for a phone mounted on a mini hoop. It tracks a black and grey ball, scores the distance, logs sessions, and keeps a social showcase.

## Run

```bash
npm install
npm test
npm start
```

`npm start` opens the Expo dev server for the iPhone. It advertises this computer's Wi-Fi address, not localhost, and signs the project anonymously so Expo Go can open it. Keep the phone and the computer on the same Wi-Fi, then scan the QR code in Expo Go. `npm run web` is only the browser preview.

## Shot detector

Recording talks to `ShotDetector` (`src/detection/ShotDetector.ts`). `createShotDetector()` returns `VisionShotDetector`, which reads camera stills and finds the ball in `src/vision/ballTracker.ts` by luminance and roundness. Distance comes from how large the ball appears. A make released at 4 feet or closer scores 2. Farther makes score 3. Replace that function to swap the tracker. `MockShotDetector` stays for tests.

Timed modes mark a make in the last two seconds as a buzzer-beater. Highlight clips store a release-to-net window at half speed and export a 1080×1920 card for TikTok, Reels, and Shorts. The tracked session samples stills instead of a video file, because a recording blocks the stills the tracker needs.

## Data

Profiles, sessions, clips, friends, leagues, and training metadata are stored on the device with AsyncStorage. Set these to sync one JSON document to Supabase and to upload training manifests:

```bash
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

`supabase/schema.sql` is the relational shape and the `training-clips` bucket. Without the keys, export still downloads or shares the files.

## Training mode

The Account tab toggles Training mode. The phone's front camera stays in the app and draws a green outline around the black and grey ball, with the detection confidence. That outline is on the training camera. Home recording still scores from the tracker and keeps the scoreboard. Exit training mode to restore the rest of the app. `npm start` opens the Expo dev server.

## Game modes

Free Shoot, Around the World, HORSE, Timed, 3-Point Contest, and Head-to-Head. Head-to-head plays async rounds on one phone. The live room is a stub in `src/services/realtime.ts`.
