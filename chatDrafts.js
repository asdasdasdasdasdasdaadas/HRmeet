import { readDraft, writeDraft, dropDraft } from "./browserData.js";

const prefix = (scope) => "hrmeet-chat-draft:" + encodeURIComponent(scope) + ":";
export const chatDraftKey = (scope, employer, thread) =>
  scope && thread != null ? prefix(scope) + (employer ? "employer:" : "candidate:") + encodeURIComponent(thread) : "";
export const loadChatDraft = (key) => key ? readDraft(key, {}) : {};
export function storeChatDraft(key, draft) {
  if (!key) return;
  if (draft.text) writeDraft(key, draft);
  else dropDraft(key);
}

export function clearChatDrafts(scope) {
  if (!scope) return;
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.replace(/^hrmeet-recovery:\d+:/, "").startsWith(prefix(scope))) dropDraft(key);
    }
  } catch {
    // In-memory drafts disappear with the account's chat component.
  }
}
