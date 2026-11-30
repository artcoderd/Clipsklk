/** Guesses from the link alone whether it's a live stream (channel page) or a recorded video. */
export function looksLive(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return false;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "twitch.tv") return parts.length === 1 && !["videos", "directory", "clip"].includes(parts[0]);
  if (host === "kick.com") return parts.length === 1 && !["video", "categories", "browse"].includes(parts[0]);
  if (host.endsWith("tiktok.com")) return parts.length >= 2 && parts[0].startsWith("@") && parts[1] === "live";
  if (host === "youtube.com") return parts[0] === "live" || (parts[0]?.startsWith("@") && parts[1] === "live");
  if (host.endsWith("facebook.com")) return parts.includes("live") || u.searchParams.has("live");
  return u.pathname.endsWith(".m3u8");
}
