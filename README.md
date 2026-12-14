# SynaptiQ · 0.2.0

Local-first medical study client for a single personal vault. English interface. No analytics, remote accounts, cloud database or online license check. This repository and CI artifacts contain only the application. Do not commit content, private mappings, exports or keys.

## First use

1. Download the appropriate shell from a successful **Offline clients** run in Actions. For desktop testing, open SynaptiQ.html in a recent Chrome or Edge profile. Keep its filename, location and browser profile stable. Avoid private browsing and clearing site data.
2. Set a unique username and long random password. Keep both in a password manager. There is no account recovery service.
3. Select SynaptiQ-v1.sqbank.001 and SynaptiQ-v1.sqbank.002 together in one file picker. No external app is needed. The original USMLE v1 APK or both original .zip.001 and .zip.002 parts are alternative inputs. Keep both parts in the same folder. They must be fully downloaded. Allow at least 1.5 GB free. The importer hashes the reconstructed data in 1 MiB chunks, encrypts it locally and checks the exact supported fingerprint before enabling the catalog. It never installs or runs the source application. Other editions are unsupported.
4. Choose a Step and filters, then start a Tutor or Exam block. Linked case members are included together even if this exceeds the requested size or extends a filter. Exam time runs while viewing the exam, with periodic checkpoints. This is a study timer, not proctoring.
5. Use Library to find a title, read it and create related blocks. History reopens blocks or shows graded reviews. Themes include Porcelain, Ivory, Midnight, OLED and Cyberpunk.

| Exam | Entries | Scored |
| --- | ---: | ---: |
| Step 1 | 17,486 | 17,486 |
| Step 2 CK | 24,669 | 24,668 |
| Step 3 | 6,678 | 6,678 |
| Total | 48,833 | 48,832 |

The v1 index has 60 collections, 2,965 articles and 22,626 referenced media files. Entry 1008589 has no answer key. View it under the block builder. Counts are source entries, not a guarantee of clinically unique text. An asset read does not test each device's codecs. Source tutorials and third-party integrations are excluded.

## Offline tools

The dashboard filters by family, bank, subject, system, topic, difficulty, multiple IDs and study status. Assessments preserve the original ordering and 159 defined sections. Each section is timed separately. The navigator shows flags and answers. Select stem text before pressing Highlight. Press it with no selection to clear highlights. Calculator, notes and labs work offline.

Use Tools for missed-question practice, local full-text question search, daily goals, notebook and spaced review. Review a graded question to make an editable flashcard from the stem, answer and explanation. Article cards use selected text or your notes. Ratings schedule the next review locally. TSV is an optional plaintext export. This app does not provide online AI, automated sync, freehand drawing, native Anki package generation or a calibrated score predictor.

## Independent data format

The .sqbank container is an unencrypted ZIP of data files. Keep the two original parts on encrypted storage outside the app. They are encrypted when imported into the vault. The container excludes Android executable files, source application scripts and update routines. To recreate from an authorized v1 archive on your own machine, use Python 3.12 and run `python tools/pack.py original.apk local.sqbank`. The single joined file is supported. Do not upload it to CI or commit it. Keep one separate offline recovery copy and an encrypted progress export. An untouched data pack alone cannot recover personal progress.

## Backup and transfer

- Before deleting any app or changing browser profiles, choose Transfer → Export .synq. Save the separate 64-character transfer key from Reveal transfer key. Never send the key with the file. Each installation has a different outbound key.
- On a second device, install the bank once, then open Transfer, select the encrypted file and enter the **sending** device's key. Preview the counts and merge. Repeat in the opposite direction after studying. No server or shared password is needed.
- Attempts merge by identifier. The most recent timestamp wins for each note, flag or session. Use accurate clocks and finish a block before editing it on a different device. Keep dated exports and verify restoration before discarding originals. Avoid simultaneous open tabs.
- For MedFlux, create a personal recovery point while the source is still trusted. Export the encrypted individual .qynxbackup in Study progress & recovery. Import it in Transfer using its export passphrase, never a general admin backup. The v1 adapter accepts exact catalog UUIDs, attempts with recorded correctness and bookmarks. Unmatched IDs are counted and omitted. Older catalogs with different UUID namespaces can require a separate map, particularly Step 1. A MedFlux session is restored only when all item IDs match and its expected size agrees. The personal checkpoint does not contain note text. Keep the entire original encrypted export.
- Storage is IndexedDB. Eviction, device loss, browser cleanup, uninstall or forgotten credentials can destroy access. Keep the source files, dated progress exports and recovery secrets independently available.

## Security boundaries

Local records use AES-256-GCM with a new 96-bit IV per operation. PBKDF2-HMAC-SHA256 derives the local key with 600,000 iterations, a random 128-bit salt and the username/password tuple. Bank chunk addresses and the state label are authenticated. Progress transfer uses an independent random 256-bit symmetric key and AES-GCM. The older MedFlux KDF is used only to open the original envelope. UUIDv5 is used to match records, never to protect passwords.

The transfer is manually encrypted end to end. No automated Neon sync, ML-KEM, remote attestation or hardware-backed key service is present. Never enter a database connection string here. The vault does not protect against an already compromised OS, a malicious update or a person using an unlocked session. It auto-locks after five minutes of inactivity outside initial import. Verify builds and keep this backup independent of any online deployment.

## Build and test

- Node 22+ and Python 3.12. Run npm test and python tools/build.py pwa. For the single-file build run python tools/portable.py. Run python tests/smoke.py with Playwright and Chromium installed. Optional full private test on your own computer using node tests/full.mjs followed by the path of the authorized APK or joined ZIP or .sqbank. Never attach content to CI.
- PWA requires a stable private HTTPS origin or localhost for initial caching. Run npm start on the same computer for a local test at http://127.0.0.1:8080. Wait for caching, reopen offline and confirm access. On iPhone, install from Safari before importing. Localhost on another device is not the same origin.
- The Android preview APK is a non-debug release build signed with an ephemeral CI key. It cannot update a build signed by a different key in place. Export and verify the transfer before uninstalling. To maintain a personal update chain, set SYNAPTIQ_KEYSTORE and SYNAPTIQ_PASSWORD in a trusted local environment before Android builds. Do not commit the key or password. The iOS device IPA is unsigned and requires personal signing and periodic renewal. The Windows x64 portable EXE is unsigned. Do not bypass platform security warnings. These are development builds, not store releases.
- Native builds use python tools/build.py android, ios or windows on the corresponding platforms with Android SDK/JDK 21, macOS/Xcode/CocoaPods or Windows and npm. CI uses temporary build machines. Native toolchains need network during compilation. The installed study app works with local files.
