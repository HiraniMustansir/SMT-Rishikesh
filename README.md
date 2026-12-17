# Detour for Android · Rishikesh & Beyond

[Download the signed Android APK](./Detour.apk) · [Build the app](#build-and-test) · [Set up live sync](#shared-backend)

Detour is a three-person trip journal with separate read-only access for invited viewers. The Android app packages the React interface, artwork, fonts and offline storage in an Android WebView with native file picking, export and print actions. The production server only provides the API. The installed app opens without a browser.

## Install

1. Download `Detour.apk` from this repository using **Download raw file** or transfer the signed file directly. A private repository requires GitHub access for downloads. No account on GitHub is needed to install a file shared directly.
2. Use Android 8 or later with an up-to-date Android System WebView. Open the file from Downloads. If prompted, grant the installing app permission to install this APK and turn that permission off afterwards.
3. Open **Detour**. Choose **Crew view** or **Viewer view** under **Try the demo** to explore locally. Demo data is fictional, stored on this phone and isolated from live accounts. In the crew demo tap the avatar stack and scroll down to switch users, simulate a date, preview the viewer screen, or reset. Reset permanently removes demo changes.
4. For real use, follow the shared backend setup once. Choose **Crew login** or **Viewer login**, enter the same trusted HTTPS API address on each device and verify your own email code. Your server address is saved on the phone. Use a personal device. Sign out before changing servers.

Current package is `app.detour.journal`, version 1.4, code 5. Check the download with `sha256sum -c SHA256SUMS` from this directory.

## Shared backend

A single deployment serves one private trip. The API needs a dedicated Supabase project, a PostgreSQL connection with certificate verification, Supabase Auth, Storage and Realtime. The APK includes no API deployment, traveller names from the private import, private documents, server keys or signing material.

### Owner setup

1. In a new Supabase project enable email OTP sign-in. Use a numeric code in the sign-in email template with `{{ .Token }}`. Allow email sign-ups for invitees, configure a mail provider that delivers to their addresses and test delivery. Account creation alone grants no trip access.
2. On a private Node 22 host check out this repository, run `npm ci --legacy-peer-deps`, copy `.env.example` to `.env` and put the actual credentials in the host's secret store or private environment file. Keep the database password URL-encoded. Use the project's Postgres connection or session pooler with a role able to run both migrations. If a private CA is needed, supply its certificate via `NODE_EXTRA_CA_CERTS`. Keep TLS verification enabled.
3. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public client key), `SUPABASE_SERVICE_ROLE_KEY` (server only), `DATABASE_URL`, `OWNER_EMAIL`, `TRIP_FILE` and `PORT`. Set `NODE_ENV=production`. Leave `DEMO` and `TEST_GUESTS` unset.
4. Create `TRIP_FILE` as a private UTF-8 JSON file using `trip.example.json` as the format. Use the exact slot order from the private brief. Slot 0 is the payer of both pre-trip fares, slot 1 is the owner, and slot 2 receives the first extra paisa on the return fare. Use an absolute path, restrict access to the API user and keep it out of Git. The file seeds a trip once. Changing it later will not correct existing entries.
5. From the project directory run `npm run migrate` and then `npm start`. The migrations run transactionally, install the private schema and validation triggers, create a private 5 MB Storage bucket named `detour`, and publish change signals via `public.detour_changes`. Keep the detour schema out of exposed schemas. Check that there are no broad storage policies on the project granting other users access to the bucket.
6. Run the API as an always-on service behind HTTPS on a dedicated hostname. Forward requests at the origin root to port 4173, allow OPTIONS and 5 MB uploads, preserve Authorization and Origin, and disable request body, credential and signed URL logging. Verify `curl --fail https://YOUR-HOST/api/config` returns the expected project URL and public key. There should be no demo flag. API credentials are never placed in the Android bundle.

Alternatively, build the included API container with Docker. Supply an environment file readable only by the operator and mount the private trip file so the container's node user can read it. Run these from the repository on the deployment host after preparing those secrets.

```sh
docker build -t detour-api .
docker run --rm --env-file .env detour-api npm run migrate
docker run -d --restart unless-stopped --name detour-api \
  --env-file .env -e TRIP_FILE=/run/secrets/trip.json -e PORT=4173 \
  --mount "type=bind,src=$HOME/.config/detour/trip.private.json,dst=/run/secrets/trip.json,readonly" \
  -p 127.0.0.1:4173:4173 detour-api
```

Point the HTTPS reverse proxy at `127.0.0.1:4173`. For example, a Caddy site can use the following configuration after replacing the hostname and pointing its DNS at the host.

```
detour.example.org {
    reverse_proxy 127.0.0.1:4173
}
```

### Crew and viewer checklist

- Sign in with the owner email, select **Create trip as owner**, then tap the avatars to invite each remaining crew slot separately. Share codes manually through a private channel. Codes expire after 24 hours and are consumed atomically. To recover a non-owner account, revoke its slot and re-invite the same person. This preserves their ledger identity and private records. Recover the owner through the original Supabase account.
- To invite a viewer, open **Trip settings → Manage viewers** as the owner, label the viewer and generate a one-time code. Share the server address and code privately. Each viewer verifies their own email, selects **Viewer login** and claims that code. Use **Revoke** to cancel an invitation or remove access. No viewer gets a crew slot.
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

The harness runs at `http://127.0.0.1:4173`. Stop it with Ctrl+C. Playwright starts its own server on 4181. Run `node inspect.mjs` or `node preview.mjs` with the harness running for local visual checks. Tests exercise rounding, refunds, settlements, connection calculations, immutable approvals, database constraints, read isolation, viewer invitations, offline replay, keyboard navigation and four viewport widths. The schema test uses a fresh PGlite database with local stand-ins for Supabase roles, Auth and Storage. It cannot establish hosted delivery, storage permissions or WebSocket connectivity.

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
