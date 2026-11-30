const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

/**
 * Extracts a YouTube video ID from various URL formats.
 * Supports:
 *   https://www.youtube.com/watch?v=VIDEO_ID
 *   https://youtu.be/VIDEO_ID
 *   https://www.youtube.com/embed/VIDEO_ID
 *   https://www.youtube.com/v/VIDEO_ID
 *   https://www.youtube.com/shorts/VIDEO_ID
 *   https://music.youtube.com/watch?v=VIDEO_ID
 *   https://m.youtube.com/watch?v=VIDEO_ID
 */
export function extractYouTubeVideoId(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  let id: string | null | undefined = null;

  if (host === "youtu.be" || host === "www.youtu.be") {
    id = parsed.pathname.split("/").filter(Boolean)[0];
  } else if (YOUTUBE_HOSTS.has(host)) {
    id = parsed.searchParams.get("v");
    if (!id) {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (["embed", "v", "shorts"].includes(segments[0])) id = segments[1];
    }
  }

  return id && VIDEO_ID.test(id) ? id : null;
}

/**
 * Returns true if the URL is a YouTube link.
 */
export function isYouTubeUrl(url: string): boolean {
  return extractYouTubeVideoId(url) !== null;
}
