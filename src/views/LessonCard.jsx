import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MdChevronLeft } from "react-icons/md";
import InfoCard from "../components/InfoCard";
import { getLessonEntries } from "../engine/lessonContent";
import { findNextLesson } from "../engine/lessonRouting";
import BuildSandbox, { BuildSpaceSandbox } from "../sandboxes/BuildSandbox";
import { createTaskReporter, useTaskProgress } from "../engine/lessonTasks";
import {
  checklistStorageKey,
  clearVideoPosition,
  isTrackedEntry,
  loadEntryProgress,
  loadVideoPosition,
  loadVideoWatch,
  markWatched,
  readingShare,
  readingStorageKey,
  saveVideoPosition,
  saveVideoWatch,
  videoShare,
} from "../engine/lessonProgress";
import FoldingSandbox, { FoldingLineSandbox } from "../sandboxes/FoldingSandbox";
import SlopeSandbox from "../sandboxes/SlopeSandbox";
import { ARTICLES } from "../readings";
import ProblemSet from "../problemSets/ProblemSet";
import { createScrollSaver, loadScroll, useRememberedScroll } from "../engine/rememberedScroll";

const SANDBOXES = {
  "activation-slope": SlopeSandbox,
  "folding-line": FoldingLineSandbox,
  "folding-build": BuildSandbox,
  "folding-space": FoldingSandbox,
  "folding-build-space": BuildSpaceSandbox,
};

const PLACEHOLDER_VIDEO_WATCH_URL =
  "https://www.youtube.com/watch?v=aircAruvnKk&list=PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi&index=1";
const PLACEHOLDER_VIDEO_BASE_SRC =
  "https://www.youtube.com/embed/aircAruvnKk?list=PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi&modestbranding=1&rel=0";
const DOCUMENT_PLACEHOLDER_TITLE = "Document Placeholder Title";
const DOCUMENT_PLACEHOLDER_BODY = "Document body text placeholder.";
const SCROLL_FADE_EDGE_TOLERANCE_PX = 2;
const YOUTUBE_EMBED_ORIGIN = "https://www.youtube.com";
const YOUTUBE_STATE_ENDED = 0;
const YOUTUBE_STATE_PLAYING = 1;
const PLAN_COLLAPSE_DELAY_MS = 500;
// How long the pointer must rest at the card's left edge to open the plan, and
// how long after any press or release that edge stays inert.
const EDGE_OPEN_DWELL_MS = 240;
const EDGE_OPEN_QUIET_AFTER_PRESS_MS = 500;
const PLAN_TOGGLE_REVEAL_RADIUS_PX = 110;

function getVideoDisplayTitle(video, metadataByWatchUrl, lesson) {
  return metadataByWatchUrl[video.watchUrl]?.title ?? video.fallbackTitle ?? lesson.subtopic;
}

function getLessonPlanEntryLabel(entry) {
  if (entry.label) {
    return entry.label;
  }

  switch (entry.kind) {
    case "intro":
      return "Intro";
    case "next-up":
      return "Next Up";
    case "document":
      return "Document";
    case "reading":
      return "Reading";
    case "problem-set":
      return "Problem Set";
    case "lab-problem":
      return "Lab Problem";
    case "sandbox":
      return "Hands-On";
    case "video":
    default:
      return "Lecture";
  }
}

function buildPlaceholderPlaylist(lesson, nextLesson) {
  const entries = [
    {
      id: "intro",
      kind: "intro",
      label: "Intro",
    },
    {
      id: "lecture-1",
      kind: "video",
      label: "Lecture 1",
      watchUrl: PLACEHOLDER_VIDEO_WATCH_URL,
      fallbackTitle: lesson.subtopic,
      embedSrc: `${PLACEHOLDER_VIDEO_BASE_SRC}&start=0`,
    },
    {
      id: "problem-set-1",
      kind: "problem-set",
      label: "Problem Set 1",
    },
    {
      id: "lecture-2",
      kind: "video",
      label: "Lecture 2",
      watchUrl: PLACEHOLDER_VIDEO_WATCH_URL,
      fallbackTitle: `${lesson.subtopic}: Lecture 2`,
      embedSrc: `${PLACEHOLDER_VIDEO_BASE_SRC}&start=90`,
    },
    {
      id: "document-1",
      kind: "document",
      label: "Document 1",
      title: DOCUMENT_PLACEHOLDER_TITLE,
      body: DOCUMENT_PLACEHOLDER_BODY,
    },
    {
      id: "lab-problem-1",
      kind: "lab-problem",
      label: "Lab Problem 1",
    },
    {
      id: "document-2",
      kind: "document",
      label: "Document 2",
      title: DOCUMENT_PLACEHOLDER_TITLE,
      body: DOCUMENT_PLACEHOLDER_BODY,
    },
    {
      id: "lecture-3",
      kind: "video",
      label: "Lecture 3",
      watchUrl: PLACEHOLDER_VIDEO_WATCH_URL,
      fallbackTitle: `${lesson.subtopic}: Lecture 3`,
      embedSrc: `${PLACEHOLDER_VIDEO_BASE_SRC}&start=180`,
    },
    {
      id: "problem-set-2",
      kind: "problem-set",
      label: "Problem Set 2",
    },
    {
      id: "lab-problem-2",
      kind: "lab-problem",
      label: "Lab Problem 2",
    },
    {
      id: "document-3",
      kind: "document",
      label: "Document 3",
      title: DOCUMENT_PLACEHOLDER_TITLE,
      body: DOCUMENT_PLACEHOLDER_BODY,
    },
    {
      id: "problem-set-3",
      kind: "problem-set",
      label: "Problem Set 3",
    },
    {
      id: "lab-problem-3",
      kind: "lab-problem",
      label: "Lab Problem 3",
    },
  ];

  if (nextLesson) {
    entries.push({
      id: "next-up",
      kind: "next-up",
      label: "Next Up",
      nextLesson,
    });
  }

  return entries;
}

function getYouTubeId(src) {
  const match = /\/embed\/([\w-]{6,})/.exec(src) ?? /[?&]v=([\w-]{6,})/.exec(src);
  return match ? match[1] : null;
}

// The video's own thumbnail, shown the moment a lecture opens so it never
// starts on a black screen while YouTube's player loads over it. Falls back
// to the smaller thumbnail when there's no full-resolution one (YouTube then
// serves a 120px placeholder).
function YouTubePoster({ videoId }) {
  const [quality, setQuality] = useState("maxresdefault");

  useEffect(() => {
    setQuality("maxresdefault");
  }, [videoId]);

  if (!videoId) return null;

  const useFallback = () => setQuality((current) => (current === "maxresdefault" ? "hqdefault" : current));

  return (
    <img
      className="lesson-card-player-poster"
      src={`https://i.ytimg.com/vi/${videoId}/${quality}.jpg`}
      alt=""
      aria-hidden="true"
      onError={useFallback}
      onLoad={(event) => {
        if (event.currentTarget.naturalWidth <= 120) useFallback();
      }}
    />
  );
}

