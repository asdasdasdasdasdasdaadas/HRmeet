import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { openEraseJournal } from "./erase-journal.mjs";

process.umask(0o077);
const { DB_FILE: file, HR_ERASURE_JOURNAL_DIR: journal } = process.env;
if (!isAbsolute(file || "") || !isAbsolute(journal || ""))
  throw Error("Укажите абсолютные пути DB_FILE и HR_ERASURE_JOURNAL_DIR");
if (existsSync(file) || existsSync(journal))
  throw Error("Инициализация доступна только для новой базы и нового журнала");
const dist = resolve("dist") + sep;
if (
  [file, journal].some((path) => (resolve(path) + sep).startsWith(dist)) ||
  (resolve(file) + sep).startsWith(resolve(journal) + sep) ||
  (resolve(journal) + sep).startsWith(resolve(file) + sep)
)
  throw Error("База и журнал должны храниться отдельно и за пределами dist");
mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
mkdirSync(dirname(journal), { recursive: true, mode: 0o700 });
openEraseJournal(journal, { create: true }).checkIdentity();
console.log("Журнал создан. Сервер подготовит базу при первом запуске.");
