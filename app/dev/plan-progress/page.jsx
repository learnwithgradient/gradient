"use client";

// Dev page for choosing how the lesson plan shows progress through each
// entry. Every option is drawn on the real plan items (LessonCard's own
// classes) inside a replica of the card's left side, and all three share one
// set of progress values: drag the sliders, press Play to watch a learner
// move through the lesson, and click an item to make it the selected (dark)
// one. Entry 0 (Intro) and Next Up have no progress to show.

import React, { useEffect, useRef, useState } from "react";
import "../../../src/views/LessonCard.css";

const ENTRIES = [
  { id: "intro", label: "Intro", tracked: false },
  { id: "lecture-1", label: "Lecture 1", tracked: true },
  { id: "reading-1", label: "Reading 1", tracked: true },
  { id: "reading-2", label: "Reading 2", tracked: true },
  { id: "lecture-2", label: "Lecture 2", tracked: true },
  { id: "hands-on-1", label: "Hands-On 1", tracked: true },
  { id: "hands-on-2", label: "Hands-On 2", tracked: true },
  { id: "hands-on-3", label: "Hands-On 3", tracked: true },
  { id: "hands-on-4", label: "Hands-On 4", tracked: true },
  { id: "next-up", label: "Next Up", tracked: false },
];

const START = { "lecture-1": 1, "reading-1": 1, "reading-2": 0.6, "lecture-2": 0.25, "hands-on-1": 0, "hands-on-2": 0, "hands-on-3": 0, "hands-on-4": 0 };

const CHECK_PATH = "M2.5 6.4 L5 8.8 L9.6 3.4";

function Check({ className }) {
  return (
    <svg className={className} viewBox="0 0 12 12" aria-hidden="true">
      <path d={CHECK_PATH} />
    </svg>
  );
}

// A ring that fills clockwise from the top as progress goes from 0 to 1.
function Ring({ progress, size, children, className = "" }) {
  const radius = 9;
  const length = 2 * Math.PI * radius;
  return (
    <span className={`pp-ring ${className}`} style={{ width: size, height: size }}>
      <svg className="pp-ring-svg" viewBox="0 0 22 22" aria-hidden="true">
        <circle className="pp-ring-track" cx="11" cy="11" r={radius} />
        <circle
          className="pp-ring-arc"
          cx="11"
          cy="11"
          r={radius}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - progress)}
        />
      </svg>
      {children}
    </span>
  );
}

// ── The three options ──

// A. A bar along the box's bottom edge; a small check in its top-right
// corner once the bar reaches the end.
function BarItem({ progress, done }) {
  return (
    <>
      <span className="pp-bar" style={{ width: `${progress * 100}%` }} />
      <Check className={`pp-corner-check${done ? " is-on" : ""}`} />
    </>
  );
}

// B. A ring at the box's right end, with a check inside once it's full.
function EndRingItem({ progress, done }) {
  return (
    <Ring progress={progress} size="1.2rem" className={`pp-end-ring${done ? " is-done" : ""}`}>
      <Check className="pp-ring-check" />
    </Ring>
  );
}

const OPTIONS = [
  {
    key: "bar",
    name: "A. Bar along the bottom",
    how: "A thin bar grows along the box's bottom edge. When it reaches the end, a small check draws itself in the top-right corner.",
  },
  {
    key: "end-ring",
    name: "B. Ring at the right end",
    how: "A small ring at the right end of the box fills clockwise. When it closes, a check draws itself inside it.",
  },
  {
    key: "number-ring",
    name: "C. Ring around the number",
    how: "The ring wraps the entry's number. When it closes, the number turns into a check. Hover the box and the check turns back into the number; move away and it turns back into the check.",
  },
];

function PlanReplica({ option, progress, activeId, onSelect }) {
  return (
    <div className="pp-card">
      <div className="pp-plan">
        {ENTRIES.map((entry, index) => {
          const value = entry.tracked ? progress[entry.id] ?? 0 : 0;
          const done = entry.tracked && value >= 1;
          const isActive = entry.id === activeId;
          const showNumberRing = option === "number-ring" && entry.tracked;
          return (
            <button
              key={entry.id}
              type="button"
              className={`lesson-card-plan-item pp-item pp-opt-${option}${isActive ? " is-active" : ""}`}
              aria-pressed={isActive}
              onClick={() => onSelect(entry.id)}
            >
              {showNumberRing ? (
                <Ring progress={value} size="1.75em" className={`pp-number-ring${done ? " is-done" : ""}`}>
                  <span className="pp-number">{index}</span>
                  <Check className="pp-number-check" />
                </Ring>
              ) : (
                <span className="lesson-card-plan-index" aria-hidden="true">
                  {index}
                </span>
              )}
              <span className="lesson-card-plan-title">{entry.label}</span>
              {entry.tracked && option === "bar" ? <BarItem progress={value} done={done} /> : null}
              {entry.tracked && option === "end-ring" ? <EndRingItem progress={value} done={done} /> : null}
            </button>
          );
        })}
      </div>
      <div className="pp-divider" />
    </div>
  );
}

