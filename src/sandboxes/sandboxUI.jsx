"use client";

// Pieces every Folding Space sandbox shares: the control bar's choices and
// steppers, the accuracy readout, math labels, the network map, the shared
// tooltip (and the text it understands), canvas helpers, and the hooks that
// scale a sandbox to its card and run its tooltip.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import katex from "katex";
import { layoutMathLabel } from "./foldRender";
// KaTeX's fonts, for math typeset the way LaTeX sets it.
import "katex/dist/katex.min.css";

export function getNeuronLabel(selected, outputLayer) {
  if (selected.layer === outputLayer) return "Output";
  return `Layer ${selected.layer + 1}, Neuron ${selected.index + 1}`;
}

// One labelled multiple-choice section of the control bar.
const PILL_LEAD_MS = 360;
const PILL_TRAIL_DELAY_MS = 70;
const PILL_EASE = "cubic-bezier(0.3, 1.45, 0.55, 1)";

// The selected option's pill. When the choice changes it slides over with a
// rubber-band feel: the edge facing the new option sets off first, the other
// follows a beat later, so the pill stretches toward its target and both
// edges overshoot slightly before settling.
function SlidingPill({ value }) {
  const pillRef = useRef(null);
  const [box, setBox] = useState(null);

  useLayoutEffect(() => {
    const container = pillRef.current?.parentElement;
    const active = container?.querySelector(`[data-choice="${CSS.escape(String(value))}"]`);
    if (!container || !active) return;
    const left = active.offsetLeft;
    const right = container.clientWidth - (active.offsetLeft + active.offsetWidth);
    setBox((previous) => ({
      left,
      right,
      direction: previous ? Math.sign(left - previous.left) : 0,
    }));
  }, [value]);

  let transition = "none";
  if (box && box.direction !== 0) {
    const leading = box.direction > 0 ? "right" : "left";
    const trailing = box.direction > 0 ? "left" : "right";
    transition = `${leading} ${PILL_LEAD_MS}ms ${PILL_EASE}, ${trailing} ${PILL_LEAD_MS}ms ${PILL_EASE} ${PILL_TRAIL_DELAY_MS}ms`;
  }

  return (
    <span
      ref={pillRef}
      className="fold-sandbox-choice-pill"
      style={box ? { left: box.left, right: box.right, transition } : { visibility: "hidden" }}
      aria-hidden="true"
    />
  );
}

