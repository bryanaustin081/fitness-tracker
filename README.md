# IronIQ Training Tracker

A single-file workout tracker (strength and hypertrophy blocks, progressive overload targets, session logging, rest timer) that runs as a website and installs on your phone like an app.

**Live app:** https://bryanaustin081.github.io/fitness-tracker/

## What's in this repo

| File | What it is |
|------|------------|
| `index.html` | The whole app. No personal data inside. |
| `icon-180.png`, `icon-512.png`, `manifest.webmanifest` | Home screen icon and app settings. |
| `apps-script/Code.gs` | Optional Google Drive sync backend (Google Apps Script). |

## Privacy

- The site contains no workout data, no keys and no sync URLs. Your logs live in your browser storage and, if you turn on sync, in one file in your own Google Drive.
- Keep your Apps Script web app URL and KEY private. Anyone with both could read or write the sync file. Never commit them to this repo.
- `Code.gs` ships with a placeholder KEY (`change-me-to-a-private-phrase`). Set your real one only inside your Apps Script project.

## 1. Install on your phone

1. Open the live app address in **Safari** (iPhone) or **Chrome** (Android).
2. Tap Share, then **Add to Home Screen**, then **Add**.
3. Open it from the new IronIQ icon from now on. It runs full screen and keeps its data.

Do step 2 below inside the home screen app, not a browser tab. The home screen app and the browser keep separate storage.

## 2. Cloud sync across devices (optional, about 5 minutes)

Stores your data as one file in your Google Drive and merges every save, so two devices never overwrite each other.

1. Go to script.google.com and click **New project**.
2. Delete the default code and paste in all of `apps-script/Code.gs`.
3. Change `KEY = 'change-me-to-a-private-phrase'` to any private phrase (letters and numbers, no spaces). Save.
4. Click **Deploy > New deployment**, gear icon, choose **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, then **Authorize access**. If Google warns, click Advanced, then Go to (project), then Allow. It only creates and edits one file (`rebuild-tracker-state.json`) in your Drive.
6. Copy the **Web app URL** (ends in `/exec`).
7. In the tracker, open the menu (four-square button, top right), go to **Data > Cloud sync**, paste the URL and your KEY, and tap **Save & test**. Status should read "Sync is on".
8. Repeat step 7 on each device. The first device pushes its data up; later devices pull it down and merge.

## How syncing behaves

- Saves happen automatically a couple of seconds after you stop typing. The header chip reads **Synced** when it is in the cloud, **Saved on this device** if sync is off, and **cloud offline** if there is no connection (it catches up later).
- Opening the app pulls anything newer from your other devices.
- **Sync** in the menu, or **⟳ Save & Sync** on the Data tab, forces a push and pull right now.
- Each training day belongs to whichever device edited it last, so added, removed and unchecked sets all carry across.
- Loading a new training block on one device moves every device to it. Old blocks stay in Training history.

## Moving data from another copy

Data tab, **Copy** on the old copy. Then on the new one, paste and tap **Merge into this device**. Nothing gets overwritten. **Download backup** on the Data tab saves a file you can keep.

## Publishing an update

Replace `index.html` in this repo (github.com: open the file, **Add file > Upload files**, drop the new one, **Commit changes**). Pages refreshes within a minute and the app shows an update notice. Your data is separate and is never touched by an update. Every old version stays in the commit history.

When a new version carries a newer program:

- Sessions with anything logged stay exactly as they were.
- Sessions with nothing logged pick up the new exercises, sets and reps.
- You see a one-time "Program updated" message.

## Troubleshooting

- **"Could not connect"**: check the URL ends in `/exec`, access is **Anyone**, and the KEY matches exactly.
- **Changed the KEY or `Code.gs`?** In Apps Script: **Deploy > Manage deployments > pencil > Version: New version > Deploy**. The URL stays the same.
- **Phone shows old data?** Tap Sync. The Data tab shows the last push and pull times and any error text.
