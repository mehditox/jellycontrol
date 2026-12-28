# JellyControl

A dark-mode **Desktop (Windows & Linux via Electron)** and **Android (Capacitor)** control center for self-hosted **Seerr / Jellyseerr**, **Radarr**, **Sonarr**, **qBittorrent**, and **Jellyfin** stacks — with optional **rclone / Google Drive** mount telemetry.

> **Heads up:** This app was **vibe coded** end-to-end with AI assistance. It works cleanly for daily homelab use, though you should expect the occasional quirk and test before relying on it for anything critical.

## Features

- **Discover & Request (Seerr / Jellyseerr):** Search movies and TV shows, browse trending titles, and request in one tap with optional **Auto-Search** straight into Radarr/Sonarr.
- **Requests & Queue:** Manage active **qBittorrent** downloads (`v4` & `v5` `/stop`/`/start` APIs), priority bumps, deletions, Radarr/Sonarr queue warnings, and Seerr requests.
- **Library (Radarr & Sonarr):** Filter movies and series by downloaded, missing, or monitored status and trigger missing searches on demand.
- **System & Storage Telemetry:** One-tap health checks across all connected services, Jellyfin stats/active streams, and an optional `/gdrive-status` mount card (`Used`, `Free`, `VFS Cache %`, `Trash`).
- **Zero-CORS Native Networking:** Uses Electron Node IPC on desktop, `CapacitorHttp` on Android (with cleartext LAN/VPN IP support), and a dynamic Vite dev proxy in the browser.
- **Client-side Credentials:** Host IPs, ports, and API keys are stored strictly in local `localStorage` on your device — nothing is hardcoded.

## Quick Start

### Prerequisites
- Node.js 18+ (`npm`)
- For Android APK builds: Java 17+ and Android SDK (`ANDROID_HOME`)

### Development (Web UI + Dev Proxy)

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, go to **Settings**, set your server IP (LAN, Tailscale/VPN, or `localhost`), and paste your Seerr, Radarr, Sonarr, and Jellyfin API keys.

### Windows & Linux Desktop Build (Electron)

**Windows:**

```bash
npm install
npm run desktop:build:win
```

Generates `release/win-unpacked/JellyControl.exe` and a portable `.exe`.

**Linux (Ubuntu / Debian / Arch / Fedora):**

```bash
npm install
npm run desktop:build:linux
```

Generates `release/JellyControl-1.0.0-x64.AppImage` and `release/linux-unpacked/jellycontrol` (or launch directly with `npm run build && npm run desktop:dev`).

> On Linux systems with unprivileged user namespaces disabled, run the AppImage or unpacked binary with `--no-sandbox` if Chromium complains about `chrome-sandbox` permissions.

### Android APK Build (Capacitor)

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

On Windows PowerShell:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
npm.cmd run build
npx.cmd cap sync android
cd android
.\gradlew.bat assembleDebug
```

The APK is output to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Optional rclone Telemetry Endpoint (`/gdrive-status`)

If you also run an encrypted `rclone` mount on your server, the **System** view polls `GET http://<telemetry-host>:8097/gdrive-status` expecting JSON like:

```json
{
  "status": "ok",
  "mounted": true,
  "serviceActive": true,
  "cachePct": "0%",
  "cacheUsed": "0.2 GiB",
  "driveUsed": "661.3 GiB",
  "driveFree": "4.19 TiB",
  "driveTrashed": "50.5 GiB",
  "tokenLabel": "In production"
}
```

If you don't use this optional endpoint, Seerr, Radarr, Sonarr, qBittorrent, and Jellyfin all work independently.

## License

MIT
