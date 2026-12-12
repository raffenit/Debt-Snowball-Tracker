---
description: Deploy Debt Snowball Tracker to Home Assistant via HACS
tags: [deployment, hacs, home-assistant, release]
---

# HACS Deployment Workflow

## Overview

The Debt Snowball Tracker is distributed as a Home Assistant Lovelace custom card via HACS. The release pipeline goes:

```
Local dev → Git push → GitHub Release → HACS → Home Assistant
```

## Prerequisites

- GitHub CLI (`gh`) installed and authenticated (`gh auth login`)
- Push access to `raffenit/debt-snowball-tracker`
- HACS installed on your Home Assistant instance
- The custom repository already added to HACS (one-time setup)

## One-Time HACS Setup

If you haven't added this repo to HACS yet:

1. HA sidebar → **HACS** → **Frontend** → **Custom repositories**
2. Add `https://github.com/raffenit/debt-snowball-tracker`
3. Category: **Lovelace**
4. Install the card

## Automated Release (Recommended)

### Step 1: Commit and push your changes

```bash
git add .
git commit -m "feat: your change description"
git push origin main
```

### Step 2: Run the release script

```bash
cd /home/jewelshadow/Documents/Projects/debt-snowball-tracker
npm run release
```

This script will:
1. ✅ Verify `gh` is installed and authenticated
2. ✅ Run the full test suite (180 tests)
3. ✅ Build `dist/debt-snowball-card.js`
4. ✅ Create and push a git tag (e.g., `v1.0.0`)
5. ✅ Create a GitHub Release with the built file attached
6. ✅ Generate release notes from commits since last tag

**If `gh` is not installed:** The script prints install instructions.

### Step 3: Update via HACS (in Home Assistant UI)

1. HA sidebar → **HACS** → **Frontend**
2. Find **Debt Snowball Tracker**
3. Click **Update** (or the download icon)
4. Wait for download to complete

### Step 4: Clear cache and reload

**Option A — Hard refresh:**
- Open your Lovelace dashboard
- Press **Ctrl+Shift+R** (or Cmd+Shift+R on Mac)

**Option B — Full reload:**
1. HA sidebar → **Developer Tools** → **YAML**
2. Click **Reload UI**
3. Or: **Settings → System → Restart Home Assistant**

**Option C — Browser console (if cache is stubborn):**
```javascript
location.reload(true)
```

## Manual Release (Fallback)

If the script doesn't work for any reason:

```bash
# 1. Tag
git tag -a v1.0.1 -m "Release v1.0.1"
git push origin v1.0.1

# 2. Build
npm run build

# 3. Create release on GitHub web UI
#    - Go to https://github.com/raffenit/debt-snowball-tracker/releases
#    - Click "Draft a new release"
#    - Choose the tag you just pushed
#    - Upload `dist/debt-snowball-card.js` as a release asset
#    - Publish
```

## What HACS Expects

Defined in `hacs.json`:

```json
{
  "name": "Debt Snowball Tracker",
  "filename": "debt-snowball-card.js",
  "content_in_root": false
}
```

HACS downloads the release asset named `debt-snowball-card.js` and places it in:
```
config/www/community/debt-snowball-tracker/
```

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| Card doesn't update after HACS update | Browser cache | Ctrl+Shift+R or reload UI |
| Card shows "Custom element doesn't exist" | File not loaded | Check HACS downloaded it; verify `resources:` in `ui-lovelace.yaml` or via UI editor |
| HACS shows no update available | Release not picked up yet | Wait 5–10 minutes; HACS polls GitHub periodically |
| `gh` auth fails | Token expired | `gh auth login` or `gh auth refresh` |
| Tests fail before release | Regression introduced | Fix tests first — never release with failing tests |

## Testing Before Release

Always verify locally first:

```bash
npm test          # 180 tests must pass
npm run build     # dist must build cleanly
```

Then use the local test page:

```bash
# Terminal 1
cd /home/jewelshadow/Documents/Projects/debt-snowball-tracker
python3 -m http.server 8765

# Open http://localhost:8765/test.html in browser
```

## Version Bump Reminder

Before releasing, update the version in `package.json`:

```bash
npm version patch   # 1.0.0 → 1.0.1
npm version minor   # 1.0.0 → 1.1.0
npm version major   # 1.0.0 → 2.0.0
```

This updates `package.json`, creates a commit, and tags — then you just run:

```bash
git push --follow-tags
npm run release
```
