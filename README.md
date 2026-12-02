# Splashcam

Beta mobile app for a phone mounted on a mini hoop. It records sessions, logs shots, builds a shot chart, and keeps a social showcase. The shot-detection model is not in the app yet.

## Run

```bash
npm install
npm test
npm run web
```

`npm start` opens the Expo dev server for Expo Go, Android, or iOS.

## Shot detector

Recording talks only to `ShotDetector` (`src/detection/ShotDetector.ts`). `createShotDetector()` returns `MockShotDetector`, which emits simulated shots while the camera is recording. Replace that function with a trained model that implements the same interface. Callers should not change.

The mock tags swishes, bank shots, and trick shots. Timed modes mark a make in the last two seconds as a buzzer-beater. Highlight clips store a release-to-net window at half speed and export a 1080×1920 card for TikTok, Reels, and Shorts.

## Data

Profiles, sessions, clips, friends, leagues, and training metadata are stored on the device with AsyncStorage. Set these to sync one JSON document to Supabase and to upload training manifests:

```bash
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

`supabase/schema.sql` is the relational shape and the `training-clips` bucket. Without the keys, export still downloads or shares the files.

## Training mode

The Account tab toggles Training Mode. It hides the tab bar and scoring, records clips with device and optional hoop/lighting labels, and can export or bulk-upload them. Turning it off restores the rest of the app.

## Game modes

Free Shoot, Around the World, HORSE, Timed, 3-Point Contest, and Head-to-Head. Head-to-head plays async rounds on one phone. The live room is a stub in `src/services/realtime.ts`.
