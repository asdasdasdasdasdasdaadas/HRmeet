// Retain an unreadable record separately before replacing it with defaults.
export function readJSON(store, key, fallback = null) {
  const raw = store.getItem(key);
  if (raw === null) return fallback;
  try {
    const data = JSON.parse(raw);
    if (data === null) return fallback;
    if (
      typeof data === "object" &&
      Array.isArray(data) === Array.isArray(fallback)
    )
      return data;
  } catch {
    // A previous session may have left an incomplete record.
  }
  store.setItem("hrmeet-recovery:" + Date.now() + ":" + key, raw);
  store.removeItem(key);
  return fallback;
}

// Drafts belong to the current tab. Storage failure must not stop typing or saving.
export function readDraft(key, fallback = null) {
  try {
    return readJSON(sessionStorage, key, fallback);
  } catch {
    return fallback;
  }
}
export function writeDraft(key, draft) {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
export function dropDraft(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // The form can still persist to the server if tab storage is unavailable.
  }
}
