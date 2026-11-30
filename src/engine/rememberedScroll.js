"use client";

// Where each scrolling entry (a reading, a problem set) was left, remembered
// in this browser, so it opens right there again: after switching entries,
// leaving the lesson, or reloading. Every access to storage is wrapped, so
// without it pages just open at their start.

import { useLayoutEffect } from "react";

const scrollStorageKey = (entry) => `gradient.scroll.${entry.id}`;
const SAVE_DELAY_MS = 150;

export function loadScroll(entry) {
  try {
    const value = Number(window.localStorage.getItem(scrollStorageKey(entry)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveScroll(entry, value) {
  try {
    window.localStorage.setItem(scrollStorageKey(entry), String(Math.max(0, Math.round(value))));
  } catch {
    // Remembering is a nicety; without storage the page opens at its start.
  }
}

// Saves are put off until scrolling pauses, so a long scroll writes once.
export function createScrollSaver(entry) {
  let timer = 0;
  let pending = null;
  const flush = () => {
    window.clearTimeout(timer);
    timer = 0;
    if (pending !== null) saveScroll(entry, pending);
    pending = null;
  };
  return {
    save(value) {
      pending = value;
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, SAVE_DELAY_MS);
    },
    flush,
  };
}

// For a scroller on the site itself: puts it back where it was left before
// the first paint, and again once the fonts are in (they can change how tall
// the page is) unless the learner has started scrolling by then.
export function useRememberedScroll(scrollerRef, entry) {
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !entry) return undefined;
    const saved = loadScroll(entry);
    const saver = createScrollSaver(entry);
    let hasMoved = false;
    const restore = () => {
      if (!hasMoved && saved) scroller.scrollTop = saved;
    };
    restore();
    let frameId = 0;
    document.fonts?.ready.then(() => {
      frameId = window.requestAnimationFrame(restore);
    });
    const markMoved = () => {
      hasMoved = true;
    };
    const handleScroll = () => saver.save(scroller.scrollTop);
    const moveEvents = ["wheel", "touchstart", "keydown", "pointerdown"];
    moveEvents.forEach((name) => scroller.addEventListener(name, markMoved, { passive: true }));
    scroller.addEventListener("scroll", handleScroll, { passive: true });
    // A reload right after scrolling still keeps the last place.
    window.addEventListener("pagehide", saver.flush);
    return () => {
      window.cancelAnimationFrame(frameId);
      moveEvents.forEach((name) => scroller.removeEventListener(name, markMoved));
      scroller.removeEventListener("scroll", handleScroll);
      window.removeEventListener("pagehide", saver.flush);
      saver.flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.id]);
}
