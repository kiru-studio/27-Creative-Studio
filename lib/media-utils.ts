/**
 * Smart Media Utilities for 27 Creative Studio Admin & Site.
 * Handles Google Drive link conversion, free CDN optimization, and media detection.
 */

export interface ParsedMediaUrl {
  original: string;
  isGoogleDrive: boolean;
  googleDriveId?: string;
  streamUrl: string;
  previewUrl: string;
  posterSuggestionUrl?: string;
  type: "video" | "image" | "unknown";
}

/**
 * Extracts Google Drive File ID from various share link formats:
 * - https://drive.google.com/file/d/1A2B3C4D5E/view?usp=sharing
 * - https://drive.google.com/open?id=1A2B3C4D5E
 * - https://drive.google.com/uc?id=1A2B3C4D5E
 * - https://drive.google.com/file/d/1A2B3C4D5E/edit
 */
export function extractGoogleDriveId(url: string): string | null {
  if (!url || typeof url !== "string") return null;

  const trimmed = url.trim();
  const fileDMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileDMatch && fileDMatch[1]) return fileDMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];

  return null;
}

/**
 * Direct embed player URL for Google Drive videos so browsers stream from
 * Google's own CDN via <iframe> instead of proxying bytes through Vercel.
 */
export function getDriveEmbedUrl(rawUrl?: string, autoPlay = false): string | null {
  const driveId = rawUrl ? extractGoogleDriveId(rawUrl) : null;
  if (!driveId) return null;
  return `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview${autoPlay ? "?autoplay=1" : ""}`;
}

/**
 * Direct Google Drive image/video thumbnail URL served directly from Google CDN
 * without Vercel Image Optimization or serverless origin transfer.
 */
export function getDriveThumbnailUrl(rawUrl?: string, width = 1280): string | null {
  const driveId = rawUrl ? extractGoogleDriveId(rawUrl) : null;
  if (!driveId) return null;
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w${width}`;
}

/**
 * Formats a Google Drive link into direct usable URLs:
 * - Images: direct Google CDN URL (`lh3.googleusercontent.com/d/ID=w1920`)
 * - Videos: direct Drive download URL (`drive.google.com/uc?export=download&id=ID`)
 *   paired with `previewUrl` (`drive.google.com/file/d/ID/preview`) for embeds.
 */
export function parseMediaUrl(url: string, explicitType?: "video" | "image"): ParsedMediaUrl {
  const trimmed = (url || "").trim();
  const driveId = extractGoogleDriveId(trimmed);

  if (driveId) {
    const isVideo = explicitType === "video" || /video|export=download/i.test(trimmed);
    const streamUrl = isVideo
      ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`
      : `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1920`;

    return {
      original: trimmed,
      isGoogleDrive: true,
      googleDriveId: driveId,
      streamUrl,
      previewUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
      posterSuggestionUrl: `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1920`,
      type: isVideo ? "video" : "image",
    };
  }

  // Cloudinary detection & poster helper (supports optional query string parameters)
  let posterSuggestion: string | undefined;
  if (/res\.cloudinary\.com/i.test(trimmed) && /\.(mp4|webm|mov)(\?.*)?$/i.test(trimmed)) {
    posterSuggestion = trimmed.replace(/\.(mp4|webm|mov)(\?.*)?$/i, ".jpg");
  }

  const isVideo =
    explicitType === "video" ||
    /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(trimmed) ||
    /video/i.test(trimmed);

  return {
    original: trimmed,
    isGoogleDrive: false,
    streamUrl: trimmed,
    previewUrl: trimmed,
    posterSuggestionUrl: posterSuggestion,
    type: isVideo ? "video" : "image",
  };
}

/**
 * Converts any media URL directly into its external stream URL without
 * proxying media bytes through Vercel Serverless Functions.
 */
export function getMediaStreamUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  const driveId = extractGoogleDriveId(trimmed);
  if (driveId) {
    return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`;
  }
  return trimmed;
}

/**
 * Normalizes any user-entered media URL before saving to content JSON.
 * If user pasted a Google Drive share link, automatically converts it
 * to the direct streamable/embeddable format.
 */
export function normalizeMediaInput(rawUrl: string, mediaType: "video" | "image"): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  const driveId = extractGoogleDriveId(trimmed);
  if (!driveId) return trimmed;

  if (mediaType === "image") {
    // High-resolution Google Photos CDN link for drive images
    return `https://lh3.googleusercontent.com/d/${driveId}=w1920`;
  }

  // Direct video stream format
  return `https://drive.google.com/uc?export=download&id=${driveId}`;
}

/**
 * Resolves an image URL cleanly for Next.js `<Image>` while resizing Google
 * Drive CDN links (`lh3.googleusercontent.com/d/{id}=w{size}`) directly to the
 * target display width and ALWAYS bypassing `/_next/image` for Google URLs.
 */
export function resolveRenderImage(
  rawUrl?: string,
  maxWidth = 960,
): { src: string; unoptimized: boolean } {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { src: "", unoptimized: true };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return { src: "", unoptimized: true };

  // Local relative image paths are optimized natively by next/image
  if (trimmed.startsWith("/")) {
    return { src: trimmed, unoptimized: false };
  }

  // Google Photos / Drive image CDN supports direct `=w{width}` resizing; always unoptimized so `/_next/image` never fetches Drive
  if (/^https:\/\/(?:lh\d+|drive)\.googleusercontent\.com\//i.test(trimmed)) {
    const resized = /=w\d+/i.test(trimmed)
      ? trimmed.replace(/=w\d+$/i, `=w${maxWidth}`)
      : trimmed.includes("/d/") && !trimmed.includes("=")
        ? `${trimmed}=w${maxWidth}`
        : trimmed;
    return { src: resized, unoptimized: true };
  }

  // Any Drive link (share/open/uc/thumbnail) normalizes directly to Google CDN and bypasses `/_next/image`
  const driveId = extractGoogleDriveId(trimmed);
  if (driveId) {
    return {
      src: `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w${maxWidth}`,
      unoptimized: true,
    };
  }

  // Configured fast CDNs allowed via next.config.mjs remotePatterns
  if (
    /^https:\/\/([^/]+\.public\.blob\.vercel-storage\.com|res\.cloudinary\.com)\//i.test(
      trimmed,
    )
  ) {
    return { src: trimmed, unoptimized: false };
  }

  // Any other external admin URL falls back safely to unoptimized
  return { src: trimmed, unoptimized: true };
}

