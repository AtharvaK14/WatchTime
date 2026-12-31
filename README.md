<div align="center">

<img src="assets/icon.png" alt="WatchTime logo" width="112" />

# WatchTime

**A local-first TV and movie tracker.**<br/>
Know what to watch next, what's coming up, and keep your whole library on your own device.

![Android 7.0+](https://img.shields.io/badge/Android-7.0%2B-3DDC84?logo=android&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Capacitor 8](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Local-first](https://img.shields.io/badge/local--first-no%20account%20%C2%B7%20no%20ads-FF4433)

[Features](#features) · [How it works](#how-it-works) · [Getting started](#getting-started) · [Project structure](#project-structure) · [Privacy](#privacy) · [Copyright](#copyright)

</div>

<br/>

<table align="center">
  <tr>
    <td align="center"><img src="docs/screenshots/home.jpg" width="160" alt="Home: Up Next" /></td>
    <td align="center"><img src="docs/screenshots/shows.jpg" width="160" alt="Shows library" /></td>
    <td align="center"><img src="docs/screenshots/movies.jpg" width="160" alt="Movies library" /></td>
    <td align="center"><img src="docs/screenshots/discover.jpg" width="160" alt="Discover" /></td>
    <td align="center"><img src="docs/screenshots/for-you.jpg" width="160" alt="For You recommendations" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Home</b><br/>Up Next</sub></td>
    <td align="center"><sub><b>Shows</b><br/>Library &amp; progress</sub></td>
    <td align="center"><sub><b>Movies</b><br/>Watched &amp; watchlist</sub></td>
    <td align="center"><sub><b>Discover</b><br/>Trending &amp; search</sub></td>
    <td align="center"><sub><b>For You</b><br/>Taste-based picks</sub></td>
  </tr>
</table>

## About

WatchTime started as a replacement for TV Time, which shut down in July 2026. It tracks episodes and movies, works out what you should watch next, and tells you when something in your library comes out.

There is no server and no account. Your library lives in the device's IndexedDB, and the app talks directly to TMDB, OMDb and TVmaze using your own free API keys. It runs as a web app and, through Capacitor, as a native Android app with notifications and home-screen widgets.

## Features

| | Feature | Android | Web |
|---|---|:---:|:---:|
| 📺 | **Up Next**: Watch Next, Haven't Watched For a While, Haven't Yet Started and Stopped Watching, worked out from your real watch history | ✅ | ✅ |
| 🗓️ | **Coming Up**: upcoming episodes for shows you follow, and watchlist movies releasing this month tagged *In Theaters* or *Digital Release* | ✅ | ✅ |
| 🎬 | **Movies**: watched list, watchlist and rewatch counts | ✅ | ✅ |
| 🔎 | **Mood search**: describe what you feel like watching in plain English; runs on-device | ✅ | ✅ |
| ✨ | **For You**: recommendations from a taste profile of your genres, completion rate, rewatches and language | ✅ | ✅ |
| 🧭 | **Discover**: trending, upcoming and newly-at-home titles, with one search box for titles or moods | ✅ | ✅ |
| 📡 | **Where to watch**: streaming providers for your region; tapping one opens the title in that service's app or site | ✅ | ✅ |
| ⭐ | **Ratings**: TMDB user score and IMDb everywhere, Rotten Tomatoes for movies | ✅ | ✅ |
| 📊 | **Stats**: total TV and movie time, episodes and movies watched | ✅ | ✅ |
| 🔔 | **Release notifications**: new episodes, whole-season drops, theatrical and digital movie releases, with the poster | ✅ | — |
| 🧩 | **Home-screen widgets**: Up Next and Coming Up, marking episodes watched from the widget | ✅ | — |
| 📥 | **TV Time import**: JSON or GDPR CSV export, with title matching you can confirm | ✅ | ✅ |
| 💾 | **Backup & restore**: the whole library in one file | ✅ | ✅ |
| ♻️ | **Survives a reinstall**: Android's own backup carries a snapshot of the library, restored automatically on first launch | ✅ | — |
| 🗄️ | **Automatic backups**: daily or weekly to a folder on the device, newest 7 kept, restorable from Settings. "Back up now" also saves a copy to Downloads that an uninstall leaves in place | ✅ | — |
| ⬆️ | **Update notices**: a weekly check for a newer release, with a banner; the Android app can download and install it | ✅ | ✅ |

## How it works

### Architecture

Everything runs on the device. The only outbound traffic is the app calling public APIs with your keys, plus a one-time model download for mood search.

```mermaid
flowchart TB
    subgraph Device["📱 On your device"]
        UI["React UI<br/>Home · Shows · Movies · Discover · For You"]
        Logic["Domain logic<br/>Up Next · Coming Up · Mood search · Taste profile"]
        DB[("IndexedDB<br/>Dexie")]
        Model["Embeddings<br/>Transformers.js · WASM"]
        Native["Android shell · Capacitor<br/>notifications · widgets · app launcher"]
        UI <--> Logic
        Logic <--> DB
        Logic --> Model
        Logic --> Native
    end

    subgraph Cloud["☁️ Public APIs"]
        direction LR
        TMDB["TMDB · your key<br/>metadata, release dates,<br/>where to watch, trailers"]
        OMDb["OMDb · your key, optional<br/>IMDb + RT ratings"]
        TVmaze["TVmaze · no key<br/>episode runtimes"]
        HF["Hugging Face<br/>model, downloaded once"]
    end

    Logic --> TMDB & OMDb & TVmaze
    Model -.-> HF
```

### Up Next

Every show in the library lands in exactly one place, decided from watch history and release dates rather than an imported status flag. Rewatching old episodes never counts as progress, and a new season brings back a show you were caught up on, but not one you had abandoned midway.

```mermaid
flowchart TB
    S([Show in your library]) --> A[/"You marked it<br/>Stopped Watching?"/]
    A -- yes --> STOP["🛑 Stopped Watching"]
    A -- no --> B[/"Watched any<br/>episode yet?"/]
    B -- no --> NS["🆕 Haven't Yet Started"]
    B -- yes --> C[/"Unseen released<br/>episode left?"/]
    C -- no --> CU["✔️ Caught up<br/>next one shows in Coming Up"]
    C -- yes --> D[/"New release while<br/>you were caught up?"/]
    D -- yes --> WN["▶️ Watch Next"]
    D -- no --> E[/"Progress in the last<br/>60 days? (adjustable)"/]
    E -- yes --> WN
    E -- no --> ST["⏸️ Haven't Watched For a While"]
```

### Mood search

Runtime limits and negations are parsed deterministically, so the model only ever embeds what you want included. On Home it ranks your own library; on Discover it first retrieves candidates from TMDB, then re-ranks them on the device.

```mermaid
flowchart TB
    Q["'slow burn and unsettling, not found footage, under 90 minutes'"]
    Q --> P["Parse runtime limits and negations<br/>plain code, no model"]
    P --> E["Embed what's left on device<br/>all-MiniLM-L6-v2"]
    E -- on Home --> L["Rank your library<br/>by similarity"]
    E -- on Discover --> R["Retrieve from TMDB by keywords + genres,<br/>then re-rank on device"]
    L & R --> X["Drop anything close to a negation<br/>→ results with matched mood tags"]
```

### Release notifications

Local notifications, not push. The schedule is rebuilt from the library on launch, on resume, after each sync and whenever you watch, stop, resume, add or remove something, so it always matches what you follow.

Only shows you're actively following are announced: ones in Watch Next, or ones you're caught up on and waiting for, however long the wait. Shows under Haven't Yet Started, Haven't Watched For a While or Stopped Watching get no alerts, even when a new season comes out. Each release is judged as of its own release date, so a show that will have gone quiet by then isn't announced.

```mermaid
flowchart TB
    LIB["Shows you're actively following<br/>and library movies"] --> EV{"What arrived<br/>that day?"}
    EV -- whole season --> ONE["One alert:<br/>'Season 2 is now available'"]
    EV -- weekly episode --> EACH["One alert per episode"]
    EV -- movie --> MOV["One alert each:<br/>in cinemas · at home"]
    ONE & EACH & MOV --> PREF["Your categories<br/>+ Android permission"]
    PREF --> OS["Android posts it with the poster;<br/>tap opens the title"]
```

## Tech stack

| Layer | Tools |
|---|---|
| App | React 19, TypeScript, Vite |
| Storage | Dexie.js over IndexedDB |
| Native | Capacitor 8; Java plugins for notifications, widgets and the streaming launcher |
| On-device ML | Transformers.js, `all-MiniLM-L6-v2` (int8, ~25 MB), ONNX Runtime WASM |
| Data | TMDB (metadata, release dates, where to watch via JustWatch), OMDb (ratings), TVmaze (runtimes), YouTube (trailer playback, listed by TMDB) |
| Tooling | oxlint, tsx scenario checks |

## Getting started

**You need:** Node 20+ and a free [TMDB API key](https://www.themoviedb.org/settings/api). An [OMDb key](https://www.omdbapi.com/apikey.aspx) is optional and adds IMDb and Rotten Tomatoes ratings. TVmaze needs no key.

```bash
git clone https://github.com/AtharvaK14/WatchTime.git
cd WatchTime
npm install
npm run dev
```

Open the URL Vite prints. A short first-run wizard asks for the keys, which are stored only on your device.

### Getting the API keys

The wizard and Settings → API keys show these same steps, with copy buttons for the form answers.

**TMDB (required)**

1. Create a free account at [themoviedb.org/signup](https://www.themoviedb.org/signup) and click the link in the verification email.
2. Log in at [themoviedb.org/login](https://www.themoviedb.org/login). The API page shows "You don't have permission to access this page" if you aren't logged in.
3. Open [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) (profile icon → Settings → API). Under "Request an API Key" follow the link, choose **Developer**, and accept the terms of use.
4. Fill in the application form. Every field is required:

   | Field | What to enter |
   | --- | --- |
   | Type of Use | Personal |
   | Application Name | WatchTime |
   | Application URL | `https://localhost` (or a web page of your own) |
   | Application Summary | Personal, non-commercial use. I use the WatchTime app to keep track of the TV shows and movies I watch. It looks up titles, posters and episode lists from TMDB with my own key. |
   | Contact details (name, email, phone, address) | Your own |

5. Submit. The key appears right away on the same page. Copy the 32-character **API Key**, not the longer "API Read Access Token".

TMDB's form isn't built for phones; use a computer or your browser's "Desktop site" mode.

**OMDb (optional)**

1. Open [omdbapi.com/apikey.aspx](https://www.omdbapi.com/apikey.aspx) and select **FREE! (1,000 daily limit)**. No account is needed.
2. Fill in the four required fields:

   | Field | What to enter |
   | --- | --- |
   | Email | Your own; the key is sent there |
   | First Name / Last Name | Your own |
   | Use | Personal, non-commercial use: showing IMDb and Rotten Tomatoes ratings in WatchTime, an app I use to track the TV shows and movies I watch. |

3. Submit, then click the activation link in the email OMDb sends. The key doesn't work until you do. Outlook, Hotmail and Yahoo addresses can take up to an hour.

### Android

Requires Android Studio and JDK 21. The app targets Android 16 (API 36) and runs on Android 7.0 (API 24) and up.

```bash
npm run cap:sync   # build the web app and copy it into android/
npm run cap:open   # open the project in Android Studio
```

Android Studio's Run button installs a debug build. That is a separate app, "WatchTime Debug" (`com.indie.watchtime.debug`), with its own empty library, and it sits beside the real one.

To put a local build on a phone that has your real library, build it with the release key and install it as an update:

```bash
cd android && ./gradlew :app:assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

If Android refuses because the signatures differ, do not uninstall the app to get past it. Uninstalling deletes the library.

### Releasing

The version is set in one place, `"version"` in `package.json`. The Android build reads `versionName` and `versionCode` from it, and the in-app update check compares against it.

1. Set `"version"` in `package.json` to the new `MAJOR.MINOR.PATCH` and commit.
2. Tag that commit with `v` plus the version and push the tag:

   ```bash
   git tag v1.2.0
   git push origin v1.2.0
   ```

The [release workflow](.github/workflows/release.yml) then builds the web bundle, builds and signs the APK, checks that its `versionName` matches the tag, and attaches it to a GitHub Release with generated notes. It needs four repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The keystore must be the one earlier releases were signed with, or installed copies cannot update. A local release build reads the same values from the untracked `android/keystore.properties`.

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | Lint with oxlint |
| `npm run check:watch-next` | Scenario checks for the Up Next categories |
| `npm run check:coming-up` | Scenario checks for Coming Up and release tags |
| `npm run check:notifications` | Scenario checks for release detection, using TMDB data |
| `npm run check:notification-eligibility` | Scenario checks for which shows may be announced |
| `npm run check:season-association` | Scenario checks that seasons stay with their own show |
| `npm run check:streaming` | Provider-name normalisation checks |
| `npm run check:title-search` | Checks for the order and paging of title search results, and the TMDB user score |
| `npm run check:trailers` | Checks for which trailers the details page shows, and the requests it makes |
| `npm run check:backup` | Scenario checks for automatic backups: retention, scheduling, failed writes, the reinstall snapshot and its keys file, and export and restore round trips |
| `npm run check:updates` | Scenario checks for version comparison and reading GitHub's release response |
| `npm run build:mood-vocabulary` | Rebuild the precomputed mood-tag embeddings |
| `npm run cap:sync` / `cap:open` | Sync and open the Android project |

## Project structure

```
src/
├── pages/            Home, Shows (Library), Movies, Discover (AddTitle), For You, Settings, Diagnostics
├── components/       Details panels, search, onboarding, notification settings, poster cards
├── lib/
│   ├── watchNext.ts      Up Next categories
│   ├── comingUp.ts       Upcoming episodes and Releasing this month
│   ├── releaseState.ts   What "newly available" means, shared by lists and notifications
│   ├── episodeSync.ts    Episode cache and refresh rules
│   ├── moodSearch/       Parsing, embeddings, library index, TMDB discovery
│   ├── recommend/        Watch signals, taste profile, For You sections
│   ├── notifications/    Release events, scheduling, permissions
│   ├── autoBackup/       Scheduled backups to the app-owned folder, retention, restore list
│   ├── updates/          Version comparison, the GitHub release check, the Android installer bridge
│   ├── streaming/        Where-to-watch providers and app launching
│   └── widget/           Snapshot and sync for the Android widgets
├── importer/         TV Time JSON and CSV import
├── db.ts             Dexie schema, the single source of truth
└── tmdb.ts · omdb.ts · tvmaze.ts   API clients
android/              Capacitor project, plus native notify/, widget/, stream/ and update/ plugins
.github/workflows/    The tag-triggered release build
scripts/              Scenario checks and build helpers
docs/                 Privacy policy, README screenshots, and notes on backups and updates
```

## Privacy

WatchTime collects nothing. Your library, watch history and API keys stay on your device. Network requests go straight from the device to TMDB, OMDb and TVmaze using your own keys. Trailer thumbnails and playback on a title's page come from YouTube, through its privacy-enhanced player. Two more requests carry nothing about you: a one-time model download from the Hugging Face Hub if you use mood search, and a weekly check of this repository's latest release on GitHub. No accounts, analytics or ads.

Automatic backups are written to a folder on the device. "Back up now" also saves a copy without your API keys to `Downloads/WatchTime`. On Android, a snapshot of the library is also left where Android's own backup can take it, if you have that turned on in the phone's settings; your API keys go with it only when the phone has a screen lock, so the backup is end-to-end encrypted. The app itself sends it nowhere. Full policy: [`docs/privacy.html`](docs/privacy.html).

## Acknowledgements

- Metadata, images and release dates from [TMDB](https://www.themoviedb.org/). *This product uses the TMDB API but is not endorsed or certified by TMDB.*
- Streaming availability from [JustWatch](https://www.justwatch.com/), via TMDB.
- Ratings from [OMDb](https://www.omdbapi.com/) and episode runtimes from [TVmaze](https://www.tvmaze.com/).
- On-device embeddings with [Transformers.js](https://github.com/huggingface/transformers.js) and [`all-MiniLM-L6-v2`](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

## Copyright

Copyright © 2026 Atharva Kadam. All rights reserved.

The source is public so you can read it and build it for your own personal use. No other rights are granted: you may not distribute, publish, or sell it, or any app built from it, in whole or in part, on an app store or anywhere else, without written permission. The WatchTime name and logo may not be used for other apps.
