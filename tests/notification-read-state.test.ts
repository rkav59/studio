import assert from "node:assert/strict";
import test from "node:test";
import { mergeSeenNoticeIds, noticeSeenStorageKey, parseSeenNoticeIds, unreadNoticeCount } from "../src/lib/notification-read-state";

test("seen notice state safely ignores malformed and invalid values", () => {
  assert.deepEqual(parseSeenNoticeIds("not-json"), []);
  assert.deepEqual(parseSeenNoticeIds(JSON.stringify({ id: "notice-1" })), []);
  assert.deepEqual(parseSeenNoticeIds(JSON.stringify(["notice-1", 2, "", "notice-1", "notice-2"])), ["notice-1", "notice-2"]);
});

test("explicit mark-all action clears the loaded unread notices", () => {
  const notices = [{ id: "notice-3" }, { id: "notice-2" }, { id: "notice-1" }];
  assert.equal(unreadNoticeCount(notices, ["notice-1"]), 2);

  const seen = mergeSeenNoticeIds(["notice-1"], notices);
  assert.deepEqual(seen, ["notice-3", "notice-2", "notice-1"]);
  assert.equal(unreadNoticeCount(notices, seen), 0);
});

test("seen notice storage is isolated by organisation and user", () => {
  assert.notEqual(noticeSeenStorageKey("org-a", "user-1"), noticeSeenStorageKey("org-b", "user-1"));
  assert.notEqual(noticeSeenStorageKey("org-a", "user-1"), noticeSeenStorageKey("org-a", "user-2"));
});

test("seen notice history is de-duplicated and bounded", () => {
  assert.deepEqual(mergeSeenNoticeIds(["old", "duplicate"], [{ id: "new" }, { id: "duplicate" }], 2), ["new", "duplicate"]);
});
