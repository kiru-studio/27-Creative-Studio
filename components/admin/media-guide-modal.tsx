"use client";

import React, { useEffect } from "react";
import { X, ExternalLink, HardDrive, Cloud, CheckCircle2 } from "lucide-react";

interface MediaGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MediaGuideModal({ isOpen, onClose }: MediaGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-2xl bg-[#111116] border border-[#2A2A30] rounded-lg shadow-2xl overflow-hidden text-[#F4F1EA]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2A2A30] bg-[#16161D]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C6FF3D] animate-pulse" />
            <h2
              id="media-guide-title"
              className="font-mono text-sm uppercase tracking-wider text-[#F4F1EA] font-semibold"
            >
              Studio Media &amp; Storage Specs
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio media specs"
            title="Close studio media specs"
            className="p-1.5 rounded hover:bg-[#2A2A30] text-[#A9A7A0] hover:text-[#F4F1EA] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6 text-xs font-mono leading-relaxed">
          {/* Method 1: Google Drive */}
          <div className="p-4 rounded border border-[#2A2A30] bg-[#14141A]">
            <div className="flex items-center gap-2 text-[#C6FF3D] font-bold text-sm mb-2">
              <HardDrive size={16} />
              <span>Method 1: Google Drive (100% Free · Unlimited Personal Accounts)</span>
            </div>
            <p className="text-[#A9A7A0] mb-3">
              Paste any public Google Drive share link directly into a video or image field. Images load straight from Google CDN and videos stream through Drive&apos;s embed player (`0` Vercel Origin transfer). Convert `.mov` clips to H.264 `.mp4` for fastest cross-browser playback.
            </p>
            <div className="bg-[#0B0B0F] p-3 rounded border border-[#232326] space-y-2">
              <p className="text-[#FFF] font-semibold">Step-by-step instructions:</p>
              <ol className="list-decimal list-inside space-y-1 text-[#A9A7A0]">
                <li>Upload your H.264 `.mp4` video or image to Google Drive.</li>
                <li>Right click the file → Click <strong>Share</strong>.</li>
                <li>Under General access, change from <em>Restricted</em> to <strong>&ldquo;Anyone with the link&rdquo;</strong>.</li>
                <li>Click <strong>Copy link</strong> and paste it directly into this Admin!</li>
              </ol>
            </div>
          </div>

          {/* Method 2: Cloudinary */}
          <div className="p-4 rounded border border-[#C6FF3D]/30 bg-[#141810]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-[#C6FF3D] font-bold text-sm">
                <Cloud size={16} />
                <span>Method 2: Cloudinary Free Tier (Recommended for Smooth Videos)</span>
              </div>
              <span
                className="text-[10px] bg-[#C6FF3D] !text-[#0B0B0F] px-2 py-0.5 rounded font-black tracking-wider uppercase shrink-0"
                style={{ color: "#0B0B0F" }}
              >
                BEST PERFORMANCE
              </span>
            </div>
            <p className="text-[#A9A7A0] mb-3">
              Cloudinary offers a free tier with <strong>25 GB bandwidth/storage monthly</strong>. Unlike Google Drive, it provides true byte-range video streaming for scrubbing and iPhone playback.
            </p>
            <div className="bg-[#0B0B0F] p-3 rounded border border-[#232326] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#FFF] font-semibold">Why Cloudinary is superior:</span>
                <a
                  href="https://cloudinary.com/users/register_free"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#C6FF3D] hover:underline inline-flex items-center gap-1 text-[11px]"
                >
                  Create Free Account <ExternalLink size={11} />
                </a>
              </div>
              <ul className="space-y-1.5 text-[#A9A7A0]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="text-[#C6FF3D] shrink-0 mt-0.5" />
                  <span>Smooth video scrub on mobile &amp; desktop (no Drive quota warnings).</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="text-[#C6FF3D] shrink-0 mt-0.5" />
                  <span><strong>Instant Video Poster:</strong> Click <strong>AUTO POSTER</strong> to extract a poster frame URL from any Cloudinary `.mp4` link.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3 border-t border-[#2A2A30] bg-[#16161D]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[#C6FF3D] !text-[#0B0B0F] font-black font-mono text-xs hover:bg-[#b0f025] transition-colors shadow-sm cursor-pointer"
            style={{ color: "#0B0B0F" }}
          >
            GOT IT // CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