// The embed's start time moved to where the lecture was left (in whole
// seconds, which is what the player takes).
function withStartAt(src, at) {
  if (!at) return src;
  const seconds = Math.floor(at);
  return /[?&]start=\d+/.test(src)
    ? src.replace(/([?&]start=)\d+/, `$1${seconds}`)
    : `${src}${src.includes("?") ? "&" : "?"}start=${seconds}`;
}

// enablejsapi lets the embedded player post its state (playing, ended, ...) to this page.
function withYouTubeJsApi(src) {
  if (src.includes("enablejsapi=")) return src;
  return `${src}${src.includes("?") ? "&" : "?"}enablejsapi=1`;
}

// Listens for the embedded YouTube player reaching the end of the video, and
// passes on what it reports as it plays (its time and the video's length) to
// `onInfo`. The player only reports after a "listening" handshake, which is
// retried until it answers because the iframe may still be loading.
function useYouTubeEnded(frameRef, entryKey, onEnded, onInfo) {
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onInfoRef = useRef(onInfo);
  onInfoRef.current = onInfo;

  useEffect(() => {
    const frame = frameRef.current;
    if (!entryKey || !frame) return undefined;

    let hasAnswered = false;
    const post = (message) => {
      frame.contentWindow?.postMessage(JSON.stringify(message), YOUTUBE_EMBED_ORIGIN);
    };
    const handshake = window.setInterval(() => {
      if (hasAnswered) {
        window.clearInterval(handshake);
        return;
      }
      post({ event: "listening", id: entryKey, channel: "widget" });
      post({ event: "command", func: "addEventListener", args: ["onStateChange"], id: entryKey, channel: "widget" });
    }, 250);
    const handshakeTimeout = window.setTimeout(() => window.clearInterval(handshake), 15000);

    const handleMessage = (event) => {
      if (event.source !== frame.contentWindow || event.origin !== YOUTUBE_EMBED_ORIGIN) return;
      let data;
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      hasAnswered = true;
      if (data?.event === "infoDelivery" && data.info) onInfoRef.current?.(data.info);
      if (data?.event === "onStateChange") onInfoRef.current?.({ playerState: data.info });
      const state =
        data?.event === "onStateChange"
          ? data.info
          : data?.event === "infoDelivery"
            ? data.info?.playerState
            : undefined;
      if (state === YOUTUBE_STATE_ENDED) onEndedRef.current?.();
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.clearInterval(handshake);
      window.clearTimeout(handshakeTimeout);
      window.removeEventListener("message", handleMessage);
    };
  }, [frameRef, entryKey]);
}

// How often what's been watched of a lecture is saved while it plays, and
// how often where it's at.
const VIDEO_SAVE_EVERY_MS = 3000;
const VIDEO_POSITION_SAVE_EVERY_MS = 1000;

