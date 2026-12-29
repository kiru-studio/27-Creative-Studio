import fs from 'node:fs';
import path from 'node:path';
import type { MetadataRoute } from 'next';
import { getSiteBaseUrl, siteContent } from '@/lib/site-content';
import { SERVICE_LANDING_PAGES, getCaseStudyPages } from '@/lib/seo-pages';
import { getDriveEmbedUrl, getDriveThumbnailUrl, getMediaStreamUrl } from '@/lib/media-utils';

function resolveLastModified(): Date {
  if (siteContent.seo?.lastUpdated) {
    const parsed = new Date(siteContent.seo.lastUpdated);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  try {
    const stat = fs.statSync(path.join(process.cwd(), 'content', 'site-content.json'));
    return stat.mtime;
  } catch {
    return new Date('2026-12-29T00:00:00Z');
  }
}

function toAbsoluteUrl(baseUrl: string, maybeRelative: string): string {
  if (maybeRelative.startsWith('http://') || maybeRelative.startsWith('https://')) {
    return maybeRelative;
  }
  return `${baseUrl}${maybeRelative.startsWith('/') ? maybeRelative : `/${maybeRelative}`}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildSitemapVideoEntry(
  baseUrl: string,
  fallbackDate: Date,
  item: {
    title: string;
    description: string;
    videoSrc?: string;
    posterSrc?: string;
    durationSeconds?: number;
    uploadDate?: string;
  },
) {
  if (!item.videoSrc) return null;
  const embedUrl = getDriveEmbedUrl(item.videoSrc);
  const streamUrl = !embedUrl ? getMediaStreamUrl(item.videoSrc) : '';
  const thumbRaw =
    item.posterSrc ||
    getDriveThumbnailUrl(item.videoSrc, 1280) ||
    '/images/og-preview.png';

  const pubDate = item.uploadDate || fallbackDate.toISOString();

  return {
    title: escapeXml(item.title),
    thumbnail_loc: escapeXml(toAbsoluteUrl(baseUrl, thumbRaw)),
    description: escapeXml(item.description),
    ...(embedUrl
      ? { player_loc: escapeXml(embedUrl) }
      : streamUrl
        ? { content_loc: escapeXml(toAbsoluteUrl(baseUrl, streamUrl)) }
        : {}),
    ...(item.durationSeconds && item.durationSeconds > 0
      ? { duration: Math.round(item.durationSeconds) }
      : {}),
    publication_date: pubDate,
  };
}

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteBaseUrl();
  const lastModified = resolveLastModified();

  const homeVideos = [
    ...(siteContent.hero.videoSrc
      ? [
          buildSitemapVideoEntry(baseUrl, lastModified, {
            title: `${siteContent.seo.siteName} Showreel — ${siteContent.hero.posterLabel || 'Thoothukudi Reels'}`,
            description: siteContent.hero.body,
            videoSrc: siteContent.hero.videoSrc,
            posterSrc: siteContent.hero.posterSrc,
            durationSeconds: siteContent.hero.durationSeconds,
            uploadDate: siteContent.hero.uploadDate,
          }),
        ]
      : []),
    ...(siteContent.reels || []).map((item) =>
      buildSitemapVideoEntry(baseUrl, lastModified, {
        title: `${item.client ? `${item.client} — ` : ''}${item.title}`,
        description: item.goal || item.result || `${item.type} produced by 27 Creative Studio`,
        videoSrc: item.videoSrc,
        posterSrc: item.posterSrc,
        durationSeconds: item.durationSeconds,
        uploadDate: item.uploadDate,
      }),
    ),
    ...(siteContent.films || []).map((item) =>
      buildSitemapVideoEntry(baseUrl, lastModified, {
        title: `${item.client ? `${item.client} — ` : ''}${item.title}`,
        description: item.goal || item.result || `${item.type} produced by 27 Creative Studio`,
        videoSrc: item.videoSrc,
        posterSrc: item.posterSrc,
        durationSeconds: item.durationSeconds,
        uploadDate: item.uploadDate,
      }),
    ),
  ].filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  const serviceRoutes: MetadataRoute.Sitemap = SERVICE_LANDING_PAGES.map(
    (svc) => ({
      url: `${baseUrl}/services/${svc.slug}`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.85,
    }),
  );

  const workRoutes: MetadataRoute.Sitemap = getCaseStudyPages().map((cs) => {
    const videoEntry = buildSitemapVideoEntry(baseUrl, lastModified, {
      title: `${cs.client} — ${cs.title}`,
      description: cs.shot || cs.result || cs.goal || `${cs.type} produced by 27 Creative Studio`,
      videoSrc: cs.videoSrc,
      posterSrc: cs.posterSrc,
      durationSeconds: cs.durationSeconds,
      uploadDate: cs.uploadDate,
    });
    const caseDate = cs.uploadDate ? new Date(cs.uploadDate) : lastModified;

    return {
      url: `${baseUrl}/work/${cs.slug}`,
      lastModified: !Number.isNaN(caseDate.getTime()) ? caseDate : lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
      ...(cs.posterSrc ? { images: [toAbsoluteUrl(baseUrl, cs.posterSrc)] } : {}),
      ...(videoEntry ? { videos: [videoEntry] } : {}),
    };
  });

  return [
    {
      url: `${baseUrl}/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1.0,
      ...(homeVideos.length > 0 ? { videos: homeVideos } : {}),
    },
    {
      url: `${baseUrl}/services`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...serviceRoutes,
    {
      url: `${baseUrl}/work`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...workRoutes,
    {
      url: `${baseUrl}/privacy`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ];
}
