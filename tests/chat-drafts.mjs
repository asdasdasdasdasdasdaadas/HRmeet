import assert from "node:assert/strict";
import { chatDraftKey, clearChatDrafts, loadChatDraft, storeChatDraft } from "../chatDrafts.js";

const mock = Object.create(null);
Object.defineProperties(mock, {
  getItem: { value: (key) => mock[key] ?? null },
  setItem: { value: (key, value) => (mock[key] = value) },
  removeItem: { value: (key) => delete mock[key] },
});
globalThis.sessionStorage = mock;
const a = chatDraftKey("example:a", false, "thread1");
const a2 = chatDraftKey("example:a", false, "thread2");
const e = chatDraftKey("example:a", true, "thread1");
const b = chatDraftKey("example", false, "thread1");
assert.equal(new Set([a, a2, e, b]).size, 4);
const draft = { text: "Черновик для проверки", operationId: "draft-id" };
storeChatDraft(a, draft);
storeChatDraft(e, draft);
storeChatDraft(b, draft);
assert.deepEqual(loadChatDraft(a), draft);
assert.deepEqual(loadChatDraft(a2), {});
storeChatDraft(a, {});
assert.deepEqual(loadChatDraft(a), {});
mock["hrmeet-recovery:123:" + e] = "stale";
clearChatDrafts("example:a");
assert.deepEqual(loadChatDraft(e), {});
assert.equal(mock["hrmeet-recovery:123:" + e], undefined);
assert.deepEqual(loadChatDraft(b), draft);
console.log("Chat drafts: preserved id, thread/account/role isolation, cleanup.");
