import net from "node:net";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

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

async function fetchAllowlistedWithRedirects(
  initialUrl: URL,
  headers: Record<string, string>,
): Promise<Response | null> {
  let currentUrl: URL | null = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    if (!currentUrl) return null;

    const res = await fetch(currentUrl.toString(), {
      headers,
      cache: "no-store",
      redirect: "manual",
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return null;
      const nextUrl = new URL(location, currentUrl);
      const checked = isAllowedMediaUrl(nextUrl.toString());
      if (!checked) return null;
      currentUrl = checked;
      continue;
    }

    return res;
  }

  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  const rawUrl = searchParams.get("url")?.trim();

  let targetUrl: URL | null = null;
  if (id) {
    if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) {
      return new NextResponse("Invalid media id parameter", { status: 400 });
    }
    targetUrl = new URL(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`);
  } else if (rawUrl) {
    targetUrl = isAllowedMediaUrl(rawUrl);
    if (!targetUrl) {
      return new NextResponse("Disallowed or invalid media url parameter", { status: 403 });
    }
  } else {
    return new NextResponse("Missing id or url parameter", { status: 400 });
  }

  const rangeHeader = request.headers.get("range");
  const forwardHeaders: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    Accept: "*/*",
  };
  if (rangeHeader) {
    forwardHeaders["Range"] = rangeHeader;
  }

  try {
    const upstreamRes = await fetchAllowlistedWithRedirects(targetUrl, forwardHeaders);
    if (!upstreamRes) {
      return new NextResponse("Disallowed upstream media redirect", { status: 403 });
    }

    const status = upstreamRes.status;
    const responseHeaders = new Headers();

    const contentType = upstreamRes.headers.get("content-type") || "video/mp4";
    responseHeaders.set("Content-Type", contentType);
    responseHeaders.set("Accept-Ranges", "bytes");

    const contentRange = upstreamRes.headers.get("content-range");
    if (contentRange) {
      responseHeaders.set("Content-Range", contentRange);
    }

    const contentLength = upstreamRes.headers.get("content-length");
    if (contentLength) {
      responseHeaders.set("Content-Length", contentLength);
    }

    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
    responseHeaders.set("Content-Disposition", "inline");
    responseHeaders.set(
      "Cache-Control",
      "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    );

    return new Response(upstreamRes.body, {
      status,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error("Video stream proxy error:", err);
    return new NextResponse("Failed to stream video", { status: 502 });
  }
}
