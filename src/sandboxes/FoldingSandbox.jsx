import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  DATASETS,
  DATASET_IDS,
  LINE_DATASETS,
  LINE_DATASET_IDS,
  createModel,
  createRng,
  findOffNeurons,
  getAccuracy,
  trainSteps,
} from "./foldNet";
import { drawInputSpace, drawNeuronGraph, drawNeuronSurface, drawNumberLine } from "./foldRender";
import {
  AccuracyReadout,
  ChoiceGroup,
  MathLabel,
  NetworkDiagram,
  Stepper,
  Tooltip,
  crossfadeCanvas,
  getNeuronLabel,
  mapRectOnCanvas,
  neuronFormula,
  toCanvasLayoutPoint,
  useSandboxScale,
  useSandboxTooltip,
} from "./sandboxUI";
import {
  ACTIVATION_SHORT_LABELS,
  ACTIVATION_TIPS,
  DATASET_TIPS,
  HEIGHT_LABEL_EFFECTS,
  HEIGHT_LABEL_NAMES,
  LINE_ACTIVATION_TIPS,
  LINE_DATASET_TIPS,
  RERUN_TIP,
} from "./foldCopy";

const EXTENT = 1.2;
const STEPS_PER_FRAME = 2;
const LEARNING_RATE = 0.03;
const MAX_STEPS = 6000;
const FIT_LOSS = 0.01;
// While training, the map re-renders this often so its weight lines follow along.
const MAP_REFRESH_FRAMES = 6;
const FOLD_ANIMATION_MS = 1100;
// The sandbox's fixed layout size, in CSS pixels before scaling. Keep in sync
// with .fold-sandbox in FoldingSandbox.css.
const SANDBOX_WIDTH = 740;
const SANDBOX_HEIGHT = 540;


const ZERO_PLANE_FADE_MS = 420;

// Press and hold on the sheet: how long before the bird's-eye view, how far
// the pointer may drift first (more is a drag), and how long the turn takes.
const HOLD_MS = 320;
const HOLD_SLOP_PX = 5;
const VIEW_TURN_MS = 520;

