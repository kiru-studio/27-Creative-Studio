"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { heroConfig } from "@/data/hero";
import { siteContent } from "@/lib/site-content";
import {
  getDriveEmbedUrl,
  getDriveThumbnailUrl,
  getMediaStreamUrl,
  resolveRenderImage,
} from "@/lib/media-utils";

interface VideoWindowProps {
  isMuted?: boolean;
  onOpenReelModal?: () => void;
  shouldReduceMotion?: boolean;
  className?: string;
}

export function VideoWindow({
  isMuted = true,
  onOpenReelModal,
  shouldReduceMotion = false,
  className = "",
}: VideoWindowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [canHover, setCanHover] = useState(false);

  // Parallax motion values
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { damping: 25, stiffness: 120 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  // Parallax offset: up to 10px opposite to mouse movement
  const parallaxX = useTransform(smoothX, [-0.5, 0.5], [10, -10]);
  const parallaxY = useTransform(smoothY, [-0.5, 0.5], [10, -10]);

  // Check hover capability (disable parallax on touch)
  useEffect(() => {
    try {
      const match = window.matchMedia("(hover: hover) and (pointer: fine)");
      setCanHover(match.matches);
      const listener = (e: MediaQueryListEvent) => setCanHover(e.matches);
      match.addEventListener("change", listener);
      return () => match.removeEventListener("change", listener);
    } catch {
      setCanHover(false);
    }
  }, []);

  // Track mouse relative to hero center
  useEffect(() => {
    if (!canHover || shouldReduceMotion) return;

    const handleMouseMove = (e: MouseEvent) => {
      const { innerWidth, innerHeight } = window;
      const normalizedX = (e.clientX / innerWidth) - 0.5;
      const normalizedY = (e.clientY / innerHeight) - 0.5;
      mouseX.set(normalizedX);
      mouseY.set(normalizedY);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [canHover, shouldReduceMotion, mouseX, mouseY]);

  const rawVideoSrc = siteContent.hero?.videoSrc || heroConfig.videoSrc || "";
  const rawPosterSrc =
    siteContent.hero?.posterSrc ||
    heroConfig.posterSrc ||
    getDriveThumbnailUrl(rawVideoSrc, 1280) ||
    "";
  const isDriveVideo = Boolean(rawVideoSrc && getDriveEmbedUrl(rawVideoSrc));
  const resolvedPoster = resolveRenderImage(rawPosterSrc, 1280);

  // Keep video mute in sync & ensure reliable autoplay for direct/CDN MP4 hero clips
  useEffect(() => {
    const video = videoRef.current;
    if (!video || isDriveVideo || !rawVideoSrc) return;
    video.muted = isMuted;
    if (video.paused && !shouldReduceMotion) {
      void video.play().catch(() => {
        video.muted = true;
        void video.play().catch(() => {});
      });
    }
  }, [isMuted, isDriveVideo, rawVideoSrc, shouldReduceMotion]);

  const clipPathStyle = heroConfig.clipPath || "polygon(14% 0%, 100% 0%, 86% 100%, 0% 100%)";

  return (
    <motion.div
      ref={containerRef}
      style={{
        x: canHover && !shouldReduceMotion ? parallaxX : 0,
        y: canHover && !shouldReduceMotion ? parallaxY : 0,
      }}
      initial={false}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className={`relative select-none ${className}`}
      onClick={onOpenReelModal}
      role="button"
      tabIndex={0}
      aria-label="Play featured reel"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenReelModal?.();
        }
      }}
    >
      {/* Outer Slanted Container */}
      <div
        className="relative w-full h-full overflow-hidden shadow-2xl transition-transform duration-300 hover:scale-[1.01] cursor-pointer group"
        style={{
          clipPath: clipPathStyle,
          WebkitClipPath: clipPathStyle,
        }}
      >
        {/* Direct CDN Video (non-Drive), Drive Poster Frame -> Modal Embed, or Gradient Fallback */}
        {rawVideoSrc && !isDriveVideo ? (
          <video
            ref={videoRef}
            src={getMediaStreamUrl(rawVideoSrc)}
            poster={resolvedPoster.src || undefined}
            autoPlay={!shouldReduceMotion}
            loop
            muted={isMuted}
            playsInline
            preload="auto"
            controlsList="nodownload nofullscreen noremoteplayback"
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full object-cover"
          />
        ) : resolvedPoster.src ? (
          <div className="relative w-full h-full overflow-hidden bg-[var(--ink)]">
            <Image
              src={resolvedPoster.src}
              alt={siteContent.hero?.posterLabel || "27 Creative Studio Featured Showreel"}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 480px"
              unoptimized={resolvedPoster.unoptimized}
              className={`object-cover ${
                !shouldReduceMotion ? "transition-transform duration-700 group-hover:scale-105" : ""
              }`}
            />
          </div>
        ) : (
          <div className="w-full h-full relative overflow-hidden bg-gradient-to-br from-[var(--industry)] via-[#9bc628] to-[var(--ink)]">
            {/* Subtle animated light sweep across lime slab */}
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none"
              animate={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { x: ["-100%", "200%"] }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 4, repeat: Infinity, ease: "linear" }
              }
            />
          </div>
        )}

        {/* Lime Duotone / Brand Tint Overlay (~25% opacity) */}
        <div
          className="absolute inset-0 bg-[var(--industry)]/25 pointer-events-none mix-blend-color transition-opacity group-hover:opacity-15"
          aria-hidden="true"
        />

        {/* Subtle Dark Vignette for Cinematic Look */}
        <div
          className="absolute inset-0 bg-radial from-transparent to-black/40 pointer-events-none"
          aria-hidden="true"
        />

        {/* Hover Cue: Viewfinder Play Badge (always visible over still poster when using Drive embed) */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 pointer-events-none ${
            rawVideoSrc && !isDriveVideo
              ? "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
              : "opacity-90 group-hover:opacity-100 group-focus-visible:opacity-100"
          }`}
        >
          <div className="px-3.5 py-1.5 rounded-full bg-[var(--ink)]/85 border border-[var(--industry)] text-[var(--industry)] font-mono text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg backdrop-blur-sm">
            <span>▶</span>
            <span>PLAY REEL</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
