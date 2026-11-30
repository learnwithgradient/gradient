"use client";

// The pieces the readings written for the site build their text and figures
// from: math, paragraphs in the tooltips' markup, labels centered by their
// ink, lines between shapes, numbers written the way the worked examples
// write them, and figures that play out when they come into view.

import katex from "katex";
import React, { useEffect, useRef, useState } from "react";
import { renderTipText } from "../sandboxes/sandboxUI";

const KATEX_OPTIONS = { throwOnError: false, trust: (context) => context.command === "\\htmlClass" };

export function Tex({ tex, display = false }) {
  return (
    <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { ...KATEX_OPTIONS, displayMode: display }) }} />
  );
}

// A paragraph in the tooltips' markup: $…$ and $$…$$ for math, and
// {weights} and {bias} in their colors.
export function P({ children }) {
  return <p>{renderTipText(children)}</p>;
}

export const sigmoid = (z) => 1 / (1 + Math.exp(-z));
export const silu = (z) => z * sigmoid(z);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A number in TeX, green if positive and red if negative.
export function signed(value) {
  const text = `${value < -0.005 ? "-" : ""}${Math.abs(value).toFixed(2)}`;
  if (value > 0.005) return `\\htmlClass{reading-positive}{${text}}`;
  if (value < -0.005) return `\\htmlClass{reading-negative}{${text}}`;
  return text;
}

// ── Text centered by its ink ──
// Each label in the figures is measured in its own font once the fonts have
// loaded and placed so its ink, not its text box, sits on its point. Math is
// set in KaTeX's fonts like the formulas (an italic x with a smaller upright
// subscript, upright digits); words are in the site's font. It fades in once
// placed.

const SUB_SCALE = 0.7; // LaTeX's script size
const SUB_DROP = 0.15; // how far a subscript sits below the baseline, in em
let measureContext = null;

function runFont(run, size, bodyFamily) {
  const px = size * (run.sub ? SUB_SCALE : 1);
  if (run.body) return `${run.weight ?? 400} ${px}px ${bodyFamily}`;
  return run.italic ? `italic ${px}px KaTeX_Math, serif` : `${px}px KaTeX_Main, serif`;
}

