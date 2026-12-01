"use client";

import { cn } from "@/lib/utils";

interface DriveEmbedFrameProps {
  src: string;
  title: string;
  className?: string;
}

/**
 * Renders Google Drive's native `/preview` embed directly from Google's CDN
 * so videos stream without CORS/CORP blocks or Vercel Origin transfer.
 */
export function DriveEmbedFrame({
  src,
  title,
  className,
}: DriveEmbedFrameProps) {
  return (
    <iframe
      src={src}
      title={title}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      className={cn("w-full h-full border-0 bg-black", className)}
    />
  );
}
