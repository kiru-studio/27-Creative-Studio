'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import {
  getDriveEmbedUrl,
  getMediaStreamUrl,
  resolveRenderImage,
} from '@/lib/media-utils'
import { DriveEmbedFrame } from '@/components/ui/drive-embed-frame'

type MediaSlotProps = {
  label: string
  src?: string
  posterSrc?: string
  loop?: boolean
  className?: string
  hideLabel?: boolean
}

export function MediaSlot({
  label,
  src,
  posterSrc,
  loop = true,
  className = '',
  hideLabel = false,
}: MediaSlotProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (!started || !videoRef.current) return
    void videoRef.current.play().catch(() => setStarted(false))
  }, [started])

  return (
    <div
      className={`media-slot ${className}`}
      aria-hidden={hideLabel ? true : undefined}
    >
      {started && src && getDriveEmbedUrl(src) ? (
        <DriveEmbedFrame
          src={getDriveEmbedUrl(src, true)!}
          title={label}
          className="media-video"
        />
      ) : started && src ? (
        <video
          ref={videoRef}
          className="media-video"
          src={getMediaStreamUrl(src)}
          controls
          controlsList="nodownload nofullscreen noremoteplayback"
          disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()}
          muted
          loop={loop}
          playsInline
          preload="none"
          aria-label={label}
        />
      ) : (
        <>
          {posterSrc ? (
            (() => {
              const resolved = resolveRenderImage(posterSrc, 800)
              return (
                <Image
                  className="media-poster"
                  src={resolved.src}
                  alt={label || '27 Studio production media'}
                  fill
                  sizes="(max-width: 768px) 100vw, 480px"
                  unoptimized={resolved.unoptimized}
                />
              )
            })()
          ) : (
            <div className="poster-grid" aria-hidden="true" />
          )}
          {!hideLabel && <span className="media-label">{label}</span>}
          {src && (
            <button
              className="media-play"
              type="button"
              onClick={() => setStarted(true)}
              aria-label={label}
            >
              <span aria-hidden="true">▶</span>
            </button>
          )}
        </>
      )}
    </div>
  )
}
