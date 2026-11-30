import React, { useEffect, useMemo, useRef, useState } from "react";

// Double-clicking the card toggles fullscreen, except on these. Content with its
// own double-click gesture opts out with data-fullscreen-ignore.
const FULLSCREEN_IGNORE_SELECTOR =
  "a, button, input, textarea, select, label, iframe, video, audio, [role='button'], [contenteditable='true'], [data-fullscreen-ignore]";
export const FULLSCREEN_ANIMATION_MS = 720;
// Sent on window to ask any fullscreen card to go back to card mode (the deck
// does this before dealing a new card on top of it).
export const EXIT_FULLSCREEN_EVENT = "info-card:exit-fullscreen";

const DEAL_TILT_MIN_DEG = 1.6;
const DEAL_TILT_MAX_DEG = 3.9;
const DEAL_TILT_SEQUENCE_DEG = [3.45, 2.45, 1.95, 3.7, 2.9, 2.15, 3.2, 2.6];
const DEAL_TILT_CYCLE_ADJUSTMENTS_DEG = [-0.1, 0.09, -0.05];

function clampTiltMagnitude(value) {
  return Math.min(DEAL_TILT_MAX_DEG, Math.max(DEAL_TILT_MIN_DEG, value));
}

function resolveTiltIndex(dealIndex) {
  if (!Number.isFinite(dealIndex)) {
    return 0;
  }

  return Math.max(0, Math.abs(Math.trunc(dealIndex)));
}

function generateCardTilt(dealIndex) {
  const tiltIndex = resolveTiltIndex(dealIndex);
  const direction = tiltIndex % 2 === 0 ? -1 : 1;
  const baseMagnitude = DEAL_TILT_SEQUENCE_DEG[tiltIndex % DEAL_TILT_SEQUENCE_DEG.length];
  const cycleAdjustment =
    DEAL_TILT_CYCLE_ADJUSTMENTS_DEG[
      Math.floor(tiltIndex / DEAL_TILT_SEQUENCE_DEG.length) %
        DEAL_TILT_CYCLE_ADJUSTMENTS_DEG.length
    ];
  const magnitude = clampTiltMagnitude(baseMagnitude + cycleAdjustment);

  return (magnitude * direction).toFixed(2);
}

function clearActiveTextSelection() {
  window.getSelection?.()?.removeAllRanges();
}

function shouldIgnoreFullscreenEvent(event) {
  return event.target instanceof Element && event.target.closest(FULLSCREEN_IGNORE_SELECTOR);
}

export function useInfoCardDealStyle(dealIndex = null) {
  const cardTilt = useMemo(() => generateCardTilt(dealIndex), [dealIndex]);

  return useMemo(
    () => ({
      "--info-card-deal-tilt": `${cardTilt}deg`,
    }),
    [cardTilt]
  );
}

function InfoCard({
  screenClassName = "",
  cardClassName = "",
  role = "region",
  ariaLabel,
  dealIndex = null,
  children,
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenMotion, setFullscreenMotion] = useState(null);
  const [hasEntered, setHasEntered] = useState(false);
  const handledDoubleClickMouseDownRef = useRef(false);
  const shellRef = useRef(null);
  const contentRef = useRef(null);
  const screenClassNames = [
    "info-card-screen",
    screenClassName,
    isFullscreen ? "is-card-fullscreen" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const cardClassNames = [
    "info-card-shell",
    cardClassName,
    hasEntered ? "has-entered" : "",
    isFullscreen ? "is-card-fullscreen" : "",
    fullscreenMotion ? `is-${fullscreenMotion}-fullscreen` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const cardStyle = useInfoCardDealStyle(dealIndex);

  useEffect(() => {
    const entryTimeoutId = window.setTimeout(() => {
      setHasEntered(true);
    }, 820);

    return () => {
      window.clearTimeout(entryTimeoutId);
    };
  }, []);

  useEffect(() => {
    if (!fullscreenMotion) {
      return undefined;
    }

    const motionTimeoutId = window.setTimeout(() => {
      setFullscreenMotion(null);
    }, FULLSCREEN_ANIMATION_MS);

    return () => {
      window.clearTimeout(motionTimeoutId);
    };
  }, [fullscreenMotion]);

  const enterFullscreen = () => {
    setHasEntered(true);
    setIsFullscreen(true);
    setFullscreenMotion("entering");
  };

  const exitFullscreen = () => {
    setIsFullscreen(false);
    setFullscreenMotion("exiting");
  };

  const toggleFullscreen = () => {
    clearActiveTextSelection();

    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }

    window.requestAnimationFrame(clearActiveTextSelection);
  };

  const handleCardMouseDown = (event) => {
    if (event.detail <= 1 || shouldIgnoreFullscreenEvent(event)) {
      return;
    }

    event.preventDefault();

    if (event.detail === 2) {
      handledDoubleClickMouseDownRef.current = true;
      toggleFullscreen();
      return;
    }

    clearActiveTextSelection();
  };

  const handleCardDoubleClick = (event) => {
    if (shouldIgnoreFullscreenEvent(event)) {
      return;
    }

    event.preventDefault();

    if (handledDoubleClickMouseDownRef.current) {
      handledDoubleClickMouseDownRef.current = false;
      clearActiveTextSelection();
      return;
    }

    toggleFullscreen();
  };

  useEffect(() => {
    if (!isFullscreen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        exitFullscreen();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener(EXIT_FULLSCREEN_EVENT, exitFullscreen);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(EXIT_FULLSCREEN_EVENT, exitFullscreen);
    };
  }, [isFullscreen]);

  // Card content is laid out once at the card-mode size and scaled as a whole to
  // fit the card's current size, so fullscreen shows the same arrangement
  // (same line breaks) only bigger, and the transition is a single smooth zoom.
  // When the card's shape differs from the layout's (fullscreen is wider), the
  // spare space on each side, in layout pixels, is exposed as
  // --info-card-extra-x / -y so edge-anchored pieces (a sidebar, a corner
  // control) can translate out to the card's edges.
  useEffect(() => {
    const shell = shellRef.current;
    const content = contentRef.current;
    if (!shell || !content || typeof ResizeObserver === "undefined") return undefined;

    const observer = new ResizeObserver(() => {
      const baseWidth = Math.max(1, content.offsetWidth);
      const baseHeight = Math.max(1, content.offsetHeight);
      let scale = Math.min(shell.clientWidth / baseWidth, shell.clientHeight / baseHeight);
      if (Math.abs(scale - 1) < 0.002) scale = 1;
      const extraX = Math.max(0, (shell.clientWidth / scale - baseWidth) / 2);
      const extraY = Math.max(0, (shell.clientHeight / scale - baseHeight) / 2);
      content.style.setProperty("--info-card-content-scale", String(scale));
      content.style.setProperty("--info-card-extra-x", `${extraX < 0.5 ? 0 : extraX}px`);
      content.style.setProperty("--info-card-extra-y", `${extraY < 0.5 ? 0 : extraY}px`);
    });
    observer.observe(shell);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  return (
    <main className={screenClassNames} aria-live="polite">
      <section
        ref={shellRef}
        className={cardClassNames}
        role={role}
        aria-label={ariaLabel}
        style={cardStyle}
        onMouseDown={handleCardMouseDown}
        onDoubleClick={handleCardDoubleClick}
      >
        <div ref={contentRef} className="info-card-content">
          {children}
        </div>
      </section>
    </main>
  );
}

export default InfoCard;
