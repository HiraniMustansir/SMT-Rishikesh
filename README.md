# Detour for Android · Rishikesh & Beyond

**[Download Detour v1.7 for Android](https://raw.githubusercontent.com/HiraniMustansir/SMT-Rishikesh/5c29fbee520c084b91c96ac6d7ffddd8271147d3/Detour.apk)** · [Verify the APK](./SHA256SUMS) · [Build the app](#build-and-test) · [Set up live sync](#shared-backend)

Detour helps three travellers plan their Rishikesh trip, vote on itineraries, split expenses and settle balances. Invited viewers can follow the approved plan, daily changes and updates. Both roles use the same Android app.

**What changed in v1.7**

Activation and password sign-in now open the trip directly. If you already activated your account, use your email and password. Each setup code works only once.

## Install and sign in

1. Download the signed APK above on a phone running Android 8 or later with an up-to-date Android System WebView. Open it from **Downloads**. If prompted, allow installation from that app, then turn the permission off afterwards.
2. For an existing installation, choose **Update** to keep your local data. Leave the existing app installed.
3. Open **Detour** and choose **Crew login** or **Viewer login**. The app is already connected to the shared Supabase project.

| Account | How to get in |
| --- | --- |
| First time | Enter your email, the private code for your role and a unique password of at least ten characters. Tap **Activate account**. |
| Already registered or moving to a new phone | Choose **Already registered? Sign in** if the setup form appears. Enter your email and password, then tap **Sign in**. |
| Exploring the app | Choose **Crew demo** or **Viewer demo** to try fictional data stored only on this phone. |

If a code appears used after you tapped **Activate account**, try signing in with the password you chose. If you never activated and the invitation has expired, ask the owner for a fresh code. Crew and viewer invitations expire after 24 hours.

In **Crew demo**, tap the avatar stack and scroll down to switch profiles, simulate a date, preview the viewer screen or reset. Reset permanently removes demo changes.

Package `app.detour.journal`, version 1.7, code 8. Check the download with `sha256sum -c SHA256SUMS` from this directory.

## Shared backend

The Android app bundles the React interface, artwork, fonts and offline storage in an Android WebView with native file picking, export and print actions.

The APK calls one Supabase Edge Function. Everything required to display the interface is bundled with the app. There is no extra server address to type and no separate Node hosting required. One project serves one private trip. The rest of this section is for maintainers deploying a new instance or updating this one.

### Supabase deployment

Use Node 22 and the Supabase CLI (tested with 3.6.0). From the repository run `npm ci --legacy-peer-deps` and `supabase login`. Keep private trip data and passwords out of the repository and shell history. Use a new dedicated project, with no broad access policies for Storage. For a new project change `LIVE` in `android/MainActivity.java` to the new Edge Function URL and rebuild.

Prepare the import in a private directory outside the checkout. Retain the slot order from the private brief. Slot 0 pays both train fares, slot 1 owns the trip, and slot 2 is first in the return fare rounding order. Amounts in the import are integer paise.

```sh
umask 077
mkdir -p "$HOME/.config/detour"
cp -n trip.example.json "$HOME/.config/detour/trip.private.json"
# Edit the private copy before the first deployment.
export REF='your-project-ref'
export DETOUR_OWNER='owner@example.org'
node provision.mjs
```

`provision.mjs` creates an owner code if absent and writes its hash, the base64 trip import and owner email into `~/.config/detour/edge.private.env`. Protect both files. The initial owner code is consumed when the single trip is created. Updating the import does not change existing data.

```sh
(printf 'begin;\n'; cat migration.sql supabase.sql; printf 'commit;\n') > "$HOME/.config/detour/schema.sql"
supabase db query --remote="$REF" --file "$HOME/.config/detour/schema.sql" --yes
supabase config diff --remote="$REF"
# Review that public sign-up will be disabled.
supabase config push --remote="$REF" --yes
supabase secrets set --remote="$REF" --env-file "$HOME/.config/detour/edge.private.env" --yes
node stage.mjs
supabase functions deploy detour --remote="$REF" --no-verify-jwt --use-api --yes
curl --fail "https://$REF.supabase.co/functions/v1/detour/api/health"
```

Expect `{"ready":true}`. For subsequent function updates, rerun `node stage.mjs` and the function deployment command. The staging script copies the same backend, domain and viewer modules used by local tests. Keep `detour` out of exposed schemas. The function handles authentication internally because initial activation has no user token. Only config, health, CORS preflight and code-gated activation are available without a session. Data operations require a Supabase-verified account and trip authorization. Never bundle secret or service role keys. No SMTP service is required. Email is a login identifier, and access relies on the private code, not verification of mailbox ownership.

The included Node API and Dockerfile are optional for self-hosting. Set the variables from `.env.example`, with the absolute private import path, the same activation hash as above, the public and private keys, and a certificate-verified Postgres URL. Use `npm run migrate`, then `NODE_ENV=production npm start` behind HTTPS on port 4173. To build the alternative image run `docker build -t detour-api .`. Supply the environment and mount the import read-only where the node user can read it. Point `LIVE` to the API origin without a trailing slash and rebuild. No Node server is used by this release.

### Crew and viewer checklist

- The owner activates first through **Crew login** with the private owner email and owner setup code. The app initializes the three slots and train expenses on the first successful activation. Tap the avatar stack, scroll to the access controls and invite each remaining crew slot separately. Share the codes manually through a private channel. Each expires after 24 hours and is consumed atomically. A new invite for a vacant slot replaces any previous code.
- Open **Trip settings → Manage viewers** as the owner. Label the viewer, generate a one-time code and share that code privately. The recipient chooses **Viewer login**. The owner can revoke access or cancel a pending invitation. No viewer occupies a crew slot.
- If an existing account needs a new slot assignment, revoke the old assignment and issue a new code. The recipient signs in with their existing password, then uses the invitation. Reassignment preserves that slot's ledger, draft and packing list. Only reassign it to the same traveller. For forgotten passwords an authorized project administrator must verify identity and reset the password via Supabase Auth administration. There is no automatic email recovery in this version.
- Viewers receive only the trip title, dates, approved stop titles, locations and times, schedule changes and approval updates. Keep private details out of viewer-visible titles, locations and activated backup text. All money, proposals, personal lists, documents, contact records and editing remain crew-only. Revocation takes effect at the server immediately and clears the local snapshot on the next membership check. A disconnected device can still show previously cached information until it reconnects.
- Check the two pre-trip transport charges of ₹7,808.60 and ₹5,288.60 on 17 Dec 2026. Total ₹13,097.20. Both other members owe ₹4,365.73 before repayments. The suggested group budget leaves ₹46,902.80. Use the transaction detail to review paid amounts, shares and correction history.
- Assign the Baroda traveller in **Boarding check**. Confirm the return exit separately. Only mark the arrangement resolved with confirmation, source, affected passengers and time. The original ticket boarding stays visible. No railway reservation is changed.
- In **Trip wallet** add ticket evidence and verified departure and arrival times in IST. No PDFs are included. Set the return drive estimate and margins in Settings. Keep the last train connection under review. Approve the final version on all three accounts, then verify a viewer sees only the approved plan.
- Use **Trip wallet → Make available offline** on each personal device. Test the approved plan and pinned contacts in airplane mode, add one small test expense, restart, reconnect, and check for a single receipt. Void the test with a reason. Check pending changes before signing out. Private files and receipts require a separate download. Downloaded files remain outside app storage after sign-out.

## Build and test

Use Node 22, npm, a current Chrome or Chromium, JDK 21, Android SDK platform 35 and Build Tools 35.0.0. Use absolute paths to the JDK and SDK. The optional localhost test harness uses the same React screens, reducer and HTTP operations with disposable PostgreSQL through PGlite. The Android demo persists in IndexedDB.

```sh
npm ci --legacy-peer-deps
npm run lint
npm test
npm run build
CHROME=/usr/bin/google-chrome npm run e2e
# Optional local UI and API harness, loopback only
npm run dev
```

The harness runs at `http://127.0.0.1:4173`. Stop it with Ctrl+C. Playwright starts its own server on 4181. Run `node inspect.mjs` or `node preview.mjs` with the harness running for local visual checks. Tests exercise rounding, refunds, settlements, connection calculations, immutable approvals, database constraints, read isolation, viewer invitations, offline replay, keyboard navigation and four viewport widths. The schema test uses a fresh PGlite database with local stand-ins for Supabase roles, Auth and Storage. It cannot establish hosted sign-in, storage permissions or WebSocket connectivity.

### Signed Android build

Set `JAVA_HOME` and `ANDROID_HOME` to the JDK and SDK. Use a protected signing password through `DETOUR_PASSWORD` and optionally set `DETOUR_KEY` to an existing signing keystore with alias `detour`. The script creates a new keystore at `~/.android/detour.jks` if absent. Back up the original key and password privately. Existing installs require that same key and a non-decreasing version code for updates.

```sh
export JAVA_HOME="$HOME/.local/builder-jdk"
export ANDROID_HOME="$HOME/.local/android-sdk"
export DETOUR_PASSWORD="$(cat "$HOME/.android/detour-password")"
npm run android
unset DETOUR_PASSWORD
adb devices
adb install --no-incremental -r Detour.apk
adb shell am start -n app.detour.journal/.MainActivity
```

For a new signing identity, provision a random password in your secret manager before the first build. The script uses aapt2, javac, d8, zipalign and apksigner. Regenerate the checksum with `sha256sum Detour.apk > SHA256SUMS` for any new release.

## Architecture and limits

- `src/domain.ts` is shared by the client, local demo and trusted API. It uses integer paise, BigInt remainder allocation and fixed IST wall times. Expenses and repayments are different records. The app never transfers funds.
- The API verifies Supabase identities and resolves the actor from membership. PostgreSQL serializes mutations with a row lock and operation receipts. A trip JSONB aggregate holds shared entities and history. Private drafts and packing are stored separately per member. SQL also checks a relational ledger projection and immutable version snapshots. This design is for one small trip and rewrites the aggregate on updates.
- Direct client access to the private tables is denied. The RLS-protected change signal contains only trip ID and revision. Clients pull fresh role-specific snapshots and retry on network restoration and foregrounding. The API provides short-lived signed file links. Use dedicated personal phones with device locks. The local cache is in app storage without separate application-level encryption.
- New expenses, private drafts and checklist changes queue offline. Conflicts require review under the pending sync banner. Other actions, including access changes, approvals, repayments and uploads, need connectivity. Test a production deployment before relying on it on the road.
