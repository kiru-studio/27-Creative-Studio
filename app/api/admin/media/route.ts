import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  isSameOriginRequest,
  requireAdminPermission,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const MAX_LOCAL_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_MIME_TO_EXT: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "video/mp4": [".mp4"],
  "video/webm": [".webm"],
  "video/quicktime": [".mov"],
};

function hasConfiguredBlobToken(): boolean {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return Boolean(token && !token.includes("replace"));
}

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "canPublishCMS");
  if (!auth.ok) return auth.response;
  return NextResponse.json(
    { blobEnabled: hasConfiguredBlobToken() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request rejected." }, { status: 403 });
  }

  const auth = await requireAdminPermission(request, "canPublishCMS");
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    if (process.env.VERCEL === "1") {
      return NextResponse.json(
        {
          error:
            "Serverless uploads cannot exceed 4.5 MB or write local files. Configure BLOB_READ_WRITE_TOKEN or paste a Google Drive / Cloudinary URL.",
        },
        { status: 503 },
      );
    }
    try {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "No file provided in form data." }, { status: 400 });
      }

      if (file.size <= 0 || file.size > MAX_LOCAL_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File must be between 1 byte and 25 MB for local upload." },
          { status: 400 },
        );
      }

      const rawBase = path.basename(file.name || "asset");
      const ext = path.extname(rawBase).toLowerCase();
      const mime = (file.type || "").toLowerCase().trim();
      const validExts = ALLOWED_MIME_TO_EXT[mime];

      if (!validExts || !validExts.includes(ext)) {
        return NextResponse.json(
          {
            error:
              "Unsupported file type. Only JPG, PNG, WebP, AVIF images and MP4, WebM, MOV videos are permitted.",
          },
          { status: 400 },
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const cleanStem = rawBase
        .slice(0, rawBase.length - ext.length)
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 64) || "media";
      const safeName = `${Date.now()}-${randomBytes(4).toString("hex")}-${cleanStem}${ext}`;
      const uploadsDir = path.join(process.cwd(), "public", "uploads");

      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const filePath = path.join(uploadsDir, safeName);
      fs.writeFileSync(filePath, buffer);

      const publicUrl = `/uploads/${safeName}`;
      return NextResponse.json({ url: publicUrl, filename: safeName });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to save file." },
        { status: 500 },
      );
    }
  }

  if (hasConfiguredBlobToken()) {
    try {
      const { handleUpload } = await import("@vercel/blob/client");
      const body = await request.json();
      const response = await handleUpload({
        body,
        request,
        onBeforeGenerateToken: async () => ({
          allowedContentTypes: Object.keys(ALLOWED_MIME_TO_EXT),
          maximumSizeInBytes: 150 * 1024 * 1024,
          addRandomSuffix: true,
          cacheControlMaxAge: 60 * 60 * 24 * 30,
          tokenPayload: "27-studio-admin",
        }),
      });
      return NextResponse.json(response);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Vercel Blob upload failed." },
        { status: 400 },
      );
    }
  }

  return NextResponse.json(
    { error: "Direct file upload expected or configure BLOB_READ_WRITE_TOKEN." },
    { status: 400 },
  );
}
