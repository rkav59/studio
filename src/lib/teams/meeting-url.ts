export function teamsJoinUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return null;
    if (url.hostname === "teams.microsoft.com" && (/^\/l\/meetup-join\//.test(url.pathname) || /^\/meet\/[0-9]+$/.test(url.pathname))) return url.toString();
    if (url.hostname === "teams.live.com" && /^\/meet\/[A-Za-z0-9_-]+$/.test(url.pathname)) return url.toString();
  } catch {}
  return null;
}