export function ChoiceGroup({ label, tipPrefix, options, value, onChange, onReselect }) {
  return (
    <div
      className="fold-sandbox-section"
      role="group"
      aria-label={label}
      data-tip={`${tipPrefix}:${value}`}
    >
      <span className="fold-sandbox-section-label">{label}</span>
      <div className="fold-sandbox-choices">
        <SlidingPill value={value} />
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`fold-sandbox-choice${option.id === value ? " is-active" : ""}`}
            aria-pressed={option.id === value}
            data-tip={`${tipPrefix}:${option.id}`}
            data-choice={option.id}
            onClick={() => (option.id === value ? onReselect?.() : onChange(option.id))}
          >
            <span className="fold-sandbox-choice-label">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Stepper({ label, tip, value, min, max, onChange }) {
  return (
    <div className="fold-sandbox-section" role="group" aria-label={label} data-tip={tip}>
      <span className="fold-sandbox-section-label">{label}</span>
      <div className="fold-sandbox-choices">
        <button
          type="button"
          className="fold-sandbox-choice"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <span key={value} className="fold-sandbox-stepper-value" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          className="fold-sandbox-choice"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}

// The training accuracy in the grid's corner, in the site's title font. The
// number glides to each new value rather than jumping.
export function AccuracyReadout({ value }) {
  const [shown, setShown] = useState(value ?? 0);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  useEffect(() => {
    if (value === null) return undefined;
    const from = shownRef.current;
    const start = performance.now();
    let frame = 0;
    const step = (now) => {
      const progress = Math.min(1, (now - start) / ACCURACY_GLIDE_MS);
      const eased = 1 - (1 - progress) ** 3;
      setShown(from + (value - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <span
      className={`fold-sandbox-accuracy${value === null ? " is-waiting" : ""}`}
      data-tip="accuracy"
      aria-label={value === null ? undefined : `Training accuracy ${Math.floor(value * 100 + 1e-6)} percent`}
    >
      {Math.floor(shown * 100 + 1e-6)}%
    </span>
  );
}

const ACCURACY_GLIDE_MS = 260;

// ŷ (LaTeX's \hat{y}) from KaTeX's fonts, as fractions of the font size: the
// italic y's ink runs 0.019 to 0.496 across, and from 0.442 above to 0.205
// below the baseline; the hat (ˆ) sits 0.0506 right of the y's origin (LaTeX's
// accent skew for y), its ink reaching 0.694 above the baseline. Together
// their ink is centered 0.2575 right of the y's origin and 0.2445 above the
// baseline.
const Y_HAT = { inkCenterX: 0.2575, inkCenterAboveBaseline: 0.2445, hatOffset: 0.0506 };

// An axis label typeset the way LaTeX sets it ($x_1$): an italic math x with
// a smaller upright subscript, in KaTeX's fonts (see .fold-math).
export function MathLabel({ base, sub }) {
  return (
    <span className="fold-math">
      <span className="fold-math-base">{base}</span>
      {sub ? <span className="fold-math-sub">{sub}</span> : null}
    </span>
  );
}


// Wiring diagram of the network. Hidden and output neurons are buttons that
// choose which neuron the 3D view shows. Neurons that are off everywhere in
// the input space fade, along with the lines they feed.
export function NetworkDiagram({ model, selected, offNeurons, onSelect, endScale = 1 }) {
  const fadeIf = (isOff, color) =>
    isOff ? `color-mix(in srgb, ${color} 40%, var(--surface))` : color;
  // The viewBox hugs what's drawn (the outermost nodes and the labels), so the
  // map's visible edges are its box edges and it can sit evenly in a corner.
  const span = 248;
  const columns = model.sizes.length;
  const widest = Math.max(...model.sizes);
  const spacing = Math.min(26, 96 / Math.max(1, widest - 1));
  const radius = Math.min(8, spacing * 0.36);
  // Input squares are a little bigger than the neurons' circles, and the
  // output neuron (ŷ) is as wide as an input square.
  // (`endScale` makes both bigger where the map has room, like Hands-On 2's.)
  const inputHalf = radius * 1.2 * endScale;
  const outputRadius = inputHalf;
  // Bigger input squares spread apart as they grow, so the gap between them
  // stays the same.
  const inputSpacing = spacing + 2 * radius * 1.2 * (endScale - 1);
  const xOf = (column) => (column * span) / (columns - 1);
  const yOf = (index, count, gap = spacing) => (index - (count - 1) / 2) * gap;
  const pad = 1.5;
  const inputCount = model.sizes[0];
  const nodeExtent =
    Math.max(((widest - 1) / 2) * spacing + radius, ((inputCount - 1) / 2) * inputSpacing + inputHalf) + pad;
  const labelY = nodeExtent + 16;
  const viewBox = [
    -inputHalf - pad,
    -nodeExtent,
    span + inputHalf + outputRadius + 2 * pad,
    nodeExtent + labelY + 3,
  ].join(" ");

  const edges = [];
  model.layers.forEach((layer, l) => {
    for (let j = 0; j < layer.fanOut; j += 1) {
      for (let i = 0; i < layer.fanIn; i += 1) {
        const weight = layer.W[j * layer.fanIn + i];
        const strength = Math.min(1, Math.abs(weight) / 2);
        const isFromOff = l > 0 && offNeurons.has(`${l - 1}:${i}`);
        edges.push(
          <line
            key={`${l}-${j}-${i}`}
            className={`fold-sandbox-diagram-edge${isFromOff ? " is-off" : ""}`}
            x1={xOf(l)}
            y1={yOf(i, layer.fanIn, l === 0 ? inputSpacing : spacing)}
            x2={xOf(l + 1)}
            y2={yOf(j, layer.fanOut)}
            style={{ stroke: weight < 0 ? "var(--negative)" : "var(--positive)" }}
            strokeOpacity={0.16 + 0.55 * strength}
            strokeWidth={0.5 + 1.7 * strength}
          />
        );
      }
    }
  });

  return (
    <svg
      className="fold-sandbox-diagram"
      viewBox={viewBox}
      role="group"
      aria-label="Network diagram. Choose a neuron to inspect."
      data-tip="map"
    >
      {edges}
      {Array.from({ length: inputCount }, (_, i) => (
        <rect
          key={`input-${i}`}
          x={xOf(0) - inputHalf}
          y={yOf(i, inputCount, inputSpacing) - inputHalf}
          width={inputHalf * 2}
          height={inputHalf * 2}
          rx={2}
          style={{ fill: "var(--surface)", stroke: "var(--line)" }}
          strokeWidth={1.5}
          data-tip={`input:${i}`}
        />
      ))}
      {/* x₁ and x₂ in the input squares, typeset like LaTeX and centered as
          a whole (subscript included) by their ink. */}
      {Array.from({ length: inputCount }, (_, i) => {
        const sub = String(i + 1);
        const layout = layoutMathLabel({ base: "x", sub }, inputHalf * 1.3);
        const cx = xOf(0);
        const cy = yOf(i, inputCount, inputSpacing);
        return (
          <g key={`input-label-${i}`} className="fold-sandbox-diagram-input-label">
            <text
              x={cx + layout.base.x}
              y={cy + layout.base.y}
              className="fold-math-base"
              style={{ fontSize: layout.base.size }}
            >
              x
            </text>
            <text x={cx + layout.sub.x} y={cy + layout.sub.y} style={{ fontSize: layout.sub.size }}>
              {sub}
            </text>
          </g>
        );
      })}
      {model.layers.map((layer, l) =>
        Array.from({ length: layer.fanOut }, (_, j) => {
          const isSelected = selected.layer === l && selected.index === j;
          const isOff = offNeurons.has(`${l}:${j}`);
          const isOutput = l === model.layers.length - 1;
          const label = isOutput ? "Output" : `Layer ${l + 1}, neuron ${j + 1}`;
          return (
            <circle
              key={`${l}-${j}`}
              className={`fold-sandbox-diagram-node${isOff ? " is-off" : ""}`}
              cx={xOf(l + 1)}
              cy={yOf(j, layer.fanOut)}
              r={isOutput ? outputRadius : radius}
              // An off neuron fades by mixing its colors toward the paper,
              // not by turning see-through, so the lines under it stay hidden.
              style={{
                fill: isSelected ? fadeIf(isOff, "var(--highlight)") : "var(--surface)",
                stroke: fadeIf(isOff, "var(--line)"),
              }}
              strokeWidth={1.6}
              role="button"
              tabIndex={0}
              aria-label={label}
              aria-pressed={isSelected}
              data-tip={`node:${l}:${j}`}
              onClick={() => onSelect({ layer: l, index: j })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect({ layer: l, index: j });
                }
              }}
            />
          );
        })
      )}
      {/* ŷ in the output neuron, set like LaTeX's \hat{y}: an italic y with a
          hat placed the way LaTeX skews accents over italic letters, the two
          centered together by their ink. */}
      {(() => {
        // The same size as the x in the input squares.
        const size = inputHalf * 1.3;
        const yOriginX = xOf(columns - 1) - Y_HAT.inkCenterX * size;
        const baseline = Y_HAT.inkCenterAboveBaseline * size;
        // On the cyan of a picked output neuron, ŷ turns paper-colored so it
        // stays readable.
        const isOutputPicked = selected.layer === model.layers.length - 1;
        return (
          <g
            className={`fold-sandbox-diagram-input-label${isOutputPicked ? " is-on-highlight" : ""}`}
            style={{ fontSize: size }}
          >
            <text x={yOriginX} y={baseline} className="fold-math-base">
              y
            </text>
            <text x={yOriginX + Y_HAT.hatOffset * size} y={baseline}>
              ˆ
            </text>
          </g>
        );
      })()}
      {model.sizes.map((_, column) => (
        <text
          key={`label-${column}`}
          x={xOf(column)}
          y={labelY}
          textAnchor="middle"
          className="fold-sandbox-diagram-label"
        >
          {column === 0 ? "In" : column === columns - 1 ? "Out" : `L${column}`}
        </text>
      ))}
    </svg>
  );
}

const TOOLTIP_FADE_MS = 160;

const CROSSFADE_MS = 320;

// Where a screen point falls on a canvas, in the canvas's layout pixels. The
// browser's own offsetX/Y is unreliable under the card's tilt and scaling, so
// undo them here: the canvas is a square, so its on-screen bounding box is
// centered on it, and the only rotation is the card's tilt.
// An element's box in a canvas's layout pixels (from its on-screen corners,
// so it holds under the card's tilt and scaling).
export function mapRectOnCanvas(element, canvas) {
  const rect = element.getBoundingClientRect();
  const corners = [
    [rect.left, rect.top],
    [rect.right, rect.top],
    [rect.left, rect.bottom],
    [rect.right, rect.bottom],
  ].map(([x, y]) => toCanvasLayoutPoint(canvas, x, y));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

export function toCanvasLayoutPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const card = canvas.closest(".info-card-shell");
  const matrix = card ? new DOMMatrixReadOnly(getComputedStyle(card).transform) : null;
  const angle = matrix ? Math.atan2(matrix.b, matrix.a) : 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const width = canvas.offsetWidth || 1;
  const height = canvas.offsetHeight || 1;
  const scale = rect.width / (width * Math.abs(cos) + height * Math.abs(sin)) || 1;
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  return [(dx * cos + dy * sin) / scale + width / 2, (-dx * sin + dy * cos) / scale + height / 2];
}

export function crossfadeCanvas(canvas, layer) {
  if (!canvas || !layer || !canvas.width || !canvas.height) return;
  layer.width = canvas.width;
  layer.height = canvas.height;
  const ctx = layer.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, layer.width, layer.height);
  ctx.drawImage(canvas, 0, 0);
  layer.style.transition = "none";
  layer.style.opacity = "1";
  layer.getBoundingClientRect();
  layer.style.transition = `opacity ${CROSSFADE_MS}ms ease`;
  layer.style.opacity = "0";
}

// The shared tooltip. It fades in, follows the pointer, and when it's
// dismissed keeps its last content just long enough to fade back out.
// KaTeX may add CSS classes (\htmlClass), which color a formula's weights and
// bias like the words that name them.
const KATEX_OPTIONS = {
  throwOnError: false,
  trust: (context) => context.command === "\\htmlClass",
};

// Tooltip text: "{weight}" and "{bias}" (or plurals) are shown in their
// colors, like the numbers in formulas;
// "{Class 1}" and "{Class 2}" are shown in that class's color,
// so the words match the points they name; $...$ is inline math and $$...$$
// is an equation on its own centered line, both typeset like LaTeX by KaTeX.
export function renderTipText(text) {
  return text.split(/(\{Class [12]\}|\{(?:weights?|bias(?:es)?)\}|\$\$[^$]+\$\$|\$[^$]+\$)/).map((part, i) => {
    const termMatch = /^\{((weight)s?|(bias)(?:es)?)\}$/.exec(part);
    if (termMatch) {
      return (
        <span key={i} className={`fold-sandbox-tooltip-term is-${termMatch[2] ? "weight" : "bias"}`}>
          {termMatch[1]}
        </span>
      );
    }
    if (/^\$\$[^$]+\$\$$/.test(part)) {
      const html = katex.renderToString(part.slice(2, -2), { ...KATEX_OPTIONS, displayMode: true });
      return <span key={i} className="fold-sandbox-tooltip-display" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    const classMatch = /^\{Class ([12])\}$/.exec(part);
    if (classMatch) {
      return (
        <span key={i} className={`fold-sandbox-tooltip-class is-class-${classMatch[1]}`}>
          Class {classMatch[1]}
        </span>
      );
    }
    if (/^\$[^$]+\$$/.test(part)) {
      const html = katex.renderToString(part.slice(1, -1), KATEX_OPTIONS);
      return <span key={i} className="fold-sandbox-tooltip-math" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return part;
  });
}

// A hidden neuron's z written out with its current weights, in TeX, like
// "z = 1.3x_1 - 0.8x_2 + 0.2". Past the first layer its inputs are the
// previous layer's neurons, h_1, h_2, ...
export function neuronFormula(model, layerIndex, index) {
  const layer = model.layers[layerIndex];
  const symbol = (i) => (layerIndex === 0 ? `x_{${i + 1}}` : `h_{${i + 1}}`);
  const terms = Array.from({ length: layer.fanIn }, (_, i) => ({
    value: layer.W[index * layer.fanIn + i],
    symbol: symbol(i),
  }));
  terms.push({ value: layer.b[index], symbol: "" });
  // Every term is shown, even one that rounds to 0.0, so the formula always
  // has each weight and the bias the text talks about.
  return terms.reduce((tex, { value, symbol: name }, k) => {
    // Each weight in its line's color (green if it adds, red if it
    // subtracts), and the bias (the term with no input) in orange.
    const kind = name ? (value < 0 ? "tip-weight-negative" : "tip-weight-positive") : "tip-bias";
    const magnitude = `\\htmlClass{${kind}}{${Math.abs(value).toFixed(1)}}`;
    if (k === 0) return `${tex} ${value < 0 ? "-" : ""}${magnitude}${name}`;
    return `${tex} ${value < 0 ? "-" : "+"} ${magnitude}${name}`;
  }, "z =");
}

export function Tooltip({ tip, content }) {
  const lastRef = useRef(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [, setRemoved] = useState(0);
  const isShown = Boolean(tip && content);
  if (isShown) lastRef.current = { tip, content };

  useEffect(() => {
    if (isShown) {
      setIsLeaving(false);
      return undefined;
    }
    if (!lastRef.current) return undefined;
    setIsLeaving(true);
    const timer = window.setTimeout(() => {
      lastRef.current = null;
      setRemoved((count) => count + 1);
    }, TOOLTIP_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [isShown]);

  const shown = lastRef.current;
  if (!shown) return null;
  const flipX = shown.tip.x > window.innerWidth - 300;
  const flipY = shown.tip.y > window.innerHeight - 170;
  return createPortal(
    <div
      className={`fold-sandbox-tooltip${flipX ? " is-flipped-x" : ""}${flipY ? " is-flipped-y" : ""}${
        isLeaving && !isShown ? " is-leaving" : ""
      }`}
      style={{ left: shown.tip.x, top: shown.tip.y }}
      role="tooltip"
    >
      {shown.content.title ? (
        <strong className="fold-sandbox-tooltip-title">{shown.content.title}</strong>
      ) : null}
      {/* A blank line in the text ("\n\n") starts a new paragraph, e.g. to
          set what you can do apart from what you're looking at. */}
      {shown.content.body
        .split("\n\n")
        .filter(Boolean)
        .map((paragraph) => (
          <span key={paragraph} className="fold-sandbox-tooltip-paragraph">
            {renderTipText(paragraph)}
          </span>
        ))}
    </div>,
    document.body
  );
}


// ── Tooltips: one shared tooltip, shown a beat after the pointer settles on
//    anything with a data-tip, and right away on keyboard focus. ──

const TOOLTIP_DELAY_MS = 280;

// `resolveId(id, target, event)` can refine or drop a data-tip id (a canvas
// shows its tooltip only over what's drawn on it), and `isBusy()` hides the
// tooltip while something is being dragged. Spread `tipHandlers` on the
// sandbox's outermost element and render <Tooltip tip={tip} …/>.
export function useSandboxTooltip({ resolveId = (id) => id, isBusy = () => false } = {}) {
  const [tip, setTip] = useState(null);
  const timerRef = useRef(0);
  const pointerRef = useRef({ id: null, x: 0, y: 0 });

  const hideTip = useCallback(() => {
    window.clearTimeout(timerRef.current);
    pointerRef.current.id = null;
    setTip(null);
  }, []);

  // A visible tooltip goes away as soon as anything shifts the layout under it.
  useEffect(() => {
    if (!tip) return undefined;
    window.addEventListener("keydown", hideTip);
    window.addEventListener("resize", hideTip);
    window.addEventListener("scroll", hideTip, true);
    return () => {
      window.removeEventListener("keydown", hideTip);
      window.removeEventListener("resize", hideTip);
      window.removeEventListener("scroll", hideTip, true);
    };
  }, [tip, hideTip]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const onPointerMove = (event) => {
    if (event.pointerType === "touch") return;
    if (isBusy()) {
      hideTip();
      return;
    }
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    const raw = target ? target.getAttribute("data-tip") : null;
    const id = raw ? resolveId(raw, target, event) : null;
    const pointer = pointerRef.current;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (id !== pointer.id) {
      window.clearTimeout(timerRef.current);
      pointer.id = id;
      setTip(null);
      if (id) {
        timerRef.current = window.setTimeout(() => {
          setTip({ id, x: pointer.x, y: pointer.y });
        }, TOOLTIP_DELAY_MS);
      }
      return;
    }
    if (id) {
      setTip((visible) => (visible ? { ...visible, x: pointer.x, y: pointer.y } : visible));
    }
  };

  const onFocus = (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    if (!target || !event.target.matches(":focus-visible")) return;
    const rect = target.getBoundingClientRect();
    window.clearTimeout(timerRef.current);
    pointerRef.current.id = target.getAttribute("data-tip");
    setTip({ id: pointerRef.current.id, x: rect.left, y: rect.bottom });
  };

  return {
    tip,
    hideTip,
    tipHandlers: { onPointerMove, onPointerLeave: hideTip, onPointerDown: hideTip, onFocus, onBlur: hideTip },
  };
}

// A sandbox has one fixed layout (width x height) that is scaled as a whole
// to fit the card, so card and fullscreen show the same arrangement at
// different sizes. Sets the scale on the viewport (as --fold-scale, so the
// sandbox and the corner map share it) and the room left above and below
// the scaled layout (as --fold-spare-y, in the layout's own pixels, so a
// piece can slide out to the card's edge), and calls `redraw` after each
// size change, so canvases stay sharp at the new scale.
export function useSandboxScale(viewportRef, width, height, redraw) {
  const redrawRef = useRef(redraw);
  redrawRef.current = redraw;
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === "undefined") return undefined;
    let frameId = 0;
    const observer = new ResizeObserver(() => {
      const scale = Math.max(Math.min(viewport.clientWidth / width, viewport.clientHeight / height), 0.01);
      viewport.style.setProperty("--fold-scale", String(scale));
      viewport.style.setProperty("--fold-spare-y", `${Math.max(0, (viewport.clientHeight / scale - height) / 2)}px`);
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => redrawRef.current());
    });
    observer.observe(viewport);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [viewportRef, width, height]);
}

// ── A neuron's view: its gestures ──
// Shared by the sandboxes that show one neuron at a time, as a sheet over
// the grid (Hands-On 3 and 4) or a graph over the number line (Hands-On 1).
// Double-clicking the sheet or graph folds or unfolds it. A sheet
// (`canTurn`) also turns when dragged, turns to a bird's-eye view (looking
// straight down, x₁ to the right and x₂ up, lined up with the grid) while
// pressed and held, and shows or hides a level (0, or 1 and −1) as a flat
// plane when that level's label is double-clicked. `draw` redraws the view
// from `viewRef`, `foldT` and `planes`; `hitRef` holds what its last draw
// returned (where the sheet and its labels are).
const VIEW_HOLD_MS = 320;
const VIEW_HOLD_SLOP_PX = 5;
const VIEW_TURN_MS = 520;
const VIEW_FOLD_MS = 1100;
const VIEW_PLANE_FADE_MS = 420;
const easeInOut = (progress) => (progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2);

export function useNeuronView({ draw, hitRef, canFold, canTurn = true }) {
  // Starts nearly square-on so the sheet lines up with the grid beside it.
  const viewRef = useRef({ yaw: -0.22, elevation: 0.62 });
  const [foldT, setFoldT] = useState(1);
  // How solid each level's plane is, by value (0, and 1 or −1 where the
  // activation has them): 0 = not shown, 1 = shown.
  const [planes, setPlanes] = useState({ 0: 0, 1: 0, "-1": 0 });
  const dragRef = useRef(null);
  // Pressing and holding: the pending timer, and (while held) the view to
  // return to on release.
  const holdTimerRef = useRef(0);
  const heldFromRef = useRef(null);
  const viewAnimationRef = useRef(0);
  const foldAnimationRef = useRef(0);
  const planeAnimationsRef = useRef({});
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(
    () => () => {
      cancelAnimationFrame(foldAnimationRef.current);
      Object.values(planeAnimationsRef.current).forEach((frame) => cancelAnimationFrame(frame.current));
      cancelAnimationFrame(viewAnimationRef.current);
      window.clearTimeout(holdTimerRef.current);
    },
    []
  );

  // The view's axis labels use KaTeX's fonts, which load on demand: load
  // them, then redraw so the labels never stay in a fallback font.
  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return undefined;
    let isCurrent = true;
    Promise.all([document.fonts.load("italic 15px KaTeX_Math"), document.fonts.load("15px KaTeX_Main")]).then(() => {
      if (isCurrent) drawRef.current();
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const animate = (duration, onStep, frameRef) => {
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      onStep(easeInOut(progress));
      if (progress < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  };

  const animateFold = () => {
    cancelAnimationFrame(foldAnimationRef.current);
    const from = foldT;
    const to = foldT > 0.5 ? 0 : 1;
    animate(VIEW_FOLD_MS, (eased) => setFoldT(from + (to - from) * eased), foldAnimationRef);
  };

  const togglePlane = (value) => {
    if (!canTurn) return;
    const key = String(value);
    const frames = planeAnimationsRef.current;
    cancelAnimationFrame(frames[key]?.current);
    frames[key] = { current: 0 };
    const from = planes[key] ?? 0;
    const to = from > 0.5 ? 0 : 1;
    animate(VIEW_PLANE_FADE_MS, (eased) => setPlanes((current) => ({ ...current, [key]: from + (to - from) * eased })), frames[key]);
  };

  // Turns the camera smoothly to a view.
  const animateViewTo = (target) => {
    cancelAnimationFrame(viewAnimationRef.current);
    const from = { ...viewRef.current };
    animate(
      VIEW_TURN_MS,
      (eased) => {
        viewRef.current = {
          yaw: from.yaw + (target.yaw - from.yaw) * eased,
          elevation: from.elevation + (target.elevation - from.elevation) * eased,
        };
        drawRef.current();
      },
      viewAnimationRef
    );
  };

  const showBirdsEye = () => {
    holdTimerRef.current = 0;
    heldFromRef.current = { ...viewRef.current };
    const turns = Math.round(viewRef.current.yaw / (2 * Math.PI));
    animateViewTo({ yaw: turns * 2 * Math.PI, elevation: Math.PI / 2 });
  };

  // The canvas is larger than the sheet drawn on it: turning works anywhere
  // in it, while folding and the sheet's tooltip only apply on the sheet.
  const pointOf = (event) => toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
  const isOnSheet = (event) => Boolean(hitRef.current?.isOverSheet(...pointOf(event)));
  // The level label (0, 1 or −1) under the pointer, or null.
  const levelAt = (event) => hitRef.current?.levelLabelAt(...pointOf(event)) ?? null;
  const cursorFor = (event) => (levelAt(event) !== null ? "pointer" : "grab");

  const onPointerDown = (event) => {
    if (!canTurn) return;
    cancelAnimationFrame(viewAnimationRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.cursor = "grabbing";
    dragRef.current = { x: event.clientX, y: event.clientY, ...viewRef.current };
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(showBirdsEye, VIEW_HOLD_MS);
  };

  const onPointerMove = (event) => {
    if (!canTurn) return;
    const drag = dragRef.current;
    if (!drag) {
      event.currentTarget.style.cursor = cursorFor(event);
      return;
    }
    // While held in the bird's-eye view, the sheet stays put.
    if (heldFromRef.current) return;
    // Moving before the hold kicks in makes it a drag instead.
    if (holdTimerRef.current) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < VIEW_HOLD_SLOP_PX) return;
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = 0;
    }
    viewRef.current = {
      yaw: drag.yaw + (event.clientX - drag.x) * 0.01,
      elevation: Math.min(1.5, Math.max(0.12, drag.elevation + (event.clientY - drag.y) * 0.008)),
    };
    drawRef.current();
  };

  const onPointerUp = (event) => {
    if (!canTurn) return;
    dragRef.current = null;
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = 0;
    if (heldFromRef.current) {
      animateViewTo(heldFromRef.current);
      heldFromRef.current = null;
    }
    event.currentTarget.style.cursor = cursorFor(event);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  // Over the canvas, only the sheet itself and its labels show a tooltip.
  const resolveTip = (id, target, event) => {
    if (id !== "surface") return id;
    const [x, y] = toCanvasLayoutPoint(target, event.clientX, event.clientY);
    const hit = hitRef.current;
    const level = hit?.levelLabelAt(x, y);
    if (level !== null && level !== undefined) return `level:${level}`;
    if (hit?.isOverHeightLabel(x, y)) return "height";
    if (hit?.inputLabelAt(x, y) != null) return `input:${hit.inputLabelAt(x, y)}`;
    return hit?.isOverSheet(x, y) ? id : null;
  };

  return {
    viewRef,
    foldT,
    planes,
    resolveTip,
    isBusy: () => Boolean(dragRef.current),
    canvasProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onContextMenu: (event) => event.preventDefault(),
      onMouseDown: (event) => {
        // Keep a double-click on the sheet or a level label from also
        // toggling fullscreen.
        if (event.detail >= 2 && (isOnSheet(event) || levelAt(event) !== null)) event.stopPropagation();
      },
      onDoubleClick: (event) => {
        const level = levelAt(event);
        if (level !== null) {
          event.stopPropagation();
          togglePlane(level);
          return;
        }
        if (!isOnSheet(event)) return;
        event.stopPropagation();
        if (canFold) animateFold();
      },
      onKeyDown: (event) => {
        if (canFold && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          animateFold();
        }
      },
    },
  };
}
