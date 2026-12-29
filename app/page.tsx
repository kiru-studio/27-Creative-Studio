import type { Metadata } from "next";
import { siteContent, getSiteBaseUrl } from "@/lib/site-content";
import {
  getDriveEmbedUrl,
  getDriveThumbnailUrl,
  getMediaStreamUrl,
  resolveRenderImage,
} from "@/lib/media-utils";
import { HomePageClient } from "@/components/home-page-client";

export const revalidate = 3600;

const siteUrl = getSiteBaseUrl();

function formatIsoDuration(seconds?: number): string | undefined {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins > 0 && secs > 0) return `PT${mins}M${secs}S`;
  if (mins > 0) return `PT${mins}M`;
  return `PT${secs}S`;
}

export const metadata: Metadata = {
  title: siteContent.seo.title,
  description: siteContent.seo.description,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: siteContent.seo.ogTitle,
    description: siteContent.seo.ogDescription,
    url: siteUrl,
    siteName: siteContent.seo.siteName,
    locale: "en_IN",
    type: "website",
    images: [
      siteContent.seo.ogImage && siteContent.seo.ogImage !== "/images/og-preview.png"
        ? {
            url: siteContent.seo.ogImage,
            alt: siteContent.seo.ogTitle,
          }
        : {
            url: "/images/og-preview.png",
            width: 2400,
            height: 1260,
            alt: siteContent.seo.ogTitle,
            type: "image/png",
          },
    ],
  },
  twitter: {
    card: siteContent.seo.twitterCard,
    title: siteContent.seo.twitterTitle,
    description: siteContent.seo.twitterDescription,
    images: [siteContent.seo.twitterImage || siteContent.seo.ogImage || "/images/og-preview.png"],
  },
};

function mapAreaServedType(area: string): "City" | "State" | "Country" {
  const lower = area.trim().toLowerCase();
  if (lower === "india") return "Country";
  if (lower === "tamil nadu") return "State";
  return "City";
}

