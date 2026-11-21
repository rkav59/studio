const MAX_SEEN_NOTICE_IDS = 100;

type NoticeIdentity = { id: string };

export function noticeSeenStorageKey(organizationId: string, userId: string) {
  return `sheiqpro:notification-seen:v1:${organizationId}:${userId}`;
}

export function parseSeenNoticeIds(raw: string | null, max = MAX_SEEN_NOTICE_IDS) {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0))].slice(0, max);
  } catch {
    return [];
  }
}

export function unreadNoticeCount(notices: NoticeIdentity[] | undefined, seenIds: string[]) {
  const seen = new Set(seenIds);
  return notices?.reduce((count, notice) => count + (seen.has(notice.id) ? 0 : 1), 0) ?? 0;
}

export function mergeSeenNoticeIds(seenIds: string[], notices: NoticeIdentity[], max = MAX_SEEN_NOTICE_IDS) {
  return [...new Set([...notices.map(notice => notice.id), ...seenIds])].slice(0, max);
}