function LessonContent({
  entry,
  metadataByWatchUrl,
  lesson,
  onLessonNavigate,
  onVideoEnded,
  onTaskState,
  onEntryProgress,
}) {
  const videoLoadFrameRef = useRef(0);
  const videoLoadFallbackRef = useRef(0);
  const lectureFrameRef = useRef(null);
  const isLectureVideo = entry?.kind === "video";
  const [isLectureVideoLoaded, setIsLectureVideoLoaded] = useState(false);

  // Which seconds of the lecture have been played. Between two of the
  // player's updates while it plays, the video can only have moved as far
  // as the real time that passed allows at its playback speed (with a
  // little slack for updates arriving late). A move that fits played, so
  // the seconds in between count as watched, at any speed and however
  // rarely updates come (a background tab gets them seldom). A move past
  // that is a skip and doesn't count. Pausing starts over, so a skip after
  // a pause never counts either.
  const watchRef = useRef(null);
  const lastTimeRef = useRef(null);
  const lastWallRef = useRef(0);
  const rateRef = useRef(1);
  const isPlayingRef = useRef(false);
  const lastSaveRef = useRef(0);
  // Where the lecture was left: it opens there (read once, as it opens), and
  // where it is now is saved as it plays or is moved, and when it closes.
  const resumeAtRef = useRef(undefined);
  if (resumeAtRef.current === undefined) resumeAtRef.current = isLectureVideo ? loadVideoPosition(entry) : null;
  const positionRef = useRef(null);
  const lastPositionSaveRef = useRef(0);
  const savePosition = () => {
    if (isLectureVideo && positionRef.current !== null) {
      saveVideoPosition(entry, positionRef.current, watchRef.current?.duration);
    }
  };
  const savePositionRef = useRef(savePosition);
  savePositionRef.current = savePosition;
  useEffect(() => {
    if (!isLectureVideo) return undefined;
    const handlePageHide = () => savePositionRef.current();
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      savePositionRef.current();
    };
  }, [isLectureVideo, entry?.id]);
  const handleLectureEnded = () => {
    positionRef.current = null;
    clearVideoPosition(entry);
    onVideoEnded?.();
  };
  useEffect(() => {
    watchRef.current = isLectureVideo ? loadVideoWatch(entry) : null;
    lastTimeRef.current = null;
    rateRef.current = 1;
    isPlayingRef.current = false;
    return () => {
      if (isLectureVideo && watchRef.current) saveVideoWatch(entry, watchRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLectureVideo, entry?.id]);
  const handleVideoInfo = (info) => {
    const watch = watchRef.current;
    if (!watch) return;
    if (info.duration > 0 && Math.ceil(info.duration) !== watch.seconds.length) {
      const seconds = new Uint8Array(Math.ceil(info.duration));
      seconds.set(watch.seconds.subarray(0, seconds.length));
      watch.duration = info.duration;
      watch.seconds = seconds;
    }
    if (typeof info.playbackRate === "number" && info.playbackRate > 0) rateRef.current = info.playbackRate;
    if (typeof info.currentTime === "number" && info.currentTime > 0) {
      positionRef.current = info.currentTime;
      const wall = performance.now();
      if (wall - lastPositionSaveRef.current > VIDEO_POSITION_SAVE_EVERY_MS) {
        lastPositionSaveRef.current = wall;
        savePosition();
      }
    }
    if (typeof info.playerState === "number") {
      isPlayingRef.current = info.playerState === YOUTUBE_STATE_PLAYING;
      if (!isPlayingRef.current) lastTimeRef.current = null;
    }
    if (typeof info.currentTime !== "number" || !isPlayingRef.current) return;
    const now = performance.now();
    const last = lastTimeRef.current;
    const elapsed = (now - lastWallRef.current) / 1000;
    lastTimeRef.current = info.currentTime;
    lastWallRef.current = now;
    if (last === null || info.currentTime <= last) return;
    if (info.currentTime - last > elapsed * rateRef.current * 1.25 + 0.75) return;
    markWatched(watch, last, info.currentTime);
    onEntryProgress?.(entry.id, videoShare(watch, entry));
    if (now - lastSaveRef.current > VIDEO_SAVE_EVERY_MS) {
      lastSaveRef.current = now;
      saveVideoWatch(entry, watch);
    }
  };

  useYouTubeEnded(
    lectureFrameRef,
    isLectureVideo ? `${entry.id}-${entry.embedSrc ?? PLACEHOLDER_VIDEO_BASE_SRC}` : null,
    handleLectureEnded,
    handleVideoInfo
  );

  useEffect(() => {
    window.cancelAnimationFrame(videoLoadFrameRef.current);
    window.clearTimeout(videoLoadFallbackRef.current);

    if (!isLectureVideo) {
      setIsLectureVideoLoaded(false);
      return undefined;
    }

    setIsLectureVideoLoaded(false);
    videoLoadFallbackRef.current = window.setTimeout(() => {
      setIsLectureVideoLoaded(true);
    }, 1200);

    return () => {
      window.cancelAnimationFrame(videoLoadFrameRef.current);
      window.clearTimeout(videoLoadFallbackRef.current);
    };
  }, [isLectureVideo, entry?.id, entry?.embedSrc]);

  if (!entry) {
    return null;
  }

  if (entry.kind === "intro") {
    return (
      <section className="lesson-card-intro" aria-label={`${lesson.subtopic} introduction`}>
        <h1 className="lesson-card-intro-title">
          <span className="lesson-card-intro-kicker">{lesson.topic}</span>
          <span className="lesson-card-intro-main">{lesson.subtopic}</span>
        </h1>
        <p className="lesson-card-intro-subtitle">{lesson.section}</p>
      </section>
    );
  }

  if (entry.kind === "next-up") {
    const nextLesson = entry.nextLesson;

    if (!nextLesson) {
      return null;
    }

    const handleNextLessonClick = () => {
      onLessonNavigate?.(nextLesson.section, nextLesson.topic, nextLesson.subtopic);
    };

    return (
      <button
        type="button"
        className="lesson-card-intro lesson-card-next-up"
        aria-label={`Go to next lesson: ${nextLesson.subtopic}`}
        onClick={handleNextLessonClick}
      >
        <h1 className="lesson-card-intro-title">
          <span className="lesson-card-intro-kicker">Next Up</span>
          <span className="lesson-card-intro-main">{nextLesson.subtopic}</span>
        </h1>
        <p className="lesson-card-intro-subtitle">
          {nextLesson.section} / {nextLesson.topic}
        </p>
      </button>
    );
  }

  if (entry.kind === "document") {
    return (
      <article className="lesson-card-document">
        <h1 className="lesson-card-document-title">{entry.title ?? lesson.subtopic}</h1>
        {entry.body ? <p className="lesson-card-document-body">{entry.body}</p> : null}
      </article>
    );
  }

  if (entry.kind === "problem-set" && entry.sections) {
    return <ProblemSet key={entry.id} entry={entry} onProgress={(value) => onEntryProgress?.(entry.id, value)} />;
  }

  if (entry.kind === "problem-set" || entry.kind === "lab-problem") {
    return <div className="lesson-card-empty-content" aria-hidden="true" />;
  }

  if (entry.kind === "sandbox") {
    const Sandbox = SANDBOXES[entry.sandbox];
    return Sandbox ? <Sandbox onTaskState={onTaskState} /> : null;
  }

  if (entry.kind === "reading") {
    return <LessonReading entry={entry} onProgress={(value) => onEntryProgress?.(entry.id, value)} />;
  }

  const selectedVideoTitle = getVideoDisplayTitle(entry, metadataByWatchUrl, lesson);
  const playerShellClassName = [
    "lesson-card-player-shell",
    isLectureVideoLoaded ? "is-video-loaded" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const handleLectureVideoLoad = () => {
    window.clearTimeout(videoLoadFallbackRef.current);
    window.cancelAnimationFrame(videoLoadFrameRef.current);
    videoLoadFrameRef.current = window.requestAnimationFrame(() => {
      setIsLectureVideoLoaded(true);
    });
  };

  // The video spans the card on a black screen, letterboxed top and bottom,
  // with the lecture's plan label in the bottom bar.
  return (
    <div className="lesson-card-video-screen">
      <div className={playerShellClassName}>
        <YouTubePoster videoId={getYouTubeId(entry.embedSrc ?? PLACEHOLDER_VIDEO_BASE_SRC)} />
        <iframe
          key={`${entry.id}-${entry.embedSrc ?? PLACEHOLDER_VIDEO_BASE_SRC}`}
          ref={lectureFrameRef}
          className="lesson-card-player"
          src={withYouTubeJsApi(withStartAt(entry.embedSrc ?? PLACEHOLDER_VIDEO_BASE_SRC, resumeAtRef.current))}
          title={`${selectedVideoTitle} lesson video`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={handleLectureVideoLoad}
        />
      </div>

      <p className="lesson-card-video-label">{getLessonPlanEntryLabel(entry)}</p>
    </div>
  );
}

// A reading is the page itself, filling the card right out to its edges,
// opened at the part to read (the page's own script does that, with room
// above it). It fades in once it has loaded. The page runs
// sandboxed (it can't steer the lesson away or act as this site), and tells
// the card how far through the part to read it's been scrolled. A bar along
// the card's bottom edge shows the furthest it has got, remembered in this
// browser, and fills once the part has been read.
const READING_LOAD_FALLBACK_MS = 2500;

function readReadingProgress(storageKey) {
  try {
    return readingShare(Number(window.localStorage.getItem(storageKey)));
  } catch {
    return 0;
  }
}

function LessonReading({ entry, onProgress }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const frameRef = useRef(null);
  const readingRef = useRef(null);
  const articleRef = useRef(null);
  // A reading written for the site is shown as its own page, right here.
  const Article = entry.article ? ARTICLES[entry.article] : null;
  const storageKey = readingStorageKey(entry);
  const [progress, setProgress] = useState(() => readReadingProgress(storageKey));
  // Where the reading was left, put back when it opens again. The site's own
  // scroll here; another site's page is told where to go once it has loaded
  // (read now, before the page's first reports of where it is overwrite it).
  useRememberedScroll(articleRef, entry);
  const savedScrollRef = useRef(null);
  if (savedScrollRef.current === null) savedScrollRef.current = Article ? 0 : loadScroll(entry);
  const frameScrollSaver = useMemo(() => createScrollSaver(entry), [entry]);
  useEffect(() => {
    window.addEventListener("pagehide", frameScrollSaver.flush);
    return () => {
      window.removeEventListener("pagehide", frameScrollSaver.flush);
      frameScrollSaver.flush();
    };
  }, [frameScrollSaver]);
  const handleFrameLoad = () => {
    setIsLoaded(true);
    if (savedScrollRef.current > 0) {
      frameRef.current?.contentWindow?.postMessage(
        { type: "gradient:reading-restore", scrollY: savedScrollRef.current },
        "*"
      );
    }
  };
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  useEffect(() => onProgressRef.current?.(progress), [progress]);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoaded(true), READING_LOAD_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // The furthest it has been read, 0 to 1, kept.
  const recordProgress = useCallback(
    (reported) => {
      if (!Number.isFinite(reported)) return;
      setProgress((current) => {
        const next = Math.max(current, readingShare(reported));
        if (next !== current) {
          try {
            window.localStorage.setItem(storageKey, String(next));
          } catch {
            // Remembering is a nicety; without storage the bar starts over.
          }
        }
        return next;
      });
    },
    [storageKey],
  );

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      // A double-click in the page toggles fullscreen, as anywhere else on
      // the card.
      if (event.data?.type === "gradient:reading-dblclick") {
        readingRef.current?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
        return;
      }
      if (event.data?.type === "gradient:reading-scroll") {
        const scrollY = Number(event.data.scrollY);
        if (Number.isFinite(scrollY)) frameScrollSaver.save(scrollY);
        return;
      }
      if (event.data?.type !== "gradient:reading-progress") return;
      recordProgress(Number(event.data.progress));
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [recordProgress, frameScrollSaver]);

  // A reading of the site's own is read as far as the bottom of the pane has
  // come through it, like a page from another site read from top to end.
  useEffect(() => {
    const scroller = articleRef.current;
    if (!scroller) return undefined;
    let frameId = 0;
    const report = () => {
      frameId = 0;
      const { scrollTop, clientHeight, scrollHeight } = scroller;
      recordProgress(scrollHeight > 0 ? (scrollTop + clientHeight) / scrollHeight : 1);
    };
    const queue = () => {
      if (!frameId) frameId = requestAnimationFrame(report);
    };
    scroller.addEventListener("scroll", queue, { passive: true });
    const observer = new ResizeObserver(queue);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    queue();
    return () => {
      cancelAnimationFrame(frameId);
      scroller.removeEventListener("scroll", queue);
      observer.disconnect();
    };
  }, [recordProgress]);

  return (
    <div ref={readingRef} className={`lesson-card-reading${Article ? " is-article" : ""}`}>
      {Article ? (
        <div ref={articleRef} className="lesson-card-article">
          <Article />
        </div>
      ) : (
        <iframe
          ref={frameRef}
          className={`lesson-card-reading-frame${isLoaded ? " is-loaded" : ""}`}
          src={`/api/reading?id=${encodeURIComponent(entry.id)}`}
          title={entry.title}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={handleFrameLoad}
        />
      )}
      <div
        className={`lesson-card-reading-progress${progress >= 1 ? " is-done" : ""}`}
        role="progressbar"
        aria-label="How much of the reading you've read"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <span className="lesson-card-reading-progress-fill" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}

// Whether a scroller has been scrolled down from its top, so its top edge
// can fade where items slide under what's above them. (At the bottom the
// items simply run on into the card's edge.)
function useIsScrolled(scrollerRef, deps) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const scroller = scrollerRef.current;

    if (!scroller) {
      return undefined;
    }

    let frameId = 0;

    const sync = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        setIsScrolled(scroller.scrollTop > SCROLL_FADE_EDGE_TOLERANCE_PX);
      });
    };

    sync();
    scroller.addEventListener("scroll", sync, { passive: true });

    return () => {
      cancelAnimationFrame(frameId);
      scroller.removeEventListener("scroll", sync);
    };
  }, deps);

  return isScrolled;
}

