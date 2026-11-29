import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  DATASETS,
  DATASET_IDS,
  countLinearRegions,
  createModel,
  createRng,
  findOffNeurons,
  getAccuracy,
  trainSteps,
} from "./foldNet";
import { drawInputSpace, drawNeuronSurface } from "./foldRender";

const EXTENT = 1.2;
const STEPS_PER_FRAME = 2;
const LEARNING_RATE = 0.03;
const MAX_STEPS = 6000;
const FIT_LOSS = 0.01;
const STATS_EVERY_FRAMES = 6;
const FOLD_ANIMATION_MS = 1100;
const TOOLTIP_DELAY_MS = 280;
// The sandbox's fixed layout size, in CSS pixels before scaling. Keep in sync
// with .fold-sandbox in FoldingSandbox.css.
const SANDBOX_WIDTH = 740;
const SANDBOX_HEIGHT = 540;

const ACTIVATION_SHORT_LABELS = { leaky: "Leaky" };

// Explanations live in hover tooltips so the sandbox itself stays nearly
// text-free (see README.md).
const DATASET_TIPS = {
  split: "Two groups that one straight line can separate. Even no activation works here.",
  xor: "Opposite corners share a class, so no single straight line can separate them.",
  circle: "One class surrounded by the other, so the boundary has to close into a loop.",
  spiral:
    "Two interlocking spirals. Shallow networks often get stuck; more layers untangle them.",
};

const RERUN_TIP = "\n\nYou can click it again to rerun with new random weights.";

const ACTIVATION_TIPS = {
  none:
    "No activation: each layer is a flat plane, and planes stacked on planes are still one flat plane. However deep the network, it can only cut with one straight line.",
  relu:
    "ReLU keeps the part of each neuron's plane above zero and flattens the rest, creasing space along a straight line. Later layers fold the already-folded sheet, so their creases bend.",
  leaky:
    "Leaky ReLU tilts the negative side to a shallow slope instead of flattening it. The crease is still there, but nothing gets squashed to zero.",
  tanh:
    "Tanh bends each plane into a smooth S-shaped ramp instead of creasing it, so the boundary curves without sharp corners.",
  sigmoid:
    "Sigmoid also bends smoothly, but squashes every neuron into 0 to 1, so its sheets are flatter and it learns more slowly.",
};

function getStatusText(stats, activationId) {
  switch (stats.status) {
    case "fit":
      return `Separated in ${stats.step.toLocaleString()} steps`;
    case "stuck":
      return activationId === "none"
        ? "Stuck: a flat plane can't separate these points"
        : "Stuck: try more layers, or rerun";
    case "limit":
      return "Stopped at the step limit";
    default:
      return "Training…";
  }
}

