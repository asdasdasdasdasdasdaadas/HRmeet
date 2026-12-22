import { buildRestoreCandidate, makeOfflineBackup } from "./offline-restore.mjs";
const [mode, offline, source, journal, out, ...extra] = process.argv.slice(2);
if (!["backup", "restore"].includes(mode) || offline !== "--offline" || !source || !journal || !out || extra.length) {
  console.error("Usage: node server/offline-restore-cli.mjs backup|restore --offline ABS_SOURCE ABS_JOURNAL ABS_NEW_OUTPUT");
  process.exitCode = 2;
} else {
  process.umask(0o077);
  try {
    if (mode === "backup") await makeOfflineBackup(source, journal, out);
    else {
      const { eraseAccount, eraseResume, readPrivacyPolicy } = await import("./privacy.mjs");
      await buildRestoreCandidate(source, journal, out, (db, { uid, cvDigest }) => {
        if (cvDigest) eraseResume(db, uid, cvDigest, { hashed: true });
        else eraseAccount(db, uid);
      }, { maxAgeDays: readPrivacyPolicy().backupDays });
    }
    console.log(mode === "backup" ? "Offline backup verified" : "Offline candidate prepared; not active");
  } catch (e) {
    console.error("Offline operation rejected:", e.code || e.message);
    process.exitCode = 1;
  }
}
