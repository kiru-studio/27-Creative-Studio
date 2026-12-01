"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Eye,
  X,
  Check,
  Film,
  Image as ImageIcon,
  Sparkles,
  Upload,
  AlertTriangle,
} from "lucide-react";
import {
  parseMediaUrl,
  normalizeMediaInput,
  resolveRenderImage,
} from "@/lib/media-utils";
import { DriveEmbedFrame } from "@/components/ui/drive-embed-frame";

interface SmartMediaInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mediaType: "video" | "image";
  placeholder?: string;
  helpText?: string;
  onGeneratePoster?: (posterUrl: string) => void;
}

export function SmartMediaInput({
  label,
  value = "",
  onChange,
  mediaType,
  placeholder,
  helpText,
  onGeneratePoster,
}: SmartMediaInputProps) {
  const [showPreview, setShowPreview] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [previewError, setPreviewError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPreviewError(false);
    setUploadError("");
  }, [value]);

  const parsed = parseMediaUrl(value, mediaType);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const normalized = normalizeMediaInput(raw, mediaType);
    onChange(normalized);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const capRes = await fetch("/api/admin/media", { cache: "no-store" });
      const caps = (await capRes.json().catch(() => ({}))) as { blobEnabled?: boolean };

      if (caps.blobEnabled) {
        const { upload } = await import("@vercel/blob/client");
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const blob = await upload(`media/${Date.now()}-${cleanName}`, file, {
          access: "public",
          handleUploadUrl: "/api/admin/media",
          multipart: file.size > 4 * 1024 * 1024,
        });
        onChange(blob.url);
        return;
      }

      if (file.size > 25 * 1024 * 1024) {
        setUploadError("Local uploads are limited to 25 MB. Paste a Google Drive or Cloudinary URL instead.");
        return;
      }

      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        setUploadError(json.error || "Upload failed. Check file format and size.");
        return;
      }
      onChange(json.url);
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message ? err.message : "Network error while uploading media.",
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <div className="flex items-center justify-between gap-2">
        <label className="font-mono text-xs uppercase tracking-wider text-[#A9A7A0] flex items-center gap-1.5">
          {mediaType === "video" ? <Film size={13} className="text-[#C6FF3D]" /> : <ImageIcon size={13} className="text-[#C6FF3D]" />}
          <span>{label}</span>
        </label>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept={mediaType === "video" ? "video/mp4,video/webm,video/quicktime" : "image/jpeg,image/png,image/webp,image/avif"}
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="text-[11px] font-mono text-[#C6FF3D] hover:underline transition-colors inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <Upload size={11} />
            <span>{uploading ? "Uploading…" : "Upload"}</span>
          </button>
          {value && (
            <>
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className="text-[11px] font-mono text-[#A9A7A0] hover:text-[#C6FF3D] transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye size={12} /> {showPreview ? "Hide preview" : "Show preview"}
              </button>
              <button
                type="button"
                onClick={() => onChange("")}
                className="text-[11px] font-mono text-[#FF5C5C] hover:text-white transition-colors inline-flex items-center gap-0.5 cursor-pointer"
              >
                <X size={12} /> Clear
              </button>
            </>
          )}
        </div>
      </div>

      {/* Input container */}
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={handleInputChange}
          placeholder={
            placeholder ||
            (mediaType === "video"
              ? "Paste Google Drive or video URL (e.g. drive.google.com/file/d/...)"
              : "Paste Google Drive or image URL (e.g. drive.google.com/file/d/...)")
          }
          className="w-full bg-[#141418] border border-[#2A2A30] focus:border-[#C6FF3D] rounded px-3 py-2 text-xs font-mono text-[#F4F1EA] placeholder-[#666] outline-none transition-colors"
        />
      </div>

      {uploadError && (
        <p className="font-mono text-[11px] text-[#FF5C5C] flex items-center gap-1">
          <AlertTriangle size={12} />
          <span>{uploadError}</span>
        </p>
      )}

      {/* Smart Status Badges & Quick Actions */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
        {parsed.isGoogleDrive && (
          <span className="inline-flex items-center gap-1 text-[#C6FF3D] bg-[#C6FF3D]/10 px-2 py-0.5 rounded border border-[#C6FF3D]/30 text-[10px]">
            <Check size={11} /> DRIVE LINKED
          </span>
        )}

        {parsed.posterSuggestionUrl && onGeneratePoster && (
          <button
            type="button"
            onClick={() => onGeneratePoster(parsed.posterSuggestionUrl!)}
            className="inline-flex items-center gap-1 text-[#0B0B0F] !text-[#0B0B0F] bg-[#C6FF3D] hover:bg-[#b0f025] px-2 py-0.5 rounded font-bold transition-colors text-[10px] tracking-wider uppercase cursor-pointer"
            style={{ color: "#0B0B0F" }}
            title="Auto-extracts first video frame as poster image"
          >
            <Sparkles size={11} style={{ color: "#0B0B0F" }} />
            <span style={{ color: "#0B0B0F" }}>AUTO POSTER</span>
          </button>
        )}

        {value && (
          <a
            href={value}
            target="_blank"
            rel="noreferrer"
            className="text-[#A9A7A0] hover:text-[#C6FF3D] inline-flex items-center gap-1 transition-colors ml-auto text-[10px] uppercase"
          >
            RAW ↗
          </a>
        )}
      </div>

      {/* Help text */}
      {helpText && !parsed.isGoogleDrive && (
        <p className="text-[11px] font-mono text-[#777] leading-relaxed">
          {helpText}
        </p>
      )}

      {/* Live Preview Box */}
      {value && showPreview && (
        <div className="mt-1.5 rounded border border-[#2A2A30] bg-[#0E0E12] overflow-hidden p-2 flex flex-col items-center justify-center">
          {previewError ? (
            <p className="font-mono text-[11px] text-[#FBBF24] py-3 text-center flex items-center gap-1.5">
              <AlertTriangle size={13} />
              <span>Preview unavailable — verify link permissions or file format (MP4/JPG/PNG/WebP).</span>
            </p>
          ) : mediaType === "video" ? (
            <div className="w-full flex flex-col items-center">
              {parsed.isGoogleDrive ? (
                <div className="w-full aspect-video max-h-56 rounded overflow-hidden bg-black">
                  <DriveEmbedFrame src={parsed.previewUrl} title={label} />
                </div>
              ) : (
                <video
                  src={parsed.streamUrl}
                  controls
                  controlsList="nodownload nofullscreen noremoteplayback"
                  disablePictureInPicture
                  onContextMenu={(e) => e.preventDefault()}
                  playsInline
                  preload="metadata"
                  className="w-full max-h-56 rounded bg-black object-contain"
                  onError={() => setPreviewError(true)}
                />
              )}
              <span className="font-mono text-[9px] text-[#666] uppercase tracking-wider mt-1">
                {parsed.isGoogleDrive ? "GOOGLE DRIVE PREVIEW" : "24FPS PREVIEW"}
              </span>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveRenderImage(value, 800).src || parsed.streamUrl}
                alt={label}
                className="w-full max-h-48 rounded object-contain bg-black/40"
                onError={() => setPreviewError(true)}
              />
              <span className="font-mono text-[9px] text-[#666] uppercase tracking-wider mt-1">FRAME PREVIEW</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