// The checklist of things to try in a sandbox, on the card's right. The
// learner doesn't tick anything: each task ticks itself once the sandbox has
// shown it done for a few seconds (see src/engine/lessonTasks.js), and done
// tasks are remembered in this browser.
const CHECKLIST_FLASH_MS = 1600;

const LessonChecklist = React.forwardRef(function LessonChecklist(
  { tasks, reporter, storageKey, isOpen, onTaskDone, focus },
  ref
) {
  const done = useTaskProgress(tasks, reporter, storageKey, onTaskDone);
  const listRef = useRef(null);
  const isScrolled = useIsScrolled(listRef, [tasks]);

  // Asked to show a task (from its note): scroll it to the middle of the
  // list's open space, smoothly, and flash it.
  const [flashedId, setFlashedId] = useState(null);
  useEffect(() => {
    const list = listRef.current;
    if (!focus || !list) return undefined;
    const item = list.querySelector(`[data-task-id="${focus.taskId}"]`);
    if (!item) return undefined;
    const top = parseFloat(getComputedStyle(list).paddingTop) || 0;
    const room = list.clientHeight - top;
    const itemTop = item.offsetTop - list.offsetTop - top;
    list.scrollTo({ top: Math.max(0, itemTop - (room - item.offsetHeight) / 2), behavior: "smooth" });
    setFlashedId(focus.taskId);
    const timer = window.setTimeout(() => setFlashedId(null), CHECKLIST_FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [focus]);
  const doneCount = tasks.filter((task) => done.has(task.id)).length;
  return (
    <aside
      ref={ref}
      className="lesson-card-checklist-pane"
      aria-label="Checklist"
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <div className="lesson-card-checklist-inner">
      <div className={`lesson-card-checklist-header${isScrolled ? " is-over-list" : ""}`}>
        <p className="lesson-card-pane-label">Checklist</p>
        <p className="lesson-card-pane-label lesson-card-checklist-progress">
          {doneCount} of {tasks.length}
        </p>
      </div>
      <ul ref={listRef} className="lesson-card-checklist">
        {tasks.map((task) => {
          const isDone = done.has(task.id);
          return (
            <li
              key={task.id}
              data-task-id={task.id}
              className={`lesson-card-checklist-item${isDone ? " is-done" : ""}${
                flashedId === task.id ? " is-flashed" : ""
              }`}
            >
              <span className="lesson-card-checklist-box" aria-hidden="true">
                <svg viewBox="0 0 12 12">
                  <path d="M2.5 6.4 L5 8.8 L9.6 3.4" />
                </svg>
              </span>
              <span className="lesson-card-checklist-text">{task.text}</span>
            </li>
          );
        })}
      </ul>
      </div>
    </aside>
  );
});

// A task just got done: a small note slides in from the card's right edge,
// near the top-right corner where the checklist lives, stays a moment, and
// slides back out. Clicking it opens the checklist at that task, and it
// slides away.
//
// It's only up for a moment, so it's drawn over everything, the projector
// rope included (which the card itself sits under). The note in the card is
// an unseen stand-in that does the sliding; the one that's seen is drawn over
// the page and copies the stand-in's place every frame, with the card's tilt
// and scale, and is cut off where the card's edge would cut it.
const TASK_TOAST_SLIDE_MS = 460;
const TASK_TOAST_HOLD_MS = 2600;
// Room left around the note where no card edge is near, for its shadow.
const TASK_TOAST_SHADOW_ROOM = 8;

// How an element is turned and scaled on screen, by its own transforms and
// all of its ancestors'.
function screenTurnAndScale(element) {
  let matrix = new DOMMatrix();
  for (let node = element; node instanceof Element; node = node.parentElement) {
    const transform = getComputedStyle(node).transform;
    if (transform && transform !== "none") matrix = new DOMMatrix(transform).multiply(matrix);
  }
  return { angle: Math.atan2(matrix.b, matrix.a), scale: Math.hypot(matrix.a, matrix.b) };
}

// Puts the seen note where its stand-in is, cut off at the card's edge.
function placeTaskToast(standIn, note) {
  const { angle, scale } = screenTurnAndScale(standIn);
  const box = standIn.getBoundingClientRect();
  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;
  note.style.transform = `translate(${centerX}px, ${centerY}px) translate(-50%, -50%) rotate(${angle}rad) scale(${scale})`;

  const card = standIn.closest(".info-card-shell");
  if (!card || !scale) return;
  // The card's inside edges, in the note's own pixels from its top left (the
  // two are turned alike, so the card's edges are straight in the note's).
  const cardBox = card.getBoundingClientRect();
  const dx = cardBox.left + cardBox.width / 2 - centerX;
  const dy = cardBox.top + cardBox.height / 2 - centerY;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const ratio = screenTurnAndScale(card).scale / scale;
  const left = (dx * cos + dy * sin) / scale + (card.clientLeft - card.offsetWidth / 2) * ratio + standIn.offsetWidth / 2;
  const top = (-dx * sin + dy * cos) / scale + (card.clientTop - card.offsetHeight / 2) * ratio + standIn.offsetHeight / 2;
  const right = standIn.offsetWidth - (left + card.clientWidth * ratio);
  const bottom = standIn.offsetHeight - (top + card.clientHeight * ratio);
  const inset = (value) => `${Math.max(value, -TASK_TOAST_SHADOW_ROOM)}px`;
  note.style.clipPath = `inset(${inset(top)} ${inset(right)} ${inset(bottom)} ${inset(left)})`;
}

function TaskToast({ title, text, onOpen, onFinish }) {
  const [isShown, setIsShown] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const hideTimerRef = useRef(0);
  const finishTimerRef = useRef(0);
  const standInRef = useRef(null);
  const noteRef = useRef(null);

  useLayoutEffect(() => {
    let frameId = 0;
    const follow = () => {
      if (standInRef.current && noteRef.current) placeTaskToast(standInRef.current, noteRef.current);
      frameId = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frameId);
  }, []);

  // It's gone once it has slid all the way out (or a moment later in any
  // case, should the slide not run, as in a hidden tab).
  const hasFinishedRef = useRef(false);
  const finish = () => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;
    onFinishRef.current();
  };

  const slideOut = (after) => {
    window.clearTimeout(hideTimerRef.current);
    window.clearTimeout(finishTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setIsShown(false), after);
    finishTimerRef.current = window.setTimeout(finish, after + TASK_TOAST_SLIDE_MS + 300);
  };

  useEffect(() => {
    // Two frames, so it's laid out off the edge before it slides in.
    let frameId = requestAnimationFrame(() => {
      frameId = requestAnimationFrame(() => setIsShown(true));
    });
    slideOut(TASK_TOAST_SLIDE_MS + TASK_TOAST_HOLD_MS);
    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(hideTimerRef.current);
      window.clearTimeout(finishTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const content = (
    <>
      <span className="lesson-card-toast-label">{title}</span>
      <span className="lesson-card-toast-text">{text}</span>
    </>
  );
  return (
    <>
      <button
        ref={standInRef}
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className={`lesson-card-note lesson-card-toast${isShown ? " is-shown" : ""}`}
        onTransitionEnd={(event) => {
          if (!isShown && event.propertyName === "translate" && event.target === event.currentTarget) finish();
        }}
      >
        {content}
      </button>
      {createPortal(
        <button
          ref={noteRef}
          type="button"
          className={`lesson-card-note lesson-card-toast-seen${isShown ? " is-shown" : ""}`}
          aria-label={`${title} ${text}. Show it in the checklist`}
          onClick={() => {
            slideOut(0);
            onOpen();
          }}
        >
          {content}
        </button>,
        document.body,
      )}
    </>
  );
}

// The entry each lesson was left on, remembered in this browser, so the card
// opens on it again after leaving the lesson or reloading.
const lastEntryStorageKey = (lesson) => `gradient.entry.${lesson.section}.${lesson.topic}.${lesson.subtopic}`;

function loadLastEntryId(lesson) {
  try {
    return window.localStorage.getItem(lastEntryStorageKey(lesson));
  } catch {
    return null;
  }
}

function saveLastEntryId(lesson, entryId) {
  try {
    window.localStorage.setItem(lastEntryStorageKey(lesson), entryId);
  } catch {
    // Remembering is a nicety; without storage the card opens on its intro.
  }
}

function LessonCard({ lesson, dealIndex = null, onLessonNavigate = null }) {
  if (!lesson) {
    return null;
  }

  const playlist = useMemo(() => {
    const nextLesson = findNextLesson(lesson);
    const entries = getLessonEntries(lesson);
    if (!entries) {
      return buildPlaceholderPlaylist(lesson, nextLesson);
    }
    return nextLesson
      ? [...entries, { id: "next-up", kind: "next-up", label: "Next Up", nextLesson }]
      : entries;
  }, [lesson.section, lesson.topic, lesson.subtopic]);
  const [selectedVideoId, setSelectedVideoId] = useState(playlist[0]?.id ?? null);
  const [metadataByWatchUrl, setMetadataByWatchUrl] = useState({});
  const [isPlanCollapsed, setIsPlanCollapsed] = useState(false);
  // The checklist on the right (sandbox entries only), opened from the card's
  // right edge the way the plan opens from the left.
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const planCollapseTimerRef = useRef(0);
  const planToggleRef = useRef(null);
  const [isPlanToggleNear, setIsPlanToggleNear] = useState(false);
  const checklistToggleRef = useRef(null);
  const [isChecklistToggleNear, setIsChecklistToggleNear] = useState(false);

  // The corner toggles (the plan's, and the checklist's on entries that have
  // one) stay hidden until the mouse comes close to them.
  useEffect(() => {
    let frameId = 0;
    let pointer = null;

    const isNear = (toggle) => {
      if (!toggle || !pointer) return false;
      const rect = toggle.getBoundingClientRect();
      const distance = Math.hypot(
        pointer.x - (rect.left + rect.width / 2),
        pointer.y - (rect.top + rect.height / 2)
      );
      return distance <= PLAN_TOGGLE_REVEAL_RADIUS_PX;
    };

    const update = () => {
      frameId = 0;
      if (!pointer) return;
      setIsPlanToggleNear(isNear(planToggleRef.current));
      setIsChecklistToggleNear(isNear(checklistToggleRef.current));
    };

    const handlePointerMove = (event) => {
      if (event.pointerType === "touch") return;
      pointer = { x: event.clientX, y: event.clientY };
      if (!frameId) frameId = window.requestAnimationFrame(update);
    };

    const handlePointerExit = () => {
      pointer = null;
      setIsPlanToggleNear(false);
      setIsChecklistToggleNear(false);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", handlePointerExit);
    window.addEventListener("blur", handlePointerExit);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", handlePointerMove);
      document.documentElement.removeEventListener("mouseleave", handlePointerExit);
      window.removeEventListener("blur", handlePointerExit);
    };
  }, []);
  const planScrollerRef = useRef(null);
  const planRegionId = useId();

  // Opens on the entry this lesson was left on, or its first. Like picking
  // it from the plan, the plan then folds away once the pointer reaches the
  // main area. The page arrives from the server on the first entry, before
  // the browser knows where the lesson was left, so the card's contents stay
  // hidden until the right entry is in place and then fade in (on a card
  // dealt later, that's all before its first paint).
  const hasRestoredEntryRef = useRef(false);
  const [isRestored, setIsRestored] = useState(false);
  useLayoutEffect(() => {
    const lastId = loadLastEntryId(lesson);
    const last = playlist.find((entry) => entry.id === lastId && entry.kind !== "next-up");
    const entry = last ?? playlist[0] ?? null;
    setSelectedVideoId(entry?.id ?? null);
    setIsChecklistOpen(false);
    if (entry && entry.kind !== "intro") collapseOnMainRef.current = true;
    hasRestoredEntryRef.current = true;
    setIsRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlist]);

  useEffect(() => {
    let isCancelled = false;

    const uniqueWatchUrls = [...new Set(playlist.map((video) => video.watchUrl).filter(Boolean))];
    const missingWatchUrls = uniqueWatchUrls.filter(
      (watchUrl) => !Object.prototype.hasOwnProperty.call(metadataByWatchUrl, watchUrl)
    );

    if (missingWatchUrls.length === 0) {
      return undefined;
    }

    async function loadMetadata() {
      const entries = await Promise.all(
        missingWatchUrls.map(async (watchUrl) => {
          try {
            const response = await fetch(
              `/api/youtube/oembed?url=${encodeURIComponent(watchUrl)}`
            );

            if (!response.ok) {
              return [watchUrl, null];
            }

            return [watchUrl, await response.json()];
          } catch {
            return [watchUrl, null];
          }
        })
      );

      if (isCancelled) {
        return;
      }

      setMetadataByWatchUrl((currentMetadata) => {
        const nextMetadata = { ...currentMetadata };

        entries.forEach(([watchUrl, metadata]) => {
          nextMetadata[watchUrl] = metadata;
        });

        return nextMetadata;
      });
    }

    loadMetadata();

    return () => {
      isCancelled = true;
    };
  }, [playlist, metadataByWatchUrl]);


  const selectedEntry =
    playlist.find((video) => video.id === selectedVideoId) ?? playlist[0] ?? null;
  // Open only on an entry that has a checklist, so switching entries any way
  // at all (not just through the plan) never leaves the content making room
  // for a checklist that isn't there.
  const hasChecklist = Boolean(selectedEntry?.checklist?.length);
  // Carries the sandbox's state to its checklist, fresh for each entry.
  const taskReporter = useMemo(() => createTaskReporter(), [selectedEntry?.id]);
  // Notes in the corner, each shown in turn: a done task ("Item
  // completed!"), and a finished entry ("Module complete!"), plus the task a
  // clicked note asked the checklist to show.
  const [taskToasts, setTaskToasts] = useState([]);
  const [checklistFocus, setChecklistFocus] = useState(null);
  const toastCountRef = useRef(0);
  const addNotes = useCallback((notes) => {
    setTaskToasts((current) => [
      ...current,
      ...notes.map((note) => {
        toastCountRef.current += 1;
        return { ...note, key: toastCountRef.current };
      }),
    ]);
  }, []);
  const playlistRef = useRef(playlist);
  playlistRef.current = playlist;
  const selectedEntryIdRef = useRef(selectedEntry?.id);
  selectedEntryIdRef.current = selectedEntry?.id;
  useEffect(() => {
    if (hasRestoredEntryRef.current && selectedEntry && selectedEntry.kind !== "next-up") {
      saveLastEntryId(lesson, selectedEntry.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEntry?.id]);

  // "Module complete!" points to the next entry (or, after the last, the
  // next lesson), and clicking it goes there.
  const moduleNote = useCallback((entryId) => {
    const entries = playlistRef.current;
    const next = entries[entries.findIndex((entry) => entry.id === entryId) + 1];
    const nextName =
      next?.kind === "next-up" && next.nextLesson ? next.nextLesson.subtopic : next ? getLessonPlanEntryLabel(next) : null;
    return {
      title: "Module complete!",
      text: nextName ? `Move on to ${nextName}` : "You've finished this lesson",
      entryId,
      nextEntryId: next?.id ?? null,
    };
  }, []);

  // How far through each entry the learner is (0 to 1), for the plan: read
  // from what each entry remembers once the card is up, then kept up to date
  // as they go. It only ever grows. An entry reaching the end shows "Module
  // complete!" (but not one that was already done when the card opened:
  // reports from before the remembered values are read are just recorded).
  const [entryProgress, setEntryProgress] = useState({});
  const entryProgressRef = useRef({});
  const hasLoadedProgressRef = useRef(false);
  useEffect(() => {
    const loaded = Object.fromEntries(
      playlist.filter(isTrackedEntry).map((entry) => [entry.id, loadEntryProgress(lesson, entry)])
    );
    Object.entries(entryProgressRef.current).forEach(([id, value]) => {
      loaded[id] = Math.max(loaded[id] ?? 0, value);
    });
    entryProgressRef.current = loaded;
    hasLoadedProgressRef.current = true;
    setEntryProgress(loaded);
  }, [playlist, lesson]);
  const handleEntryProgress = useCallback(
    (entryId, value) => {
      const before = entryProgressRef.current[entryId] ?? 0;
      if (value <= before) return;
      entryProgressRef.current = { ...entryProgressRef.current, [entryId]: value };
      setEntryProgress(entryProgressRef.current);
      if (hasLoadedProgressRef.current && before < 1 && value >= 1) addNotes([moduleNote(entryId)]);
    },
    [addNotes, moduleNote]
  );

  // A done task gets its note, then counts toward its entry (which may finish
  // it, and add "Module complete!" right after).
  const handleTaskDone = useCallback(
    (task) => {
      const entryId = selectedEntryIdRef.current;
      addNotes([{ title: "Item completed!", text: task.text, taskId: task.id, entryId }]);
      const entry = playlistRef.current.find((candidate) => candidate.id === entryId);
      if (entry) handleEntryProgress(entry.id, loadEntryProgress(lesson, entry));
    },
    [addNotes, handleEntryProgress, lesson]
  );
  const handleToastFinish = useCallback(() => setTaskToasts((current) => current.slice(1)), []);
  const isChecklistShown = isChecklistOpen && hasChecklist;

  const toggleClassName = [
    "lesson-card-plan-toggle",
    isPlanCollapsed ? "is-collapsed" : "",
    isPlanToggleNear ? "is-revealed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  // ── How the plan opens and closes on its own ──
  // * Picking any entry but the intro marks the plan to collapse, and it does
  //   so only once the pointer reaches the main area; while the pointer stays
  //   in the plan, the plan stays open. (Touch has no pointer to follow, so
  //   there it collapses a beat after the tap.)
  // * With the plan collapsed, resting the pointer at the card's left edge
  //   opens it, and it collapses again once the pointer is back in the main
  //   area. That never happens while a button is held, right after a press or
  //   release, or when the pointer only sweeps across the edge.
  // * After a lecture video ends the plan opens and stays open.
  const collapseOnMainRef = useRef(false);
  const planPaneRef = useRef(null);
  const lastPressRef = useRef(-Infinity);
  const lastPointerTypeRef = useRef("mouse");
  const edgeTimerRef = useRef(0);

  const cancelEdgeOpen = () => {
    window.clearTimeout(edgeTimerRef.current);
    edgeTimerRef.current = 0;
  };

  useEffect(() => {
    const markPress = (event) => {
      lastPressRef.current = performance.now();
      lastPointerTypeRef.current = event.pointerType || "mouse";
    };
    window.addEventListener("pointerdown", markPress, true);
    window.addEventListener("pointerup", markPress, true);
    return () => {
      window.removeEventListener("pointerdown", markPress, true);
      window.removeEventListener("pointerup", markPress, true);
      window.clearTimeout(planCollapseTimerRef.current);
      window.clearTimeout(edgeTimerRef.current);
      window.clearTimeout(rightEdgeTimerRef.current);
    };
  }, []);

  const handlePlanToggle = () => {
    window.clearTimeout(planCollapseTimerRef.current);
    cancelEdgeOpen();
    collapseOnMainRef.current = false;
    setIsPlanCollapsed((currentIsPlanCollapsed) => !currentIsPlanCollapsed);
  };

  // A clicked note opens the checklist (on the note's entry, if another one
  // is showing now) at its task, and it stays open until it's closed.
  const handleToastOpen = (toast) => {
    // "Module complete!" goes on to the next entry.
    if (toast.nextEntryId) {
      const next = playlist.find((entry) => entry.id === toast.nextEntryId);
      if (next) handlePlanSelect(next);
      return;
    }
    if (toast.entryId !== selectedEntry?.id) setSelectedVideoId(toast.entryId);
    closeChecklistOnMainRef.current = false;
    setIsChecklistOpen(true);
    setChecklistFocus(toast.taskId ? { entryId: toast.entryId, taskId: toast.taskId, key: toast.key } : null);
  };

  const handlePlanSelect = (entry) => {
    window.clearTimeout(planCollapseTimerRef.current);
    closeChecklistOnMainRef.current = false;
    setIsChecklistOpen(false);
    setChecklistFocus(null);
    setSelectedVideoId(entry.id);
    if (entry.kind === "intro") {
      collapseOnMainRef.current = false;
      return;
    }
    if (lastPointerTypeRef.current === "touch") {
      planCollapseTimerRef.current = window.setTimeout(() => {
        setIsPlanCollapsed(true);
      }, PLAN_COLLAPSE_DELAY_MS);
      return;
    }
    collapseOnMainRef.current = true;
  };

  const handleMainPointer = (event) => {
    if (event.pointerType === "touch") return;
    // Only a real move counts. Browsers also send pointer events with no
    // movement when what's under a resting pointer changes (like new lesson
    // content appearing), and those must not collapse the plan.
    if (event.type !== "pointermove" || (event.movementX === 0 && event.movementY === 0)) return;
    // The checklist closes once the pointer is back in the main area, clear of
    // it (its toggle belongs to it).
    const isOnChecklistToggle =
      event.target instanceof Element && event.target.closest(".lesson-card-checklist-toggle");
    if (closeChecklistOnMainRef.current && !isOnChecklistToggle) {
      const checklistRect = checklistPaneRef.current?.getBoundingClientRect();
      if (!checklistRect || event.clientX < checklistRect.left) {
        closeChecklistOnMainRef.current = false;
        setIsChecklistOpen(false);
      }
    }
    if (!collapseOnMainRef.current) return;
    // The plan toggle sits in the main area but belongs to the plan.
    if (event.target instanceof Element && event.target.closest(".lesson-card-plan-toggle")) return;
    // Content can reach past its pane; the pointer has to be clear of the plan.
    const planRect = planPaneRef.current?.getBoundingClientRect();
    if (planRect && event.clientX <= planRect.right) return;
    collapseOnMainRef.current = false;
    setIsPlanCollapsed(true);
  };

  // ── The checklist on the right mirrors the plan ──
  // Resting the pointer at the card's right edge opens it (same rules as the
  // left edge), and it closes once the pointer is back in the main area. Its
  // toggle in the top-right corner opens and closes it too, and what the
  // toggle opens stays open until it's closed again.
  const closeChecklistOnMainRef = useRef(false);
  const handleChecklistToggle = () => {
    closeChecklistOnMainRef.current = false;
    setIsChecklistOpen((current) => !current);
  };
  const checklistPaneRef = useRef(null);

  // The checklist's header sits level with the checklist's toggle. The
  // toggle's size follows the content area's width, which the checklist
  // can't see from CSS, so its size is copied over.
  useEffect(() => {
    const toggle = checklistToggleRef.current;
    const pane = checklistPaneRef.current;
    if (!toggle || !pane || typeof ResizeObserver === "undefined") return undefined;
    const sync = () => pane.style.setProperty("--checklist-toggle-size", getComputedStyle(toggle).height);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(toggle);
    return () => observer.disconnect();
  }, [hasChecklist, selectedEntry?.id]);
  const rightEdgeTimerRef = useRef(0);
  const cancelRightEdgeOpen = () => {
    window.clearTimeout(rightEdgeTimerRef.current);
    rightEdgeTimerRef.current = 0;
  };
  const handleRightEdgePointer = (event) => {
    if (event.pointerType === "touch") return;
    if (event.buttons !== 0) {
      cancelRightEdgeOpen();
      return;
    }
    if (rightEdgeTimerRef.current) return;
    if (performance.now() - lastPressRef.current < EDGE_OPEN_QUIET_AFTER_PRESS_MS) return;
    rightEdgeTimerRef.current = window.setTimeout(() => {
      rightEdgeTimerRef.current = 0;
      closeChecklistOnMainRef.current = true;
      setIsChecklistOpen(true);
    }, EDGE_OPEN_DWELL_MS);
  };

  const handleEdgePointer = (event) => {
    if (event.pointerType === "touch") return;
    if (event.buttons !== 0) {
      cancelEdgeOpen();
      return;
    }
    if (edgeTimerRef.current) return;
    if (performance.now() - lastPressRef.current < EDGE_OPEN_QUIET_AFTER_PRESS_MS) return;
    edgeTimerRef.current = window.setTimeout(() => {
      edgeTimerRef.current = 0;
      collapseOnMainRef.current = true;
      setIsPlanCollapsed(false);
    }, EDGE_OPEN_DWELL_MS);
  };

  const handleVideoEnded = () => {
    window.clearTimeout(planCollapseTimerRef.current);
    cancelEdgeOpen();
    collapseOnMainRef.current = false;
    setIsPlanCollapsed(false);
  };

  return (
    <InfoCard
      screenClassName="lesson-card-screen"
      cardClassName="lesson-card"
      ariaLabel={`${lesson.subtopic} lesson card`}
      dealIndex={dealIndex}
    >
      <div
        className={`lesson-card-split${isPlanCollapsed ? " is-plan-collapsed" : ""}${
          isChecklistShown ? " is-checklist-open" : ""
        }${isRestored ? "" : " is-restoring"}`}
      >
        <aside
          ref={planPaneRef}
          className="lesson-card-plan-pane"
          id={planRegionId}
          aria-label="Lesson plan"
        >
          <div
            className="lesson-card-plan-scroll-shell"
          >
            <div className="lesson-card-plan-scroller" ref={planScrollerRef}>
              {playlist.map((video, index) => {
                const isActive = video.id === selectedEntry?.id;
                const isTracked = isTrackedEntry(video);
                const progress = entryProgress[video.id] ?? 0;
                const progressLabel = isTracked
                  ? progress >= 1
                    ? ", done"
                    : `, ${Math.floor(progress * 100)}% done`
                  : "";

                return (
                  <button
                    key={video.id}
                    type="button"
                    className={`lesson-card-plan-item${isActive ? " is-active" : ""}`}
                    aria-pressed={isActive}
                    aria-label={`${index}. ${getLessonPlanEntryLabel(video)}${progressLabel}`}
                    onClick={() => handlePlanSelect(video)}
                  >
                    <span className="lesson-card-plan-index" aria-hidden="true">
                      {index}
                    </span>
                    <span className="lesson-card-plan-title" title={getLessonPlanEntryLabel(video)}>
                      {getLessonPlanEntryLabel(video)}
                    </span>
                    {isTracked ? (
                      <>
                        <span
                          className="lesson-card-plan-progress"
                          style={{ width: `${progress * 100}%` }}
                          aria-hidden="true"
                        />
                        <svg
                          className={`lesson-card-plan-check${progress >= 1 ? " is-done" : ""}`}
                          viewBox="0 0 12 12"
                          aria-hidden="true"
                        >
                          <path d="M2.5 6.4 L5 8.8 L9.6 3.4" />
                        </svg>
                      </>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <div className="lesson-card-divider" aria-hidden="true" />

        {isPlanCollapsed ? (
          <div
            className="lesson-card-edge-zone"
            aria-hidden="true"
            onPointerEnter={handleEdgePointer}
            onPointerMove={handleEdgePointer}
            onPointerDown={cancelEdgeOpen}
            onPointerLeave={cancelEdgeOpen}
          />
        ) : null}

        <section
          className="lesson-card-content-pane"
          onPointerEnter={handleMainPointer}
          onPointerMove={handleMainPointer}
        >
          <button
            ref={planToggleRef}
            type="button"
            className={toggleClassName}
            aria-controls={planRegionId}
            aria-expanded={!isPlanCollapsed}
            aria-label={isPlanCollapsed ? "Show lesson plan" : "Hide lesson plan"}
            onClick={handlePlanToggle}
          >
            <span className="lesson-card-plan-toggle-icon" aria-hidden="true">
              <MdChevronLeft focusable="false" />
            </span>
          </button>
          {hasChecklist ? (
            <button
              ref={checklistToggleRef}
              type="button"
              className={[
                "lesson-card-plan-toggle",
                "lesson-card-checklist-toggle",
                isChecklistShown ? "" : "is-collapsed",
                isChecklistToggleNear ? "is-revealed" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-expanded={isChecklistShown}
              aria-label={isChecklistShown ? "Hide checklist" : "Show checklist"}
              onClick={handleChecklistToggle}
            >
              <span className="lesson-card-plan-toggle-icon" aria-hidden="true">
                <MdChevronLeft focusable="false" />
              </span>
            </button>
          ) : null}

          <LessonContent
            key={selectedEntry?.id}
            entry={selectedEntry}
            metadataByWatchUrl={metadataByWatchUrl}
            lesson={lesson}
            onLessonNavigate={onLessonNavigate}
            onVideoEnded={handleVideoEnded}
            onTaskState={taskReporter.report}
            onEntryProgress={handleEntryProgress}
          />
        </section>

        {hasChecklist ? (
          <>
            {!isChecklistShown ? (
              <div
                className="lesson-card-edge-zone is-right"
                aria-hidden="true"
                onPointerEnter={handleRightEdgePointer}
                onPointerMove={handleRightEdgePointer}
                onPointerDown={cancelRightEdgeOpen}
                onPointerLeave={cancelRightEdgeOpen}
              />
            ) : null}
            <LessonChecklist
              key={selectedEntry.id}
              ref={checklistPaneRef}
              tasks={selectedEntry.checklist}
              reporter={taskReporter}
              storageKey={checklistStorageKey(lesson, selectedEntry)}
              isOpen={isChecklistShown}
              onTaskDone={handleTaskDone}
              focus={checklistFocus?.entryId === selectedEntry.id ? checklistFocus : null}
            />
          </>
        ) : null}
        {taskToasts[0] ? (
          <TaskToast
            key={taskToasts[0].key}
            title={taskToasts[0].title}
            text={taskToasts[0].text}
            onFinish={handleToastFinish}
            onOpen={() => handleToastOpen(taskToasts[0])}
          />
        ) : null}
      </div>
    </InfoCard>
  );
}

export default LessonCard;