export function InkText({ x, y, runs, size = 14, className }) {
  const [layout, setLayout] = useState(null);
  const key = `${size}:${JSON.stringify(runs)}`;
  useEffect(() => {
    let isLive = true;
    const bodyFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-body").trim() || "sans-serif";
    const fonts = runs.map((run) => runFont(run, size, bodyFamily));
    Promise.all(fonts.map((font) => document.fonts.load(font).catch(() => null))).then(() => {
      if (!isLive) return;
      measureContext ??= document.createElement("canvas").getContext("2d");
      let advance = 0;
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      const placed = runs.map((run, k) => {
        measureContext.font = fonts[k];
        const m = measureContext.measureText(run.text);
        const dy = run.sub ? SUB_DROP * size : 0;
        left = Math.min(left, advance - m.actualBoundingBoxLeft);
        right = Math.max(right, advance + m.actualBoundingBoxRight);
        top = Math.min(top, dy - m.actualBoundingBoxAscent);
        bottom = Math.max(bottom, dy + m.actualBoundingBoxDescent);
        const at = advance;
        advance += m.width;
        return { at, dy, font: fonts[k] };
      });
      setLayout({ x: -(left + right) / 2, y: -(top + bottom) / 2, placed });
    });
    return () => {
      isLive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <g className={`reading-ink${layout ? " is-placed" : ""}${className ? ` ${className}` : ""}`}>
      {layout
        ? runs.map((run, k) => (
            <text key={k} x={x + layout.x + layout.placed[k].at} y={y + layout.y + layout.placed[k].dy} style={{ font: layout.placed[k].font }}>
              {run.text}
            </text>
          ))
        : null}
    </g>
  );
}

export const number = (text) => [{ text }];
export const word = (text) => [{ text, body: true }];

// A line from one shape's edge to another's: from a point (or a circle's
// edge, given its radius) toward the other, stopping at its edge.
export function link(from, to, fromRadius = 0, toRadius = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  return {
    x1: from.x + (dx / d) * fromRadius,
    y1: from.y + (dy / d) * fromRadius,
    x2: to.x - (dx / d) * toRadius,
    y2: to.y - (dy / d) * toRadius,
  };
}

// A multiplication: a × drawn at a node's center, so its ink sits exactly
// in the middle (a typeset × sits a little off its box).
export function Times({ x, y, half = 4.5 }) {
  return (
    <path
      d={`M${x - half} ${y - half} L${x + half} ${y + half} M${x + half} ${y - half} L${x - half} ${y + half}`}
      className="reading-times"
    />
  );
}

// A number the way the examples write it: whole numbers plain, small ones to
// three places, others to two, with a true minus sign.
export function written(value) {
  const rounded = Math.round(value * 100) / 100;
  let text;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) text = String(Math.abs(Math.round(rounded)));
  else if (Math.abs(value) < 0.1) text = Math.abs(value).toFixed(3);
  else text = Math.abs(rounded).toFixed(2).replace(/(\.\d)0$/, "$1");
  return value < 0 && text !== "0" ? `−${text}` : text;
}

export const sumOf = (neuron, inputs) => neuron.weights.reduce((total, w, i) => total + w * inputs[i], neuron.bias);

// The same numbers in TeX: a plain minus, and a negative factor in brackets.
export const tex = (value) => written(value).replace("−", "-");
export const factor = (value) => (value < 0 ? `(${tex(value)})` : tex(value));
export const weightTex = (w) => `\\htmlClass{${w < 0 ? "tip-weight-negative" : "tip-weight-positive"}}{${Math.abs(w).toFixed(1)}}`;
export const biasTex = (b) => `\\htmlClass{tip-bias}{${Math.abs(b).toFixed(1)}}`;
// A weight on its own, with its sign.
export const signedWeightTex = (w) => (w < 0 ? `\\htmlClass{tip-weight-negative}{-${Math.abs(w).toFixed(1)}}` : weightTex(w));

// A neuron's sum written out with the example's inputs, like
// "1.0 × 2 + 1.0 × 1 − 1.0 = 2".
export function sumTex(neuron, inputs) {
  const terms = neuron.weights.map((w, i) => `${i === 0 ? (w < 0 ? "-" : "") : w < 0 ? " - " : " + "}${weightTex(w)} \\times ${factor(inputs[i])}`);
  return `${terms.join("")} ${neuron.bias < 0 ? "-" : "+"} ${biasTex(neuron.bias)} = ${tex(sumOf(neuron, inputs))}`;
}

// A weight's number sits just above its line, never on it: halfway along a
// level line, and toward the neuron on a slanted one (clear of where the
// two slanted lines cross), with this much room between the line and the
// number's ink.
const WEIGHT_LABEL_GAP = 4;
// The number's characters' widths in KaTeX's font, in em (digits are 0.5),
// to keep its box clear of the line.
const GLYPH_EM = { "−": 0.778, ".": 0.278 };

export function aboveLine(line, text, size, along = null) {
  const t = along ?? (Math.abs(line.y2 - line.y1) < 1 ? 0.5 : 0.7);
  const length = Math.hypot(line.x2 - line.x1, line.y2 - line.y1) || 1;
  let nx = -(line.y2 - line.y1) / length;
  let ny = (line.x2 - line.x1) / length;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const halfWidth = ([...text].reduce((total, ch) => total + (GLYPH_EM[ch] ?? 0.5), 0) * size) / 2;
  const halfHeight = 0.34 * size;
  const reach = Math.abs(nx) * halfWidth + Math.abs(ny) * halfHeight + WEIGHT_LABEL_GAP;
  return {
    x: line.x1 + (line.x2 - line.x1) * t + nx * reach,
    y: line.y1 + (line.y2 - line.y1) * t + ny * reach,
  };
}

// A weight written with its sign and one decimal, like "−1.0".
export const signedText = (w) => (w < 0 ? `−${Math.abs(w).toFixed(1)}` : w.toFixed(1));

// A figure that plays out the first time it's mostly in view, and again on a
// click: everything fades back out first, then it plays from the start.
const REPLAY_GAP_MS = 320;

export function usePlayOnView() {
  const [isPlayed, setIsPlayed] = useState(false);
  const ref = useRef(null);
  const replayRef = useRef(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsPlayed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      window.clearTimeout(replayRef.current);
    };
  }, []);

  const replay = () => {
    window.clearTimeout(replayRef.current);
    setIsPlayed(false);
    replayRef.current = window.setTimeout(() => setIsPlayed(true), REPLAY_GAP_MS);
  };

  return { isPlayed, ref, replay };
}