function getNeuronLabel(selected, outputLayer) {
  if (selected.layer === outputLayer) return "Output";
  return `Layer ${selected.layer + 1} · Neuron ${selected.index + 1}`;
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

function ChoiceGroup({ label, tipPrefix, options, value, onChange, onReselect }) {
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

function Stepper({ label, tip, value, min, max, onChange }) {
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

// Wiring diagram of the network. Hidden and output neurons are buttons that
// choose which neuron the 3D view shows. Neurons that are off everywhere in
// the input space fade, along with the lines they feed.
export function NetworkDiagram({ model, selected, offNeurons, onSelect }) {
  const fadeIf = (isOff, color) =>
    isOff ? `color-mix(in srgb, ${color} 40%, var(--surface))` : color;
  // The viewBox hugs what's drawn (the outermost nodes and the labels), so the
  // map's visible edges are its box edges and it can sit evenly in a corner.
  const span = 248;
  const columns = model.sizes.length;
  const widest = Math.max(...model.sizes);
  const spacing = Math.min(26, 96 / Math.max(1, widest - 1));
  const radius = Math.min(8, spacing * 0.36);
  const xOf = (column) => (column * span) / (columns - 1);
  const yOf = (index, count) => (index - (count - 1) / 2) * spacing;
  const pad = 1.5;
  const nodeExtent = ((widest - 1) / 2) * spacing + radius + pad;
  const labelY = nodeExtent + 16;
  const viewBox = [-radius - pad, -nodeExtent, span + 2 * (radius + pad), nodeExtent + labelY + 3].join(" ");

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
            y1={yOf(i, layer.fanIn)}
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
      {[0, 1].map((i) => (
        <rect
          key={`input-${i}`}
          x={xOf(0) - radius}
          y={yOf(i, 2) - radius}
          width={radius * 2}
          height={radius * 2}
          rx={2}
          style={{ fill: "var(--surface)", stroke: "var(--line)" }}
          strokeWidth={1.5}
          data-tip={`input:${i}`}
        />
      ))}
      {model.layers.map((layer, l) =>
        Array.from({ length: layer.fanOut }, (_, j) => {
          const isSelected = selected.layer === l && selected.index === j;
          const isOff = offNeurons.has(`${l}:${j}`);
          const label =
            l === model.layers.length - 1 ? "Output" : `Layer ${l + 1}, neuron ${j + 1}`;
          return (
            <circle
              key={`${l}-${j}`}
              className={`fold-sandbox-diagram-node${isOff ? " is-off" : ""}`}
              cx={xOf(l + 1)}
              cy={yOf(j, layer.fanOut)}
              r={radius}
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
function toCanvasLayoutPoint(canvas, clientX, clientY) {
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

function crossfadeCanvas(canvas, layer) {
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
function Tooltip({ tip, content }) {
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
            {paragraph}
          </span>
        ))}
    </div>,
    document.body
  );
}

function FoldingSandbox() {
  const [datasetId, setDatasetId] = useState("xor");
  const [activationId, setActivationId] = useState("relu");
  const [depth, setDepth] = useState(2);
  const [width, setWidth] = useState(4);
  const [seed, setSeed] = useState(1);
  const [isTraining, setIsTraining] = useState(true);
  const [selected, setSelected] = useState({ layer: 0, index: 0 });
  const [foldT, setFoldT] = useState(1);
  const [stats, setStats] = useState({ step: 0, accuracy: null, regions: null, status: "training" });
  const [tip, setTip] = useState(null);
  // Hidden neurons that are off everywhere in the input space, as a
  // comma-joined key so redraws that find the same ones don't re-render.
  const [offKey, setOffKey] = useState("");
  const offNeurons = useMemo(() => new Set(offKey ? offKey.split(",") : []), [offKey]);

  const planeCanvasRef = useRef(null);
  const surfaceCanvasRef = useRef(null);
  const planeFadeRef = useRef(null);
  const surfaceFadeRef = useRef(null);
  const hasDrawnRef = useRef(false);
  const fieldCanvasRef = useRef(null);
  const viewportRef = useRef(null);
  const sandboxRef = useRef(null);
  // Starts nearly square-on so the sheet lines up with the input space.
  const viewRef = useRef({ yaw: -0.22, elevation: 0.62 });
  const dragRef = useRef(null);
  const foldAnimationRef = useRef(0);
  const lossHistoryRef = useRef([]);
  const tipPointerRef = useRef({ id: null, x: 0, y: 0 });
  const surfaceHitRef = useRef(null);
  const tipTimerRef = useRef(0);

  const points = useMemo(
    () => DATASETS[datasetId].generate(createRng(7 + DATASET_IDS.indexOf(datasetId))),
    [datasetId]
  );

  // Changing anything about the setup starts again from fresh weights.
  const model = useMemo(
    () => createModel({ depth, width, activation: activationId, seed }),
    [depth, width, activationId, seed, points]
  );

  const outputLayer = model.layers.length - 1;
  const safeSelected =
    selected.layer <= outputLayer && selected.index < model.layers[selected.layer].fanOut
      ? selected
      : { layer: 0, index: 0 };

  const latestRef = useRef({});
  latestRef.current = { model, points, selected: safeSelected, foldT };

  const drawSurface = useCallback(() => {
    const canvas = surfaceCanvasRef.current;
    if (!canvas) return;
    const latest = latestRef.current;
    surfaceHitRef.current = drawNeuronSurface(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      foldT: latest.foldT,
      yaw: viewRef.current.yaw,
      elevation: viewRef.current.elevation,
    });
  }, []);

  const drawPlane = useCallback(() => {
    const canvas = planeCanvasRef.current;
    if (!canvas) return null;
    if (!fieldCanvasRef.current) fieldCanvasRef.current = document.createElement("canvas");
    const latest = latestRef.current;
    const grid = drawInputSpace(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      fieldCanvas: fieldCanvasRef.current,
    });
    setOffKey(findOffNeurons(latest.model, grid).join(","));
    return grid;
  }, []);

  const publishStats = useCallback((grid, status) => {
    const latest = latestRef.current;
    setStats({
      step: latest.model.step,
      accuracy: getAccuracy(latest.model, latest.points),
      regions: grid ? countLinearRegions(latest.model, grid) : null,
      status,
    });
  }, []);

  // Picking another neuron, or changing the setup, crossfades both views: the
  // old picture is copied onto a layer on top that fades out while the new
  // one is drawn underneath. (Runs before the redraw effects below.)
  useLayoutEffect(() => {
    if (!hasDrawnRef.current) {
      hasDrawnRef.current = true;
      return;
    }
    crossfadeCanvas(surfaceCanvasRef.current, surfaceFadeRef.current);
    crossfadeCanvas(planeCanvasRef.current, planeFadeRef.current);
  }, [safeSelected.layer, safeSelected.index, model]);

  // Fresh model: reset the history and start training.
  useEffect(() => {
    lossHistoryRef.current = [];
    setIsTraining(true);
    setStats({ step: 0, accuracy: null, regions: null, status: "training" });
  }, [model]);

  useEffect(() => {
    if (safeSelected !== selected) setSelected(safeSelected);
  }, [safeSelected, selected]);

  useEffect(() => {
    if (!isTraining) return undefined;
    let frameId = 0;
    let frame = 0;

    const tick = () => {
      const { model: current, points: data } = latestRef.current;
      const loss = trainSteps(current, data, STEPS_PER_FRAME, LEARNING_RATE);
      const history = lossHistoryRef.current;
      if (current.step % 100 === 0) history.push(loss);

      let status = "training";
      if (loss < FIT_LOSS) {
        status = "fit";
      } else if (current.step >= MAX_STEPS) {
        status = "limit";
      } else if (current.step >= 600 && current.step % 100 === 0 && history.length > 4) {
        const earlier = history[history.length - 5];
        if (earlier - loss < 0.002 && loss > 0.05) status = "stuck";
      }

      const grid = drawPlane();
      drawSurface();
      frame += 1;

      if (status !== "training") {
        publishStats(grid, status);
        setIsTraining(false);
        return;
      }
      if (frame % STATS_EVERY_FRAMES === 0) publishStats(grid, "training");
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isTraining, model, drawPlane, drawSurface, publishStats]);

  // Redraw for anything that changes the picture while training is stopped.
  useEffect(() => {
    if (isTraining) return;
    drawPlane();
    drawSurface();
  }, [isTraining, safeSelected, foldT, model, points, drawPlane, drawSurface]);

  // The sandbox has one fixed layout (SANDBOX_WIDTH x SANDBOX_HEIGHT) that is
  // scaled as a whole to fit the card, so card and fullscreen show the same
  // arrangement at different sizes. After a size change the canvases redraw
  // to stay sharp at the new scale.
  useEffect(() => {
    const viewport = viewportRef.current;
    const sandbox = sandboxRef.current;
    if (!viewport || !sandbox || typeof ResizeObserver === "undefined") return undefined;
    let frameId = 0;
    const observer = new ResizeObserver(() => {
      const scale = Math.min(
        viewport.clientWidth / SANDBOX_WIDTH,
        viewport.clientHeight / SANDBOX_HEIGHT
      );
      // Set on the viewport so the sandbox and the corner map share it.
      viewport.style.setProperty("--fold-scale", String(Math.max(scale, 0.01)));
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        drawPlane();
        drawSurface();
      });
    });
    observer.observe(viewport);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [drawPlane, drawSurface]);

  useEffect(
    () => () => {
      cancelAnimationFrame(foldAnimationRef.current);
      window.clearTimeout(tipTimerRef.current);
    },
    []
  );

  // Any change of setup retrains from fresh weights on its own. Clicking the
  // option that's already selected reruns the same setup with new weights.
  const rerun = () => setSeed((current) => current + 1);

  const animateFold = () => {
    cancelAnimationFrame(foldAnimationRef.current);
    const from = foldT;
    const to = foldT > 0.5 ? 0 : 1;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / FOLD_ANIMATION_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      setFoldT(from + (to - from) * eased);
      if (progress < 1) foldAnimationRef.current = requestAnimationFrame(step);
    };
    foldAnimationRef.current = requestAnimationFrame(step);
  };

  // ── Tooltips: one shared tooltip, shown a beat after the pointer settles on
  //    anything with a data-tip, and right away on keyboard focus. ──

  const hideTip = () => {
    window.clearTimeout(tipTimerRef.current);
    tipPointerRef.current.id = null;
    setTip(null);
  };

  // A visible tooltip goes away as soon as anything shifts the layout under it.
  useEffect(() => {
    if (!tip) return undefined;
    const dismiss = () => {
      window.clearTimeout(tipTimerRef.current);
      tipPointerRef.current.id = null;
      setTip(null);
    };
    window.addEventListener("keydown", dismiss);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [tip]);

  const handleTipPointerMove = (event) => {
    if (event.pointerType === "touch") return;
    if (dragRef.current) {
      hideTip();
      return;
    }
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    let id = target ? target.getAttribute("data-tip") : null;
    // The 3D view's canvas is larger than the sheet drawn on it; only the sheet
    // itself shows the tooltip.
    if (id === "surface") {
      const [x, y] = toCanvasLayoutPoint(target, event.clientX, event.clientY);
      if (!surfaceHitRef.current?.isOverSheet(x, y)) id = null;
    }
    const pointer = tipPointerRef.current;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (id !== pointer.id) {
      window.clearTimeout(tipTimerRef.current);
      pointer.id = id;
      setTip(null);
      if (id) {
        tipTimerRef.current = window.setTimeout(() => {
          setTip({ id, x: pointer.x, y: pointer.y });
        }, TOOLTIP_DELAY_MS);
      }
      return;
    }
    if (id) {
      setTip((visible) => (visible ? { ...visible, x: pointer.x, y: pointer.y } : visible));
    }
  };

  const handleTipFocus = (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    if (!target || !event.target.matches(":focus-visible")) return;
    const rect = target.getBoundingClientRect();
    window.clearTimeout(tipTimerRef.current);
    tipPointerRef.current.id = target.getAttribute("data-tip");
    setTip({ id: tipPointerRef.current.id, x: rect.left, y: rect.bottom });
  };

  // The 3D view's canvas is larger than the sheet drawn on it. Dragging,
  // double-clicking and the grab cursor only apply on the sheet itself.
  const isOnSheet = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return Boolean(surfaceHitRef.current?.isOverSheet(x, y));
  };

  const handleSurfacePointerDown = (event) => {
    hideTip();
    if (!isOnSheet(event)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.cursor = "grabbing";
    dragRef.current = { x: event.clientX, y: event.clientY, ...viewRef.current };
  };

  const handleSurfacePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) {
      event.currentTarget.style.cursor = isOnSheet(event) ? "grab" : "";
      return;
    }
    viewRef.current = {
      yaw: drag.yaw + (event.clientX - drag.x) * 0.01,
      elevation: Math.min(1.5, Math.max(0.12, drag.elevation + (event.clientY - drag.y) * 0.008)),
    };
    drawSurface();
  };

  const handleSurfacePointerUp = (event) => {
    dragRef.current = null;
    event.currentTarget.style.cursor = isOnSheet(event) ? "grab" : "";
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const isOutputSelected = safeSelected.layer === outputLayer;
  const activation = ACTIVATIONS[activationId];
  const neuronLabel = getNeuronLabel(safeSelected, outputLayer);
  // Only a hidden neuron with an activation has a fold to show.
  const canFold = !isOutputSelected && !activation.isLinear;
  const isSelectedOff = offNeurons.has(`${safeSelected.layer}:${safeSelected.index}`);

  const getTipContent = (id) => {
    const [kind, first, second] = id.split(":");
    switch (kind) {
      case "surface": {
        // Written for beginners: plain words, a sentence or two, like a
        // teacher pointing at the picture.
        const sheet =
          "Each spot on this sheet matches a spot in the square on the right, and its height is this neuron's value there.";
        let body;
        if (isOutputSelected) {
          body =
            "This sheet is the network's final answer. Each spot matches a spot in the square on the right: above zero means amber, below zero means plum, and the dark line is where it flips.";
        } else if (activation.isLinear) {
          body = `${sheet} With no activation nothing bends it, so it stays flat, and flat sheets stacked on flat sheets stay flat.`;
        } else if (isSelectedOff) {
          body = `${sheet} This neuron is below zero everywhere, so ${
            activationId === "leaky"
              ? "Leaky ReLU squashes the whole sheet almost flat"
              : "ReLU flattens the whole sheet"
          } and there's nothing to fold.`;
        } else if (activationId === "relu") {
          body = `${sheet} ReLU flattens everything below zero, folding the sheet along the cyan line.`;
        } else if (activationId === "leaky") {
          body = `${sheet} Leaky ReLU squashes everything below zero almost flat, bending the sheet along the cyan line.`;
        } else {
          body = `${sheet} ${activation.label} squeezes the sheet between a floor and a ceiling, so it curves gently instead of folding. The cyan line runs along the middle of the bend.`;
        }
        const gestures = canFold
          ? `\n\nYou can double-click to ${foldT > 0.5 ? "unfold" : "fold"} it, and drag to turn it around.`
          : "\n\nYou can drag to turn it around.";
        return { title: neuronLabel, body: `${body}${gestures}` };
      }
      case "arrow":
        return { body: "Each neuron's fold, left, reshapes the input space, right." };
      case "input-space": {
        let regions = "Counting regions…";
        if (stats.regions !== null) {
          regions = `${stats.regions.toLocaleString()} flat ${stats.regions === 1 ? "region" : "regions"}`;
        } else if (!activation.creases && !activation.isLinear) {
          regions = "Smooth, no flat regions";
        }
        const accuracy =
          stats.accuracy === null ? "" : ` · ${Math.round(stats.accuracy * 100)}% accuracy`;
        const lines = activation.isLinear
          ? "The thick line is the decision boundary."
          : "Thin lines are creases, the cyan line is the selected neuron's crease, and the thick line is the decision boundary.";
        return {
          title: getStatusText(stats, activationId),
          body: `${regions}${accuracy}. ${lines}`,
        };
      }
      case "data":
        return {
          title: DATASETS[first].label,
          body: `${DATASET_TIPS[first]}${first === datasetId ? RERUN_TIP : ""}`,
        };
      case "activation":
        return {
          title: ACTIVATIONS[first].label,
          body: `${ACTIVATION_TIPS[first]}${first === activationId ? RERUN_TIP : ""}`,
        };
      case "layers":
        return {
          title: "Layers",
          body: "Hidden layers. Each one folds the already-folded space again, so creases start to bend.",
        };
      case "neurons":
        return { title: "Neurons", body: "Neurons per layer. Each one adds a crease." };
      case "map":
        return {
          title: "Network",
          body: `Each line is a weight: green adds, red subtracts, and darker, thicker lines are stronger.${
            offNeurons.size > 0 ? " Faded neurons are off everywhere in the input space." : ""
          }\n\nYou can click a neuron to see it in the 3D view.`,
        };
      case "input":
        return { title: `Input x${first === "0" ? "₁" : "₂"}`, body: "One coordinate of a point." };
      case "node": {
        const layer = Number(first);
        const index = Number(second);
        const isPicked = safeSelected.layer === layer && safeSelected.index === index;
        const offNote = offNeurons.has(`${layer}:${index}`)
          ? `Off everywhere in the input space: its input stays below zero, so it has no crease and passes ${
              activationId === "leaky" ? "on only a tenth of it" : "nothing on"
            }.`
          : "";
        return {
          title: getNeuronLabel({ layer, index }, outputLayer),
          body: `${offNote}\n\n${
            isPicked ? "It's the one shown in the 3D view." : "You can click it to see it in the 3D view."
          }`,
        };
      }
      default:
        return null;
    }
  };

  // Layout (see README.md): the network map top left (the rope hangs top
  // right), the cause (one neuron's fold) left of its effect (the input
  // space), and every control in one centered bar along the bottom.
  return (
    <div
      className="fold-sandbox-viewport"
      ref={viewportRef}
      role="group"
      aria-label="Folding space sandbox"
      onPointerMove={handleTipPointerMove}
      onPointerLeave={hideTip}
      onPointerDown={hideTip}
      onFocus={handleTipFocus}
      onBlur={hideTip}
    >
      {/* Sits in the card's top-left corner, the same distance from the top
          and left edges, outside the centered sandbox layout. */}
      <div className="fold-sandbox-map">
        <NetworkDiagram
          model={model}
          selected={safeSelected}
          offNeurons={offNeurons}
          onSelect={setSelected}
        />
      </div>
    <div ref={sandboxRef} className="fold-sandbox">
      <div className="fold-sandbox-stage">
        <figure className="fold-sandbox-panel">
          <div className="fold-sandbox-canvas-shell is-surface">
            <canvas
              ref={surfaceCanvasRef}
              className="fold-sandbox-canvas is-draggable"
              role="img"
              aria-label={`3D view of ${neuronLabel}`}
              data-tip="surface"
              tabIndex={canFold ? 0 : undefined}
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerUp}
              onMouseDown={(event) => {
                // Keep a double-click on the sheet from also toggling fullscreen.
                if (event.detail >= 2 && isOnSheet(event)) event.stopPropagation();
              }}
              onDoubleClick={(event) => {
                if (!isOnSheet(event)) return;
                event.stopPropagation();
                if (canFold) animateFold();
              }}
              onKeyDown={(event) => {
                if (canFold && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  animateFold();
                }
              }}
            />
            <canvas ref={surfaceFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
          </div>
        </figure>

        <svg className="fold-sandbox-arrow" viewBox="0 0 40 14" data-tip="arrow" aria-hidden="true">
          <path d="M2 7 H36 M29 1.5 L37 7 L29 12.5" />
        </svg>

        <figure className="fold-sandbox-panel">
          <div className="fold-sandbox-canvas-shell">
            <canvas
              ref={planeCanvasRef}
              className="fold-sandbox-canvas"
              role="img"
              aria-label="Input space with the network's creases, decision boundary, and data points"
              data-tip="input-space"
            />
            <canvas ref={planeFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
          </div>
        </figure>
      </div>

      {/* Two groups: one row with dividers on wide cards, two centered rows
          (each keeping its dividers) on narrower ones. */}
      <div className="fold-sandbox-controls">
        <div className="fold-sandbox-control-group">
          <ChoiceGroup
            label="Data"
            tipPrefix="data"
            value={datasetId}
            onChange={setDatasetId}
            onReselect={rerun}
            options={DATASET_IDS.map((id) => ({ id, label: DATASETS[id].label }))}
          />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <ChoiceGroup
            label="Activation"
            tipPrefix="activation"
            value={activationId}
            onChange={setActivationId}
            onReselect={rerun}
            options={ACTIVATION_IDS.map((id) => ({
              id,
              label: ACTIVATION_SHORT_LABELS[id] ?? ACTIVATIONS[id].label,
            }))}
          />
        </div>
        <span className="fold-sandbox-divider is-between-groups" aria-hidden="true" />
        <div className="fold-sandbox-control-group">
          <Stepper label="Layers" tip="layers" value={depth} min={1} max={4} onChange={setDepth} />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <Stepper label="Neurons" tip="neurons" value={width} min={2} max={8} onChange={setWidth} />
        </div>
      </div>

      <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
    </div>
    </div>
  );
}

export default FoldingSandbox;
