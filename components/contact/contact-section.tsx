"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { useHydratedReducedMotion } from "@/lib/use-hydrated-reduced-motion";
import { siteConfig } from "@/data/siteConfig";
import {
  businessTypes,
  needs as deliverablesList,
  channels,
  type ContactFormValues,
} from "@/data/contact";
import { Clapper } from "./clapper";
import { SlateHeader } from "./slate-header";
import { ChannelList } from "./channel-list";
import { ContactForm } from "./contact-form";
import { SuccessWrap } from "./success-wrap";
import { MobileBriefSheet } from "./mobile-brief-sheet";

interface ContactSectionProps {
  kicker?: string;
  heading?: string;
  subline?: string;
  serviceAreaNote?: string;
}

export function ContactSection({
  kicker = "Say Hello",
  heading = "Let's grow your brand.",
  subline = "Your business could be our next success story.",
  serviceAreaNote = "",
}: ContactSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: true, amount: 0.15 });
  const prefersReduced = useHydratedReducedMotion();
  const reducedMotion = prefersReduced || false;

  // Clapper & Slate State
  const [isShut, setIsShut] = useState(false);
  const [takeCount, setTakeCount] = useState(1);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const latestTimecodeRef = useRef("00:00:00:00");
  const [frozenTimecode, setFrozenTimecode] = useState<string | undefined>(undefined);
  const [mobileFormOpen, setMobileFormOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Live Slate Sync from Form
  const [formValues, setFormValues] = useState<Partial<ContactFormValues>>({
    businessType: "restaurant",
    needs: [],
  });

  // Derived codes for slate
  const selectedTypeObj = businessTypes.find((b) => b.id === formValues.businessType);
  const sceneCode = selectedTypeObj ? selectedTypeObj.sceneCode : "01";
  const businessTypeLabel = selectedTypeObj ? selectedTypeObj.label : undefined;

  const firstNeedId = formValues.needs && formValues.needs[0];
  const selectedNeedObj = deliverablesList.find((d) => d.id === firstNeedId);
  const rollCode = selectedNeedObj ? selectedNeedObj.rollCode : "A01";

  // Playful audio clapper sound
  const playClapSound = useCallback(() => {
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.07);
      gain.gain.setValueAtTime(0.8, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {
      // Audio fallback
    }
  }, []);

  const handleFormValuesChange = useCallback((vals: Partial<ContactFormValues>) => {
    setFormValues(vals);
  }, []);

  // Listen for package selection (event or ?package=... query) to auto-open mobile sheet & scroll
  useEffect(() => {
    const handlePackageEvent = () => {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setMobileFormOpen(true);
      }
    };
    const handleCloseSheet = () => {
      setMobileFormOpen(false);
    };
    window.addEventListener("select-package", handlePackageEvent);
    window.addEventListener("close-mobile-sheet", handleCloseSheet);

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const pkg = searchParams.get("package") || (window.location.hash.includes("package=") ? window.location.hash.split("package=")[1]?.split("&")[0] : null);
      if (pkg && window.location.hash.includes("contact")) {
        sectionRef.current?.scrollIntoView({ behavior: "smooth" });
        if (window.innerWidth < 1024) {
          setMobileFormOpen(true);
        }
      }
    } catch {}

    return () => {
      window.removeEventListener("select-package", handlePackageEvent);
      window.removeEventListener("close-mobile-sheet", handleCloseSheet);
    };
  }, []);

  const handleSubmitSuccess = (tc?: string) => {
    // 1. Snap clapper shut
    setIsShut(true);
    playClapSound();

    // 2. Freeze timecode
    const finalTc = tc || latestTimecodeRef.current;
    setFrozenTimecode(finalTc);

    // 3. Flash & screen shake
    if (!reducedMotion) {
      setIsFlashing(true);
      setIsShaking(true);
      setTimeout(() => setIsFlashing(false), 260);
      setTimeout(() => setIsShaking(false), 300);
    }

    // 4. Show success state
    setTimeout(() => {
      setIsSubmitted(true);
    }, 450);
  };

  const handleResetForm = () => {
    // Reopen clapper arm and increment take count
    setIsShut(false);
    setIsSubmitted(false);
    setFrozenTimecode(undefined);
    setTakeCount((prev) => prev + 1);
  };

  return (
    <section
      ref={sectionRef}
      id="contact"
      aria-labelledby="contact-heading"
      className="relative w-full py-16 sm:py-24 bg-[#0B0B0F] text-[#F4F1EA]"
    >
      <div className="w-full max-w-[var(--content-width)] mx-auto px-[var(--page-gutter)]">
        {/* ======================================================== */}
        {/* DESKTOP LAYOUT (lg+): Unified Two-Column Clapperboard    */}
        {/* ======================================================== */}
        <div className="hidden lg:flex w-full flex-col">
          {/* Top Movable Clapper Arm and Bar */}
          <Clapper
            isShut={isShut}
            reducedMotion={reducedMotion}
            onPlayfulSnap={playClapSound}
          />

          {/* Clapperboard Slate Body */}
          <motion.div
            initial={false}
            animate={
              isShaking && !reducedMotion
                ? { y: [0, -2, 2, -1, 1, 0], opacity: 1 }
                : { y: 0, opacity: 1 }
            }
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="relative w-full rounded-b-xl border border-[#2A2A30] bg-[#141419] p-8 md:p-10 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            {/* L-shaped Lime Corner Brackets */}
            <motion.div
              initial={false}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="absolute inset-0 pointer-events-none select-none z-10"
              aria-hidden="true"
            >
              <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#C6FF3D]" />
              <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#C6FF3D]" />
              <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#C6FF3D]" />
              <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#C6FF3D]" />
            </motion.div>

            {/* Subtle SVG Film Grain Overlay */}
            <div
              className="absolute inset-0 pointer-events-none opacity-[0.04] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
              aria-hidden="true"
            />

            {/* White Flash Overlay on Submit */}
            <AnimatePresence>
              {isFlashing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.65 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="absolute inset-0 bg-white z-30 pointer-events-none"
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            {/* Slate Header Row */}
            <SlateHeader
              businessName={formValues.businessName}
              businessTypeLabel={businessTypeLabel}
              sceneCode={sceneCode}
              rollCode={rollCode}
              takeCount={takeCount}
              isSubmitting={isShut && !isSubmitted}
              isFrozen={Boolean(frozenTimecode)}
              frozenTimecode={frozenTimecode}
              onTimecodeUpdate={(tc) => {
                latestTimecodeRef.current = tc;
              }}
              reducedMotion={reducedMotion}
            />

            {/* Main Slate Two-Column Content */}
            <div className="grid grid-cols-12 gap-14 items-start">
              {/* Left Column: Eyebrow, Heading, and Channels */}
              <div className="col-span-5 flex flex-col gap-6 sticky top-[15vh]">
                <div>
                  <p className="font-mono text-xs text-[#C6FF3D] uppercase tracking-widest">
                    {kicker}
                  </p>
                  <h2
                    id={!isMobileViewport ? "contact-heading" : undefined}
                    className="mt-2 text-4xl lg:text-5xl font-black uppercase tracking-tight text-[#F4F1EA] font-display leading-[0.95]"
                  >
                    {heading}
                  </h2>
                  {subline ? (
                    <p className="mt-3 text-sm text-[#A9A7A0] leading-relaxed max-w-md">
                      {subline}
                    </p>
                  ) : null}
                </div>

                <ChannelList channels={channels} reducedMotion={reducedMotion} />

                {serviceAreaNote ? (
                  <p className="text-xs font-mono text-[#A9A7A0]/60 leading-relaxed mt-2">
                    {serviceAreaNote}
                  </p>
                ) : null}
              </div>

              {/* Right Column: Interactive Contact Form or SuccessWrap State */}
              <div className="col-span-7">
                {!isMobileViewport && (
                  <AnimatePresence mode="wait">
                    {isSubmitted ? (
                      <SuccessWrap
                        key="success"
                        confirmationTimecode={frozenTimecode}
                        onReset={handleResetForm}
                        reducedMotion={reducedMotion}
                      />
                    ) : (
                      <motion.div
                        key="form"
                        initial={reducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={reducedMotion ? undefined : { opacity: 0 }}
                        transition={{ duration: 0.25 }}
                      >
                        <ContactForm
                          idPrefix=""
                          onFormValuesChange={handleFormValuesChange}
                          onSubmitSuccess={handleSubmitSuccess}
                          getCurrentTimecode={() => latestTimecodeRef.current}
                          reducedMotion={reducedMotion}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}
              </div>
            </div>
          </motion.div>
        </div>

        {/* ======================================================== */}
        {/* MOBILE LAYOUT (< lg): Standalone Clapperboard Card       */}
        {/* ======================================================== */}
        <div className="lg:hidden w-full flex flex-col gap-5">
          {/* 1. Clapperboard Alone (Matches Screenshot 1) */}
          <div className="w-full flex flex-col">
            <Clapper
              isShut={isShut}
              reducedMotion={reducedMotion}
              onPlayfulSnap={playClapSound}
            />

            <motion.div
              initial={false}
              animate={
                isShaking && !reducedMotion
                  ? { y: [0, -2, 2, -1, 1, 0], opacity: 1 }
                  : { y: 0, opacity: 1 }
              }
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="relative w-full rounded-b-xl border border-[#2A2A30] bg-[#141419] p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
            >
              {/* L-shaped Lime Corner Brackets */}
              <div
                className="absolute inset-0 pointer-events-none select-none z-10"
                aria-hidden="true"
              >
                <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#C6FF3D]" />
                <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#C6FF3D]" />
                <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#C6FF3D]" />
                <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#C6FF3D]" />
              </div>

              {/* Film Grain Overlay */}
              <div
                className="absolute inset-0 pointer-events-none opacity-[0.04] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
                aria-hidden="true"
              />

              {/* White Flash Overlay on Submit */}
              <AnimatePresence>
                {isFlashing && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.65 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="absolute inset-0 bg-white z-30 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
              </AnimatePresence>

              {/* Slate Body: Say Hello & Channels or SuccessWrap if submitted */}
              {isSubmitted ? (
                <div className="py-4">
                  <SuccessWrap
                    confirmationTimecode={frozenTimecode}
                    onReset={handleResetForm}
                    reducedMotion={reducedMotion}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <div>
                    <p className="font-mono text-xs text-[#C6FF3D] uppercase tracking-widest">
                      {kicker}
                    </p>
                    <h2
                      id={isMobileViewport ? "contact-heading" : undefined}
                      className="mt-1.5 text-3xl font-black uppercase tracking-tight text-[#F4F1EA] font-display leading-[0.95] m-0"
                    >
                      {heading}
                    </h2>
                  </div>

                  {/* Channels List */}
                  <ChannelList channels={channels} reducedMotion={reducedMotion} />

                  {/* Direct Action Buttons */}
                  <div className="flex items-center gap-2 pt-1 font-mono select-none">
                    <a
                      href="tel:8300478244"
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-[#2A2A30] bg-[#141419] text-xs text-[#F4F1EA] hover:border-[#C6FF3D] font-bold active:scale-95 transition-all"
                    >
                      <span>📞</span>
                      <span>CALL DIRECT</span>
                    </a>
                    <a
                      href={`https://wa.me/${siteConfig.whatsappNumber}?text=Hi%2027%20Creative%20Studio%2C%20I%20would%20like%20to%20grow%20my%20brand.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-[#C6FF3D] bg-[#C6FF3D] text-xs !text-[#0B0B0F] font-black active:scale-95 transition-all shadow-sm"
                    >
                      <span>💬</span>
                      <span>WHATSAPP</span>
                    </a>
                  </div>

                  {/* Button to open Slide-Up Cinema Slate Sheet */}
                  <button
                    type="button"
                    onClick={() => setMobileFormOpen(true)}
                    className="w-full mt-1.5 py-3 px-4 rounded-xl border border-[#C6FF3D] bg-[#C6FF3D]/10 hover:bg-[#C6FF3D]/20 text-xs font-mono font-bold text-[#C6FF3D] flex items-center justify-center gap-2 active:scale-98 transition-all shadow-[0_0_16px_rgba(198,255,61,0.15)] select-none"
                  >
                    <span>🎬</span>
                    <span className="tracking-wide">FILL PRODUCTION BRIEF</span>
                    <span className="text-[10px] text-[#F4F1EA]/70 font-normal">· 1 MIN</span>
                  </button>
                </div>
              )}
            </motion.div>
          </div>

          {/* Slide-Up Cinema Slate Sheet Modal for Phone */}
          {isMobileViewport && (
            <MobileBriefSheet
              isOpen={mobileFormOpen}
              onClose={() => setMobileFormOpen(false)}
              onFormValuesChange={handleFormValuesChange}
              onSubmitSuccess={(tc) => {
                setMobileFormOpen(false);
                handleSubmitSuccess(tc);
              }}
              getCurrentTimecode={() => latestTimecodeRef.current}
              reducedMotion={reducedMotion}
            />
          )}
        </div>
      </div>
    </section>
  );
}
