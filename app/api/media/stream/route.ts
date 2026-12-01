import net from "node:net";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_EXACT_HOSTS = new Set([
  "drive.google.com",
  "drive.usercontent.google.com",
  "res.cloudinary.com",
]);

const ALLOWED_SUFFIX_HOSTS = [
  ".googleusercontent.com",
  ".public.blob.vercel-storage.com",
];

function isAllowedMediaUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== "443") return null;

    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || net.isIP(host) !== 0) return null;

    if (ALLOWED_EXACT_HOSTS.has(host)) return parsed;
    if (ALLOWED_SUFFIX_HOSTS.some((suffix) => host.endsWith(suffix))) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveRedirectTarget(request: NextRequest):
  | { ok: true; url: URL }
  | { ok: false; response: NextResponse } {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  const rawUrl = searchParams.get("url")?.trim();

  if (id) {
    if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) {
      return {
        ok: false,
        response: new NextResponse("Invalid media id parameter", { status: 400 }),
      };
    }
    return {
      ok: true,
      url: new URL(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`),
    };
  }

  if (rawUrl) {
    const allowed = isAllowedMediaUrl(rawUrl);
    if (!allowed) {
      return {
        ok: false,
        response: new NextResponse("Disallowed or invalid media url parameter", { status: 403 }),
      };
    }
    return { ok: true, url: allowed };
  }

  return {
    ok: false,
    response: new NextResponse("Missing id or url parameter", { status: 400 }),
  };
}

function buildDirectRedirect(targetUrl: URL): NextResponse {
  // Redirect directly to Google Drive / external CDN without proxying media bytes through Vercel Origin.
  const response = NextResponse.redirect(targetUrl, 302);
  response.headers.set(
    "Cache-Control",
    "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
  );
  return response;
}

export async function HEAD(request: NextRequest) {
  const resolved = resolveRedirectTarget(request);
  if (!resolved.ok) return resolved.response;
  return buildDirectRedirect(resolved.url);
}

export async function GET(request: NextRequest) {
  const resolved = resolveRedirectTarget(request);
  if (!resolved.ok) return resolved.response;
  return buildDirectRedirect(resolved.url);
}