// `space` is what the network's inputs are: "plane" (two inputs, x₁ and x₂:
// each neuron is a sheet over the grid) or "line" (one input, x₁: each neuron
// is a graph over the number line). Everything else works the same way.
function FoldingSandbox({ space = "plane" }) {
  const isLine = space === "line";
  const datasets = isLine ? LINE_DATASETS : DATASETS;
  const datasetIds = isLine ? LINE_DATASET_IDS : DATASET_IDS;
  const [datasetId, setDatasetId] = useState(isLine ? "middle" : "xor");
  const [activationId, setActivationId] = useState("relu");
  // The line starts with one layer, where each neuron's graph is one bend.
  const [depth, setDepth] = useState(isLine ? 1 : 2);
  const [width, setWidth] = useState(4);
  const [seed, setSeed] = useState(1);
  const [isTraining, setIsTraining] = useState(true);
  const [selected, setSelected] = useState({ layer: 0, index: 0 });
  const [foldT, setFoldT] = useState(1);
  // How solid each level's plane in the 3D view is, by value (0, and 1 or −1
  // where the activation has them): 0 = not shown, 1 = shown.
  const [planes, setPlanes] = useState({ 0: 0, 1: 0, "-1": 0 });
  // Bumped while training so the network map redraws with the new weights.
  const [, setTrainingFrame] = useState(0);
  // Training accuracy: the share of the points (the same ones it trains on)
  // the network currently puts in the right class. Null before it starts.
  const [accuracy, setAccuracy] = useState(null);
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
  // Press and hold on the sheet: the pending timer, and (while held) the view
  // to return to on release.
  const holdTimerRef = useRef(0);
  const heldFromRef = useRef(null);
  const viewAnimationRef = useRef(0);
  const foldAnimationRef = useRef(0);
  const planeAnimationsRef = useRef({});
  const lossHistoryRef = useRef([]);
  const surfaceHitRef = useRef(null);
  const mapRef = useRef(null);

  const points = useMemo(
    () => datasets[datasetId].generate(createRng(7 + datasetIds.indexOf(datasetId))),
    [datasetId]
  );

  // Changing anything about the setup starts again from fresh weights.
  const model = useMemo(
    () => createModel({ depth, width, activation: activationId, seed, inputs: isLine ? 1 : 2 }),
    [depth, width, activationId, seed, points]
  );

  const outputLayer = model.layers.length - 1;
  const safeSelected =
    selected.layer <= outputLayer && selected.index < model.layers[selected.layer].fanOut
      ? selected
      : { layer: 0, index: 0 };

  const latestRef = useRef({});
  latestRef.current = { model, points, selected: safeSelected, foldT, planes };

  const drawSurface = useCallback(() => {
    const canvas = surfaceCanvasRef.current;
    if (!canvas) return;
    const latest = latestRef.current;
    if (isLine) {
      surfaceHitRef.current = drawNeuronGraph(canvas, {
        model: latest.model,
        points: latest.points,
        extent: EXTENT,
        selected: latest.selected,
        foldT: latest.foldT,
        // The graph is exactly as wide as the number line beside it.
        plotSize: planeCanvasRef.current ? planeCanvasRef.current.offsetWidth : undefined,
      });
      return;
    }
    surfaceHitRef.current = drawNeuronSurface(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      foldT: latest.foldT,
      yaw: viewRef.current.yaw,
      elevation: viewRef.current.elevation,
      planes: latest.planes,
      // The sheet is drawn exactly as big as the input square beside it.
      unitScale: planeCanvasRef.current ? planeCanvasRef.current.offsetWidth / 2 : undefined,
      // Where the network map sits over this canvas, so labels keep clear of it.
      keepClear: mapRef.current ? mapRectOnCanvas(mapRef.current, canvas) : null,
    });
  }, []);

  const drawPlane = useCallback(() => {
    const canvas = planeCanvasRef.current;
    if (!canvas) return null;
    if (!fieldCanvasRef.current) fieldCanvasRef.current = document.createElement("canvas");
    const latest = latestRef.current;
    const grid = (isLine ? drawNumberLine : drawInputSpace)(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      fieldCanvas: fieldCanvasRef.current,
    });
    setOffKey(findOffNeurons(latest.model, grid).join(","));
    return grid;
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
    setAccuracy(null);
    setIsTraining(true);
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

      drawPlane();
      drawSurface();
      frame += 1;

      if (status !== "training") {
        setTrainingFrame((count) => count + 1);
        setAccuracy(getAccuracy(current, data));
        setIsTraining(false);
        return;
      }
      if (frame % MAP_REFRESH_FRAMES === 0) {
        setTrainingFrame((count) => count + 1);
        setAccuracy(getAccuracy(current, data));
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isTraining, model, drawPlane, drawSurface]);

  // The 3D view's axis labels use KaTeX's fonts, which load on demand: load
  // them, then redraw so the labels never stay in a fallback font.
  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return undefined;
    let isCurrent = true;
    Promise.all([
      document.fonts.load("italic 15px KaTeX_Math"),
      document.fonts.load("15px KaTeX_Main"),
    ]).then(() => {
      if (isCurrent) drawSurface();
    });
    return () => {
      isCurrent = false;
    };
  }, [drawSurface]);

  // Redraw for anything that changes the picture while training is stopped.
  useEffect(() => {
    if (isTraining) return;
    drawPlane();
    drawSurface();
  }, [isTraining, safeSelected, foldT, planes, model, points, drawPlane, drawSurface]);

  // One fixed layout, scaled as a whole to fit the card; both views redraw
  // after a size change to stay sharp.
  useSandboxScale(viewportRef, SANDBOX_WIDTH, SANDBOX_HEIGHT, () => {
    drawPlane();
    drawSurface();
  });

  useEffect(
    () => () => {
      cancelAnimationFrame(foldAnimationRef.current);
      Object.values(planeAnimationsRef.current).forEach(cancelAnimationFrame);
      cancelAnimationFrame(viewAnimationRef.current);
      window.clearTimeout(holdTimerRef.current);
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

  // Double-clicking a level's label in the 3D view (the 0, or a 1 or −1)
  // fades that level's plane in or out.
  const togglePlane = (value) => {
    if (isLine) return;
    const key = String(value);
    cancelAnimationFrame(planeAnimationsRef.current[key]);
    const from = planes[key] ?? 0;
    const to = from > 0.5 ? 0 : 1;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / ZERO_PLANE_FADE_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      setPlanes((current) => ({ ...current, [key]: from + (to - from) * eased }));
      if (progress < 1) planeAnimationsRef.current[key] = requestAnimationFrame(step);
    };
    planeAnimationsRef.current[key] = requestAnimationFrame(step);
  };

  // ── Tooltips ──
  // The 3D view's canvas is larger than the sheet drawn on it, so over it
  // only the sheet itself and its labels show a tooltip.
  const resolveTip = (id, target, event) => {
    if (id !== "surface") return id;
    const [x, y] = toCanvasLayoutPoint(target, event.clientX, event.clientY);
    const hit = surfaceHitRef.current;
    const level = hit?.levelLabelAt(x, y);
    if (level !== null && level !== undefined) return `level:${level}`;
    if (hit?.isOverHeightLabel(x, y)) return "height";
    if (hit?.inputLabelAt(x, y) != null) return `input:${hit.inputLabelAt(x, y)}`;
    return hit?.isOverSheet(x, y) ? id : null;
  };
  const { tip, hideTip, tipHandlers } = useSandboxTooltip({
    resolveId: resolveTip,
    isBusy: () => Boolean(dragRef.current),
  });

  // The 3D view's canvas is larger than the sheet drawn on it. Dragging to
  // turn it (and pressing and holding for the bird's-eye view) works anywhere
  // in the view; double-clicking to fold and the sheet's tooltip only apply on
  // the sheet itself.
  const isOnSheet = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return Boolean(surfaceHitRef.current?.isOverSheet(x, y));
  };
  // The level label (0, 1 or −1) under the pointer, or null.
  const levelAt = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return surfaceHitRef.current?.levelLabelAt(x, y) ?? null;
  };
  const surfaceCursor = (event) => {
    return levelAt(event) !== null ? "pointer" : "grab";
  };

  // Turns the camera smoothly to a view.
  const animateViewTo = (target) => {
    cancelAnimationFrame(viewAnimationRef.current);
    const from = { ...viewRef.current };
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / VIEW_TURN_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      viewRef.current = {
        yaw: from.yaw + (target.yaw - from.yaw) * eased,
        elevation: from.elevation + (target.elevation - from.elevation) * eased,
      };
      drawSurface();
      if (progress < 1) viewAnimationRef.current = requestAnimationFrame(step);
    };
    viewAnimationRef.current = requestAnimationFrame(step);
  };

  // Pressing and holding the sheet (without dragging) turns it to a bird's-eye
  // view lined up with the square on the right: looking straight down, x₁ to
  // the right and x₂ up. Letting go turns it back.
  const showBirdsEye = () => {
    holdTimerRef.current = 0;
    heldFromRef.current = { ...viewRef.current };
    const turns = Math.round(viewRef.current.yaw / (2 * Math.PI));
    animateViewTo({ yaw: turns * 2 * Math.PI, elevation: Math.PI / 2 });
  };

  const handleSurfacePointerDown = (event) => {
    hideTip();
    if (isLine) return;
    cancelAnimationFrame(viewAnimationRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.cursor = "grabbing";
    dragRef.current = { x: event.clientX, y: event.clientY, ...viewRef.current };
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(showBirdsEye, HOLD_MS);
  };

  const handleSurfacePointerMove = (event) => {
    if (isLine) return;
    const drag = dragRef.current;
    if (!drag) {
      event.currentTarget.style.cursor = surfaceCursor(event);
      return;
    }
    // While held in the bird's-eye view, the sheet stays put.
    if (heldFromRef.current) return;
    // Moving before the hold kicks in makes it a drag instead.
    if (holdTimerRef.current) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < HOLD_SLOP_PX) return;
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = 0;
    }
    viewRef.current = {
      yaw: drag.yaw + (event.clientX - drag.x) * 0.01,
      elevation: Math.min(1.5, Math.max(0.12, drag.elevation + (event.clientY - drag.y) * 0.008)),
    };
    drawSurface();
  };

  const handleSurfacePointerUp = (event) => {
    if (isLine) return;
    dragRef.current = null;
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = 0;
    if (heldFromRef.current) {
      animateViewTo(heldFromRef.current);
      heldFromRef.current = null;
    }
    event.currentTarget.style.cursor = surfaceCursor(event);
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

  // The graph's tooltip in the one-input sandbox: what you're looking at, what
  // the activation does to it, and what you can do.
  const lineGraphTip = () => {
    const graph =
      "Each spot on this graph lines up with a spot on the number line on the right, and its height is this neuron's value there.";
    let body;
    if (isOutputSelected) {
      body =
        "This graph is the network's final answer. Where it's above zero, the network says {Class 1}, and where it's below zero, it says {Class 2}. The dark lines mark where the answer switches.";
    } else if (activation.isLinear) {
      body = `${graph} Without an activation function, nothing bends the line, so it stays straight. A straight line can only cross zero once, so the network can only split the number line in one place.`;
    } else if (!surfaceHitRef.current?.hasCrease && !isSelectedOff) {
      // Its bend is off past the end of the number line.
      body = `${graph} This neuron's line stays ${
        surfaceHitRef.current?.side < 0 ? "below" : "above"
      } zero all along the number line, so the place where ${activation.label} bends it is out past the end.`;
    } else if (isSelectedOff) {
      body = `${graph} Everything feeding into this neuron adds up to a negative number everywhere on the number line, so ${
        activationId === "leaky"
          ? "Leaky ReLU makes the whole line much shallower"
          : "ReLU flattens the whole line"
      }. That means there's no bend here.`;
    } else if (activationId === "relu") {
      body = `${graph} ReLU flattens everything below zero, so the line bends where it crosses zero, at the cyan line.`;
    } else if (activationId === "leaky") {
      body = `${graph} Leaky ReLU makes everything below zero much shallower, so the line bends where it crosses zero, at the cyan line.`;
    } else if (activationId === "gelu" || activationId === "silu") {
      body = `${graph} ${activation.label} smoothly flattens everything below zero, so the line curves around the cyan line instead of bending sharply.`;
    } else {
      body = `${graph} ${activation.label} squeezes the line between a floor and a ceiling, so it curves smoothly around the cyan line instead of bending sharply.`;
    }
    const gesture = canFold ? `\n\nYou can double-click to ${foldT > 0.5 ? "unfold" : "fold"} it.` : "";
    return `${body}${gesture}`;
  };

  // What the two views are called: the neuron's view and the input space.
  const view = isLine ? "graph" : "sheet";
  const inputSpace = isLine ? "number line" : "grid";
  const everywhere = isLine ? "everywhere on the number line" : "at every spot on the grid";
  const datasetTips = isLine ? LINE_DATASET_TIPS : DATASET_TIPS;
  const activationTips = isLine ? LINE_ACTIVATION_TIPS : ACTIVATION_TIPS;

  const getTipContent = (id) => {
    const [kind, first, second] = id.split(":");
    switch (kind) {
      case "surface": {
        if (isLine) return { title: neuronLabel, body: lineGraphTip() };
        const sheet =
          "Each spot on this sheet matches a spot on the grid on the right, and its height is this neuron's value there.";
        let body;
        if (isOutputSelected) {
          body =
            "This sheet is the network's final answer. Where it's above zero, the network says {Class 1}, and where it's below zero, it says {Class 2}. The dark line is where the answer switches.";
        } else if (activation.isLinear) {
          body = `${sheet} Without an activation function, there's no crease along the sheet, so there's no way to separate points. Thus, our final sheet will also be flat.`;
        } else if (!surfaceHitRef.current?.hasCrease && !isSelectedOff) {
          // Its crease is off past the edge of the grid.
          body = `${sheet} This neuron's sheet stays ${
            surfaceHitRef.current?.side < 0 ? "below" : "above"
          } zero over the whole grid, so the place where ${activation.label} folds it is out past the edge.`;
        } else if (isSelectedOff) {
          body = `${sheet} Everything feeding into this neuron adds up to a negative number at every spot on the grid, so ${
            activationId === "leaky"
              ? "Leaky ReLU makes the whole sheet much shallower"
              : "ReLU flattens the whole sheet"
          }. That means there's nothing to fold here.`;
        } else if (activationId === "relu") {
          body = `${sheet} ReLU flattens everything below zero, so the sheet folds along the cyan line.`;
        } else if (activationId === "leaky") {
          body = `${sheet} Leaky ReLU makes everything below zero much shallower, so the sheet bends along the cyan line.`;
        } else if (activationId === "gelu" || activationId === "silu") {
          body = `${sheet} ${activation.label} smoothly flattens everything below zero, so the sheet bends around the cyan line with a rounded fold instead of a sharp crease.`;
        } else {
          body = `${sheet} ${activation.label} squeezes the sheet between a floor and a ceiling, so instead of a sharp fold, it bends smoothly around the cyan line.`;
        }
        const gestures = canFold
          ? `\n\nYou can double-click to ${foldT > 0.5 ? "unfold" : "fold"} it, drag to turn it around, or press and hold to see it from above, lined up with the grid.`
          : "\n\nYou can drag to turn it around, or press and hold to see it from above, lined up with the grid.";
        return { title: neuronLabel, body: `${body}${gestures}` };
      }
      case "height": {
        if (isOutputSelected) {
          return {
            title: "Height",
            body: "The height is $z$, the output neuron's score at each spot. Where it's above zero, $\\hat{y} = \\sigma(z)$ is over one half, so the network says {Class 1}. Where it's below zero, it says {Class 2}.",
          };
        }
        const layer = model.layers[safeSelected.layer];
        const formula = neuronFormula(model, safeSelected.layer, safeSelected.index);
        // The equation gets its own centered line, like a displayed equation in
        // LaTeX, with its punctuation inside.
        const z =
          safeSelected.layer === 0
            ? `$z$ is everything feeding into this neuron, added up. For this neuron, that's $$${formula}.$$`
            : `$z$ is everything feeding into this neuron, added up. For this neuron, that's $$${formula},$$ where $h_1$ to $h_{${layer.fanIn}}$ are what Layer ${safeSelected.layer}'s neurons pass on.`;
        if (activation.isLinear) {
          return {
            title: "Height",
            body: `${z}\n\nWithout an activation function, nothing changes $z$, so what you see on the ${view} is $z$ itself.`,
          };
        }
        const name = HEIGHT_LABEL_NAMES[activationId];
        return {
          title: "Height",
          // Says what the sheet is showing right now: folded, the activation's
          // output; unfolded, z itself.
          body:
            foldT > 0.5
              ? `${z}\n\nWhat you see on the ${view} is $${name}(z)$, which is ${HEIGHT_LABEL_EFFECTS[activationId]}.`
              : `${z}\n\nWhat you see on the ${view} is $z$ itself, before ${activation.label}.`,
        };
      }
      case "level": {
        const value = Number(first);
        const action = (planes[first] ?? 0) > 0.5 ? "hide" : "show";
        if (value === 0) {
          const toggle = isLine
            ? ""
            : `\n\nYou can double-click the 0 to ${action} the zero level as a flat plane.`;
          return {
            title: "Zero",
            body: `This is the zero level. Wherever the ${view} is above it, the value is positive, and wherever it's below, the value is negative.${toggle}`,
          };
        }
        const label = value < 0 ? "−1" : "1";
        const range = activationId === "tanh" ? "between −1 and 1" : "between 0 and 1";
        const limit =
          value < 0
            ? `${activation.label} never goes below it`
            : `${activation.label} never goes past it`;
        return {
          title: value < 0 ? "Minus one" : "One",
          body: `This is where the height is ${label}. ${limit}, so the whole folded ${view} stays ${range}.${
            isLine ? "" : `\n\nYou can double-click the ${label} to ${action} this level as a flat plane.`
          }`,
        };
      }
      case "input-space": {
        if (isLine) {
          const cuts = activation.isLinear
            ? "The dark line is where the network switches from {Class 1} to {Class 2}. Without an activation function, it can only switch once."
            : `The dark lines are where the network switches between {Class 1} and {Class 2}. The thin dashed lines are where its neurons bend${
                isOutputSelected ? "." : ", and the cyan one belongs to the neuron you picked."
              }`;
          return {
            body: `Each dot is a point, placed by its one input number. The network shades every spot on the line by the class it would guess there, so you can see its answer everywhere, not just at the dots.\n\n${cuts}`,
          };
        }
        const lines = activation.isLinear
          ? "The dark line is where the network switches from {Class 1} to {Class 2}. Without an activation function, it can only ever be a straight line."
          : `The dark line is where the network switches from {Class 1} to {Class 2}. The thin dashed lines are the creases its folds leave behind${
              isOutputSelected ? "." : ", and the cyan one belongs to the neuron you picked."
            }`;
        return {
          body: `Each dot is a point, placed by its two input numbers. The network shades every spot by the class it would guess there, so you can see its answer everywhere, not just at the dots.\n\n${lines}`,
        };
      }
      case "data":
        return {
          title: datasets[first].label,
          body: `${datasetTips[first]}${first === datasetId ? RERUN_TIP : ""}`,
        };
      case "activation":
        return {
          title: ACTIVATIONS[first].label,
          body: `${activationTips[first]}${first === activationId ? RERUN_TIP : ""}`,
        };
      case "layers":
        return {
          title: "Layers",
          body: isLine
            ? "How many layers of neurons sit between the input and the answer. Each layer bends what the layer before it already bent, so more layers can make more complicated shapes."
            : "How many layers of neurons sit between the input and the answer. Each layer folds what the layer before it already folded, so more layers can make more complicated shapes.",
        };
      case "neurons":
        return {
          title: "Neurons",
          body: isLine
            ? "How many neurons each layer has. Each neuron adds one more bend, so more neurons give the network more ways to bend its answer."
            : "How many neurons each layer has. Each neuron adds one more crease, so more neurons give the network more ways to fold.",
        };
      case "accuracy":
        return {
          title: "Training accuracy",
          body: "This is how many of the points the network currently puts in the right class. They're the same points it's learning from, so this is its training accuracy. It climbs as the network trains.",
        };
      case "map":
        return {
          title: "Network",
          body: `Each line is a {weight}. Green ones add to the next neuron and red ones subtract from it, and darker, thicker lines count for more.${
            offNeurons.size > 0
              ? ` Faded neurons add up to a negative number ${everywhere}, so they're turned off and pass nothing on.`
              : ""
          }\n\nYou can click a neuron to see its ${view} on the left.`,
        };
      // The map's input squares and both views' x₁ and x₂ labels.
      case "input": {
        if (isLine) {
          return {
            title: "Input x₁",
            body: "$x_1$ is your input neuron's value. Here, each point's input is where it sits on the number line, so $x_1$ is how far left or right the point is.",
          };
        }
        const n = first === "0" ? 1 : 2;
        return {
          title: `Input x${n === 1 ? "₁" : "₂"}`,
          body: `$x_${n}$ is your ${n === 1 ? "first" : "second"} input neuron's value. Here, we use each point's coordinates as its inputs, so $x_${n}$ is how far ${
            n === 1 ? "left or right" : "up or down"
          } the point sits on the grid.`,
        };
      }
      case "node": {
        const layer = Number(first);
        const index = Number(second);
        const isPicked = safeSelected.layer === layer && safeSelected.index === index;
        const offNote = offNeurons.has(`${layer}:${index}`)
          ? `\n\nEverything feeding into this neuron adds up to a negative number ${everywhere}. ${
              activationId === "leaky"
                ? "Leaky ReLU shrinks negative numbers to a tenth, so it's almost off everywhere. That means it has no crease and passes on only a little."
                : "ReLU turns negative numbers into zero, so it's off everywhere. That means it has no crease, passes nothing on, and gets nothing to learn from, so it stays off."
            }`
          : "";
        const sum = neuronFormula(model, layer, index).replace(/^z = /, "");
        const fanIn = model.layers[layer].fanIn;
        const action = isPicked
          ? `Its ${view} is the one on the left.`
          : `You can click it to see its ${view} on the left.`;
        if (layer === outputLayer) {
          const instead = activation.isLinear ? "It then" : `Instead of ${activation.label}, it then`;
          return {
            title: "Output",
            body: `The output neuron adds up what the last layer passes on, each times its {weight}, plus a {bias}, the same way the other neurons do. For this network, that's $$z = ${sum},$$ where $h_1$ to $h_{${fanIn}}$ are what Layer ${layer}'s neurons pass on.\n\n${instead} uses sigmoid to squeeze $z$ between 0 and 1: $$\\hat{y} = \\sigma(z) = \\frac{1}{1 + e^{-z}}.$$ That's how likely the network thinks the point is {Class 1}. Sigmoid fits because there are two classes. With more, networks use softmax instead, which turns one score per class into chances that add up to 1.\n\n${action}`,
          };
        }
        const inputs =
          layer === 0 ? "" : ` Here, $h_1$ to $h_{${fanIn}}$ are what Layer ${layer}'s neurons pass on.`;
        const formula = activation.isLinear
          ? `$$${sum}.$$`
          : `$$${HEIGHT_LABEL_NAMES[activationId]}(${sum}).$$`;
        const what = activation.isLinear
          ? "This neuron adds up everything feeding into it, each times its {weight}, plus a {bias}. Here's what that looks like:"
          : `This neuron adds up everything feeding into it, each times its {weight}, plus a {bias}, and then passes the total through ${activation.label}. Here's what that looks like:`;
        return {
          title: getNeuronLabel({ layer, index }, outputLayer),
          body: `${what} ${formula}${inputs}${offNote}\n\n${action}`,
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
      aria-label={isLine ? "Folding line sandbox" : "Folding space sandbox"}
      {...tipHandlers}
    >
      {/* Sits in the card's top-left corner, the same distance from the top
          and left edges, outside the centered sandbox layout. */}
      <div ref={mapRef} className="fold-sandbox-map">
        <NetworkDiagram
          model={model}
          selected={safeSelected}
          offNeurons={offNeurons}
          onSelect={setSelected}
        />
      </div>
    <div ref={sandboxRef} className="fold-sandbox">
      <div className={`fold-sandbox-stage${isLine ? " is-line" : ""}`}>
        <figure className="fold-sandbox-panel is-surface">
          <div className="fold-sandbox-canvas-shell is-surface">
            <canvas
              ref={surfaceCanvasRef}
              className={`fold-sandbox-canvas${isLine ? "" : " is-draggable"}`}
              role="img"
              aria-label={isLine ? `Graph of ${neuronLabel}` : `3D view of ${neuronLabel}`}
              data-tip="surface"
              tabIndex={canFold ? 0 : undefined}
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerUp}
              onContextMenu={(event) => event.preventDefault()}
              onMouseDown={(event) => {
                // Keep a double-click on the sheet or a level label from also
                // toggling fullscreen.
                if (event.detail >= 2 && (isOnSheet(event) || levelAt(event) !== null)) {
                  event.stopPropagation();
                }
              }}
              onDoubleClick={(event) => {
                const level = levelAt(event);
                if (level !== null) {
                  event.stopPropagation();
                  togglePlane(level);
                  return;
                }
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

        <figure className="fold-sandbox-panel">
          <div className={`fold-sandbox-canvas-shell${isLine ? " is-line" : ""}`}>
            <canvas
              ref={planeCanvasRef}
              className="fold-sandbox-canvas"
              role="img"
              aria-label={
                isLine
                  ? "Number line with the network's bends, where its answer switches, and the data points"
                  : "Input space with the network's creases, decision boundary, and data points"
              }
              data-tip="input-space"
            />
            <canvas ref={planeFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
            {/* Axis labels, each with an arrow pointing the way it grows. */}
            <AccuracyReadout value={accuracy} />
            <span className="fold-sandbox-axis is-x1" aria-hidden="true" data-tip="input:0">
              <MathLabel base="x" sub="1" />
              <svg viewBox="0 0 28 10">
                <path d="M1 5 H26 M21.5 1.5 L26 5 L21.5 8.5" />
              </svg>
            </span>
            {isLine ? null : (
              <span className="fold-sandbox-axis is-x2" aria-hidden="true" data-tip="input:1">
                <svg viewBox="0 0 10 28">
                  <path d="M5 27 V2 M1.5 6.5 L5 2 L8.5 6.5" />
                </svg>
                <MathLabel base="x" sub="2" />
              </span>
            )}
          </div>
        </figure>
      </div>

      {/* Two groups: one row with dividers on wide cards, two centered rows
          (each keeping its dividers) on narrower ones. */}
      <div className="fold-sandbox-controls">
        <div className="fold-sandbox-control-group">
          <ChoiceGroup
            label="Distribution types"
            tipPrefix="data"
            value={datasetId}
            onChange={setDatasetId}
            onReselect={rerun}
            options={datasetIds.map((id) => ({ id, label: datasets[id].label }))}
          />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <ChoiceGroup
            label="Activation functions"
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

// Hands-On 1: the same sandbox with one input, so each neuron is a line
// that its activation bends, over a number line.
export function FoldingLineSandbox() {
  return <FoldingSandbox space="line" />;
}

export { NetworkDiagram };
export default FoldingSandbox;
