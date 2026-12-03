# Flōw

Flōw is a mobile-first productivity app for organizing study work, personal routines, and focused work sessions. It combines academic records, tasks, habits, notes, a calendar, and streak tracking in one Expo and React Native application.

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Firebase setup](#firebase-setup)
- [Environment variables](#environment-variables)
- [Future improvements](#future-improvements)
- [License and acknowledgements](#license-and-acknowledgements)

## Overview

Flōw is built with Expo and React Native, with Expo Router handling app navigation. Users sign in with Firebase Authentication; the app stores user-owned records in Cloud Firestore and listens for changes to those records.

The app is organized around **Study** and **Personal** workspaces, with a home dashboard for quick access to the calendar, focus timer, and streak summary.

## Features

### Academic management

- Create and edit subjects with attendance percentages.
- Track assignments by subject, due date, and completion status.
- Create and edit notes in the Study workspace, with pinning and color options.
- View assignments and study events in the calendar.

### Personal productivity

- Create tasks with optional due dates; filter tasks by all, today, or upcoming.
- Create habits using the available activity types and mark them complete for the day.
- Create and edit notes in the Personal workspace, with pinning and color options.
- Save habit and task reminder preferences. These are stored preferences; the current app does not schedule operating-system notifications.

### Time management

- Use focus, short-break, and long-break timer phases. Durations can be edited and are saved locally on the device.
- Pause, resume, reset, or skip a timer phase. The timer advances through short breaks and a long break after four completed focus sessions.
- Receive sound and haptic feedback when a timer phase completes, where supported.
- View tasks, assignments, and events in a monthly calendar, with Study and Personal filters.
- Review current and longest streaks, weekly completion status, and a monthly streak calendar.
- See a streak summary in an iOS home-screen widget. Android widget support is not configured in the current app.

## Screenshots

Add your screenshots to the `screenshots/` directory using these filenames, or update the paths below to match your image names:

| Screen | Placeholder |
| --- | --- |
| Home dashboard | `screenshots/home-dashboard.png` |
| Study workspace | `screenshots/study-management.png` |
| Personal workspace | `screenshots/personal-productivity.png` |
| Focus timer | `screenshots/focus-timer.png` |
| Calendar | `screenshots/calendar.png` |
| Streak tracking | `screenshots/streaks.png` |

<!-- Replace these placeholders with captured app screenshots when available. -->

![Home dashboard](screenshots/home-dashboard.png)
![Study workspace](screenshots/study-management.png)
![Personal workspace](screenshots/personal-productivity.png)
![Focus timer](screenshots/focus-timer.png)
![Calendar](screenshots/calendar.png)
![Streak tracking](screenshots/streaks.png)

## Technology stack

| Area | Technologies |
| --- | --- |
| Application | Expo SDK 58, React Native 0.88, React 19, TypeScript |
| Navigation | Expo Router |
| Authentication and data | Firebase Authentication and Cloud Firestore (Firebase JS SDK) |
| Local persistence | AsyncStorage |
| OAuth flow | Expo AuthSession and Expo WebBrowser |
| Timer feedback | Expo Audio, Expo Haptics, and React Native SVG |
| iOS widget | Expo Widgets and Expo UI |
| UI assets | Lucide React Native icons, Inter, and Playfair Display fonts |

## Project structure

```text
.
├── assets/                   # App artwork and timer completion sound
├── src/
│   ├── app/                  # Expo Router screens and root layout
│   ├── auth/                 # Firebase app, Auth, and Firestore initialization
│   ├── components/           # Shared dashboard and swipe-to-delete UI
│   ├── context/              # App data, focus timer, toast, and streak helpers
│   ├── tasks/                # Streak widget background task
│   └── widgets/              # Streak widget implementation and updater
├── app.json                  # Expo app and plugin configuration
├── eas.json                  # Development, preview, and production build profiles
├── firebase.json             # Firebase CLI configuration
├── firestore.rules           # Firestore access and data validation rules
├── google-services.json      # Android Firebase client configuration
├── package.json              # Dependencies and npm scripts
└── .env.example              # Environment variable names; values are blank
```

The main routes are `auth`, `home`, `study`, `personal`, `calendar`, `focus-timer`, `streaks`, and `note-editor`.

## Getting started

### Prerequisites

- Node.js and npm.
- A Firebase project configured as described in [Firebase setup](#firebase-setup).
- For native Google OAuth testing, an installed development or standalone build. Expo Go does not support the custom-scheme OAuth redirect flow reliably.

### Install and run

1. Install the project dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in the values for your Firebase project and Google OAuth clients. Do not commit `.env`.

   Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

   macOS or Linux:

   ```sh
   cp .env.example .env
   ```

3. Start the Expo development server:

   ```sh
   npx expo start
   ```

   The npm scripts also provide `npm run android`, `npm run ios`, and `npm run web`.

4. For native Google sign-in testing, build and install a development or standalone app so the `flow-productivity` scheme is registered with the operating system. The repository includes an EAS development profile in `eas.json`.

## Firebase setup

### Authentication

1. Create or select a Firebase project.
2. In Firebase Console, enable the Email/Password provider. Enable Google sign-in if you intend to use it, and configure its support email.
3. Register the Android app using the package name configured in `app.json`. Provide the SHA-1 fingerprints for the signing certificates used by your development and release builds in Firebase/Google Cloud settings.
4. Configure the matching iOS bundle ID and OAuth client if building for iOS.
5. Add the relevant Google OAuth client IDs to the environment variables below. The native app uses Expo AuthSession and exchanges the returned Google ID token for a Firebase credential. The web app uses Firebase Auth's Google popup flow.

Google OAuth setup depends on the platform client IDs, app identifiers, signing certificates, and redirect scheme matching your build. Expo Go is not suitable for testing this app's native OAuth redirect. Use a development or standalone build instead.

### Cloud Firestore

The app uses user-scoped document paths:

```text
users/{uid}/notes/{documentId}
users/{uid}/habits/{documentId}
users/{uid}/tasks/{documentId}
users/{uid}/subjects/{documentId}
users/{uid}/assignments/{documentId}
users/{uid}/events/{documentId}
users/{uid}/streak/{documentId}
users/{uid}/dailyCompletions/{documentId}
users/{uid}/settings/reminders
```

The `uid` is the authenticated Firebase user's UID. The checked-in `firestore.rules` restricts access to the signed-in owner and validates supported document fields; it does not grant unrestricted public access. Review and deploy rules to the intended Firebase project before using the app:

```sh
firebase deploy --only firestore:rules
```

This command requires the Firebase CLI to be installed and authenticated, with the correct Firebase project selected.

## Environment variables

The `.env.example` file lists these variables with blank values. Add your own project values locally; this README intentionally contains no credentials.

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Firebase app configuration |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Authentication domain |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project containing the app data |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | Firebase app identifier |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase project messaging sender identifier |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase project storage bucket configuration |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google OAuth web client ID from the project template; web sign-in currently uses Firebase's popup provider |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google OAuth client ID selected by the native iOS AuthSession flow |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Google OAuth client ID selected by the native Android AuthSession flow |

The app requires the Firebase API key, auth domain, project ID, and app ID to initialize Firebase. The Firebase sender ID and storage bucket are also read into the Firebase configuration. Google client IDs are needed for Google sign-in setup. `EXPO_PUBLIC_` values are included in the client app bundle; do not put private keys, service-account credentials, or OAuth client secrets in these variables.

For Android, keep `google-services.json` at the location configured in `app.json` and make sure it belongs to the same Firebase project and app identifier.

## Future improvements

These are possible follow-up ideas, not features currently implemented:

- Add automated tests for Firestore rules, data operations, and streak calculations.
- Improve recovery and user feedback when a cloud write or delete fails.
- Connect the saved reminder preferences to scheduled notifications.
- Add Android widget support to complement the existing iOS streak widget.
- Further streamline and document platform-specific Google sign-in configuration.

## License and acknowledgements

The repository includes an MIT license in [`LICENSE`](LICENSE). The license file contains the copyright notice for 650 Industries, Inc. (Expo); consult that file for the full terms and notices.

Flōw is built with Expo, React Native, Firebase, and the Expo SDK packages listed above. It also uses the Inter and Playfair Display font packages and Lucide React Native icons.