const PLAY_STEP_MS = 1400;

export default function PlanProgressPage() {
  const [progress, setProgress] = useState(START);
  const [activeId, setActiveId] = useState("reading-2");
  const [zoom, setZoom] = useState(1.5);
  const [isPlaying, setIsPlaying] = useState(false);
  const frameRef = useRef(0);

  // Play: a learner works through every tracked entry in turn, each filling
  // over PLAY_STEP_MS, with the entry they're on selected.
  const play = () => {
    cancelAnimationFrame(frameRef.current);
    const tracked = ENTRIES.filter((entry) => entry.tracked);
    setProgress(Object.fromEntries(tracked.map((entry) => [entry.id, 0])));
    setIsPlaying(true);
    const start = performance.now();
    const step = (now) => {
      const elapsed = (now - start) / PLAY_STEP_MS;
      const current = Math.min(tracked.length - 1, Math.floor(elapsed));
      setActiveId(tracked[current].id);
      setProgress(
        Object.fromEntries(tracked.map((entry, k) => [entry.id, Math.max(0, Math.min(1, elapsed - k))]))
      );
      if (elapsed < tracked.length) frameRef.current = requestAnimationFrame(step);
      else setIsPlaying(false);
    };
    frameRef.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const setAll = (value) => {
    cancelAnimationFrame(frameRef.current);
    setIsPlaying(false);
    setProgress(Object.fromEntries(ENTRIES.filter((e) => e.tracked).map((e) => [e.id, value])));
  };

  return (
    <main className="pp-page">
      <style>{CSS}</style>
      <h1 className="pp-title">Plan progress</h1>
      <p className="pp-intro">
        Three ways to show how far you are through each entry, on the real plan items. All three share the same progress:
        drag a slider, press Play to watch a learner work through the lesson, or click an item to select it.
      </p>

      <div className="pp-controls">
        <button type="button" className="pp-button" onClick={play} disabled={isPlaying}>
          {isPlaying ? "Playing…" : "Play"}
        </button>
        <button type="button" className="pp-button" onClick={() => setAll(0)}>
          Reset
        </button>
        <button type="button" className="pp-button" onClick={() => setAll(1)}>
          All done
        </button>
        <span className="pp-zoom">
          Size
          {[1, 1.5, 2].map((value) => (
            <button
              key={value}
              type="button"
              className={`pp-button${zoom === value ? " is-on" : ""}`}
              onClick={() => setZoom(value)}
            >
              {value === 1 ? "Real" : `${value}×`}
            </button>
          ))}
        </span>
      </div>

      <div className="pp-layout">
        <section className="pp-sliders" aria-label="Progress of each entry">
          {ENTRIES.filter((entry) => entry.tracked).map((entry) => (
            <label key={entry.id} className="pp-slider">
              <span>{entry.label}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={progress[entry.id] ?? 0}
                onChange={(event) => {
                  cancelAnimationFrame(frameRef.current);
                  setIsPlaying(false);
                  setProgress((current) => ({ ...current, [entry.id]: Number(event.target.value) }));
                }}
              />
              <span className="pp-slider-value">{Math.round((progress[entry.id] ?? 0) * 100)}%</span>
            </label>
          ))}
        </section>

        {OPTIONS.map((option) => (
          <section key={option.key} className="pp-option">
            <h2 className="pp-name">{option.name}</h2>
            <p className="pp-note">{option.how}</p>
            <div className="pp-zoom-box" style={{ zoom }}>
              <PlanReplica option={option.key} progress={progress} activeId={activeId} onSelect={setActiveId} />
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}

const CSS = `
.pp-page {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  padding: 2.5rem clamp(1rem, 4vw, 3rem) 4rem;
  background: #e9e2d3;
  color: #1c1a17;
  font-family: var(--font-body);
}
.pp-title { margin: 0; font-family: var(--font-display); font-weight: 400; font-size: 2.6rem; }
.pp-intro { margin: 0.4rem 0 1.2rem; max-width: 56rem; color: #4d473f; line-height: 1.45; }
.pp-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 1.4rem; }
.pp-zoom { display: inline-flex; align-items: center; gap: 0.4rem; margin-left: 1rem; font-size: 0.85rem; color: #4d473f; }
.pp-button {
  appearance: none; border: 2px solid var(--line); border-radius: 999px; background: var(--surface);
  padding: 0.3rem 0.9rem; font: inherit; font-size: 0.8rem; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.06em; cursor: pointer; transition: background-color 160ms ease, color 160ms ease;
}
.pp-button.is-on { background: var(--line); color: var(--surface); }
.pp-button:disabled { opacity: 0.55; cursor: default; }
.pp-layout { display: grid; grid-template-columns: 15rem repeat(3, max-content); gap: 2.5rem; align-items: start; }
.pp-sliders { display: grid; gap: 0.55rem; padding-top: 0.4rem; }
.pp-slider { display: grid; grid-template-columns: 5.6rem 1fr 2.6rem; align-items: center; gap: 0.5rem; font-size: 0.82rem; }
.pp-slider input { width: 100%; accent-color: var(--line); }
.pp-slider-value { font-variant-numeric: tabular-nums; text-align: right; color: #4d473f; }
.pp-option { display: grid; gap: 0.45rem; align-content: start; }
.pp-name { margin: 0; font-family: var(--font-display); font-weight: 400; font-size: 1.35rem; }
.pp-note { margin: 0 0 0.6rem; min-height: 7.4em; max-width: 16rem; font-size: 0.82rem; line-height: 1.45; color: #4d473f; }

/* The card's left side: its frame, the plan, and the divider. */
.pp-card {
  position: relative;
  width: 196px;
  padding: 14px 0 14px 14px;
  border: 3px solid var(--line);
  border-right: 0;
  border-radius: 18px 0 0 18px;
  background: var(--surface);
  display: grid;
  grid-template-columns: 1fr 1px;
  column-gap: 14px;
  box-shadow: var(--underlay-shadow-sm);
}
.pp-plan { container-type: inline-size; display: grid; gap: 0.22rem; min-width: 0; }
.pp-divider { width: 2px; border-radius: 999px; background: var(--line); }
.pp-item { position: relative; }

/* A. Bar along the bottom, check in the top-right corner. */
.pp-bar {
  position: absolute; left: 0; bottom: 0; height: 3px;
  background: currentColor; border-radius: 0 999px 999px 0;
  transition: width 220ms ease;
}
.pp-corner-check {
  position: absolute; top: 5px; right: 5px; width: 10px; height: 10px;
  fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;
  stroke-dasharray: 12; stroke-dashoffset: 12; opacity: 0;
  transition: stroke-dashoffset 300ms ease, opacity 160ms ease;
}
.pp-corner-check.is-on { stroke-dashoffset: 0; opacity: 1; }

/* Rings. */
.pp-ring { position: relative; display: inline-grid; place-items: center; flex: none; }
.pp-ring-svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); overflow: visible; }
.pp-ring-track { fill: none; stroke: currentColor; stroke-opacity: 0.18; stroke-width: 2; }
.pp-ring-arc { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; transition: stroke-dashoffset 220ms ease; }

/* B. Ring at the right end. */
.pp-item.pp-opt-end-ring { grid-template-columns: auto 1fr auto; }
.pp-ring-check {
  position: relative; width: 62%; height: 62%;
  fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round;
  stroke-dasharray: 12; stroke-dashoffset: 12; transition: stroke-dashoffset 300ms ease 80ms;
}
.pp-end-ring.is-done .pp-ring-check { stroke-dashoffset: 0; }

/* C. Ring around the number: done turns the number into a check, and
   hovering the box turns it back while the pointer stays. */
.pp-number-ring { font-family: var(--font-body); font-size: clamp(0.82rem, 1.9vw, 0.98rem); font-weight: 600; }
.pp-number, .pp-number-check {
  grid-area: 1 / 1;
  transition: opacity 220ms ease, transform 260ms cubic-bezier(0.3, 1.3, 0.5, 1), filter 220ms ease;
}
.pp-number { position: relative; font-size: 0.82em; line-height: 1; opacity: 0.9; }
.pp-number-check {
  position: relative; width: 0.95em; height: 0.95em;
  fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round;
  opacity: 0; transform: scale(0.4) rotate(-30deg); filter: blur(1.5px);
}
.pp-number-ring.is-done .pp-number { opacity: 0; transform: scale(0.4) rotate(30deg); filter: blur(1.5px); }
.pp-number-ring.is-done .pp-number-check { opacity: 1; transform: none; filter: none; }
.pp-item:hover .pp-number-ring.is-done .pp-number { opacity: 0.9; transform: none; filter: none; }
.pp-item:hover .pp-number-ring.is-done .pp-number-check { opacity: 0; transform: scale(0.4) rotate(-30deg); filter: blur(1.5px); }
`;