export default function Page() {
  const areas = siteContent.seo.business?.areaServed || [
    "Thoothukudi",
    "Tuticorin",
    "Tirunelveli",
    "Tamil Nadu",
    "India",
  ];
  const leadPerson = siteContent.people?.[0];
  const heroVideoSrcRaw = siteContent.hero?.videoSrc || "";
  const heroDriveEmbedUrl = getDriveEmbedUrl(heroVideoSrcRaw);
  const heroVideoPath = heroVideoSrcRaw && !heroDriveEmbedUrl ? getMediaStreamUrl(heroVideoSrcRaw) : "";
  const heroVideoUrl = heroVideoPath.startsWith("http")
    ? heroVideoPath
    : heroVideoPath
      ? `${siteUrl}${heroVideoPath}`
      : "";
  const heroPosterRaw =
    siteContent.hero?.posterSrc ||
    getDriveThumbnailUrl(heroVideoSrcRaw, 1280) ||
    `${siteUrl}/images/og-preview.png`;
  const heroPosterUrl = heroPosterRaw.startsWith("/")
    ? `${siteUrl}${heroPosterRaw}`
    : resolveRenderImage(heroPosterRaw, 1280).src;

  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: siteContent.seo.siteName || "27 Creative Studio",
      alternateName: [
        "27 Studio",
        "27 Creative Studio",
        "27CreativeStudio",
        "27 Creative Studio Thoothukudi",
      ],
      description: siteContent.seo.description,
      publisher: {
        "@id": `${siteUrl}/#organization`,
      },
      inLanguage: "en-IN",
    },
    {
      "@type": ["LocalBusiness", "ProfessionalService"],
      "@id": `${siteUrl}/#organization`,
      name: siteContent.seo.business?.name || "27 Creative Studio",
      alternateName: [
        "27 Studio",
        "27 Creative Studio",
        "27CreativeStudio",
        "27 Creative Studio Thoothukudi",
      ],
      url: siteUrl,
      logo: `${siteUrl}/images/27-studio-symbol.png`,
      image: `${siteUrl}/images/og-preview.png`,
      description:
        siteContent.seo.business?.description || siteContent.seo.description,
      telephone: siteContent.seo.business?.telephone || "+91 83004 78244",
      email: siteContent.seo.business?.email || "hello@27creativestudio.com",
      priceRange: "₹₹",
      currenciesAccepted: "INR",
      paymentAccepted: "Cash, UPI, Bank Transfer",
      hasMap:
        "https://maps.google.com/?q=Polpettai,+Thoothukudi,+Tamil+Nadu+628002",
      founder: {
        "@id": `${siteUrl}/#founder`,
      },
      address: {
        "@type": "PostalAddress",
        ...(siteContent.seo.business?.address || {
          streetAddress: "Polpettai / Ettayapuram Road",
          addressLocality: "Thoothukudi",
          addressRegion: "Tamil Nadu",
          postalCode: "628002",
          addressCountry: "IN",
        }),
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 8.7642,
        longitude: 78.1348,
      },
      contactPoint: {
        "@type": "ContactPoint",
        telephone: siteContent.seo.business?.telephone || "+91 83004 78244",
        contactType: "customer service",
        areaServed: "IN",
        availableLanguage: ["English", "Tamil"],
      },
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
          ],
          opens: "09:00",
          closes: "20:00",
        },
      ],
      areaServed: areas.map((area) => ({
        "@type": mapAreaServedType(area),
        name: area,
      })),
      sameAs: (siteContent.seo.business?.sameAs || [
        "https://instagram.com/27creativestudio",
      ]).filter((u) => !u.startsWith("https://wa.me/")),
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Video Production & Instagram Growth Services",
        itemListElement: (siteContent.packages || []).map((pkg) => ({
          "@type": "Offer",
          itemOffered: {
            "@type": "Service",
            name: pkg.name,
            description: pkg.tagline || pkg.description,
          },
        })),
      },
    },
    {
      "@type": "Person",
      "@id": `${siteUrl}/#founder`,
      name: leadPerson?.name || "Ram Kumar",
      jobTitle: leadPerson?.role || "Creative Lead",
      worksFor: {
        "@id": `${siteUrl}/#organization`,
      },
    },
  ];

  if (heroVideoUrl || heroDriveEmbedUrl) {
    const heroDuration = formatIsoDuration(siteContent.hero.durationSeconds);
    graph.push({
      "@type": "VideoObject",
      "@id": `${siteUrl}/#hero-reel`,
      name: `${siteContent.seo.siteName} Showreel — ${siteContent.hero.posterLabel || "Thoothukudi Reels"}`,
      description: siteContent.hero.body,
      thumbnailUrl: [heroPosterUrl],
      ...(heroDriveEmbedUrl ? { embedUrl: heroDriveEmbedUrl } : { contentUrl: heroVideoUrl }),
      ...(heroDuration ? { duration: heroDuration } : {}),
      uploadDate: siteContent.hero.uploadDate || siteContent.seo.lastUpdated || "2026-11-19T06:00:00+05:30",
      publisher: {
        "@id": `${siteUrl}/#organization`,
      },
    });
  }

  // Auto-emit VideoObject schema for any reels, films, or case studies that have videoSrc set
  const portfolioItems = [
    ...(siteContent.reels || []),
    ...(siteContent.films || []),
    ...(siteContent.caseStudies || []),
  ];
  portfolioItems.forEach((item, idx) => {
    if (!item.videoSrc) return;
    const driveEmbed = getDriveEmbedUrl(item.videoSrc);
    const rawStream = !driveEmbed ? getMediaStreamUrl(item.videoSrc) : "";
    const fullUrl = rawStream.startsWith("http")
      ? rawStream
      : rawStream
        ? `${siteUrl}${rawStream}`
        : "";
    const rawThumb =
      item.posterSrc ||
      getDriveThumbnailUrl(item.videoSrc, 1280) ||
      `${siteUrl}/images/og-preview.png`;
    const thumbUrl = rawThumb.startsWith("/")
      ? `${siteUrl}${rawThumb}`
      : resolveRenderImage(rawThumb, 1280).src;
    const itemDuration = formatIsoDuration(item.durationSeconds);

    graph.push({
      "@type": "VideoObject",
      "@id": `${siteUrl}/#portfolio-video-${idx}`,
      name: `${item.client ? `${item.client} — ` : ""}${item.title}`,
      description:
        item.goal || item.result || `${item.type} produced by 27 Creative Studio`,
      thumbnailUrl: [thumbUrl],
      ...(driveEmbed ? { embedUrl: driveEmbed } : { contentUrl: fullUrl }),
      ...(itemDuration ? { duration: itemDuration } : {}),
      uploadDate: item.uploadDate || siteContent.seo.lastUpdated || "2026-11-19T06:00:00+05:30",
      publisher: {
        "@id": `${siteUrl}/#organization`,
      },
    });
  });

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <HomePageClient />
    </>
  );
}
