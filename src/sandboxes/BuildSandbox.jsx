"use client";

// Build-it-yourself: the number line and graph of Hands-On 1, but nothing
// trains. The learner bends the network's answer by hand: pressing on the
// graph and dragging adds a neuron that bends it there, so the graph follows
// the pointer. Stacking bends until the graph is above zero at every Class 1
// point and below it at every Class 2 point makes a classifier that gets them
// all right. Layout and rules follow README.md, like Folding Space.

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  LINE_DATASETS,
  LINE_DATASET_IDS,
  MAX_PIECES,
  buildModel,
  builtValue,
  createRng,
  retargetPieces,
  getAccuracy,
} from "./foldNet";
import { drawNeuronGraph, drawNumberLine } from "./foldRender";
import {
  AccuracyReadout,
  ChoiceGroup,
  MathLabel,
  NetworkDiagram,
  Tooltip,
  crossfadeCanvas,
  neuronFormula,
  toCanvasLayoutPoint,
  useSandboxScale,
  useSandboxTooltip,
} from "./sandboxUI";
import { ACTIVATION_SHORT_LABELS, HEIGHT_LABEL_NAMES, LINE_ACTIVATION_TIPS } from "./foldCopy";

const EXTENT = 1.2;
// The same fixed layout as the other Folding Space sandboxes.
const SANDBOX_WIDTH = 740;
const SANDBOX_HEIGHT = 540;
// The graph shows heights from −GRAPH_RANGE to GRAPH_RANGE and never
// rescales, so it stays put under the pointer while you bend it.
const GRAPH_RANGE = 1;
// The shortest drag that makes a bend (in x₁), so a click doesn't.
const MIN_SPAN = 0.05;

const BUILD_DATASET_TIPS = {
  split:
    "{Class 1} is on the left and {Class 2} is on the right, so the graph only has to cross zero once, between them.",
  middle:
    "{Class 1} sits in the middle with {Class 2} on both sides, so the graph has to be above zero in the middle and below zero on both sides.",
  stripes:
    "{Class 1} and {Class 2} take turns along the line, so the graph has to cross zero again and again.",
};

const START_OVER_TIP = "\n\nYou can click it again to start over.";

// What one bend looks like, by activation: the shape its neuron gives it.
const PIECE_SHAPES = {
  none: "Without an activation function, this neuron is a straight line, so adding it tilts the whole graph around the dashed line.",
  relu: "ReLU keeps this neuron flat on one side of the dashed line and lets it ramp on the other, so adding it bends the graph right there.",
  leaky:
    "Leaky ReLU keeps this neuron shallow on one side of the dashed line and lets it ramp on the other, so adding it bends the graph right there.",
  tanh: "Tanh turns this neuron into a smooth step centered on the dashed line, so adding it lifts one side of the graph and lowers the other.",
  sigmoid:
    "Sigmoid turns this neuron into a smooth step centered on the dashed line, so adding it lifts one side of the graph and lowers the other.",
  gelu: "GELU turns this neuron into a smooth ramp that starts at the dashed line, so adding it bends the graph there with a rounded corner.",
  silu: "SiLU turns this neuron into a smooth ramp that starts at the dashed line, so adding it bends the graph there with a rounded corner.",
};

const OUTPUT = { layer: 1, index: 0 };

function BuildSandbox() {
  const [datasetId, setDatasetId] = useState("middle");
  const [activationId, setActivationId] = useState("relu");
  // Each bend: where it is (at), where its drag ended (to), and how much its
  // neuron has added to the graph there (rise).
  const [pieces, setPieces] = useState([]);
  // The bend picked out in cyan: the one under the pointer, else the last
  // one touched (or picked on the map).
  const [picked, setPicked] = useState(null);
  const [hovered, setHovered] = useState(null);

  const graphCanvasRef = useRef(null);
  const lineCanvasRef = useRef(null);
  const graphFadeRef = useRef(null);
  const lineFadeRef = useRef(null);
  const fieldCanvasRef = useRef(null);
  const viewportRef = useRef(null);
  const graphHitRef = useRef(null);
  // The drag in progress: making a new bend, moving one, or reshaping one.
  const dragRef = useRef(null);

  const points = useMemo(
    () => LINE_DATASETS[datasetId].generate(createRng(7 + LINE_DATASET_IDS.indexOf(datasetId))),
    [datasetId]
  );
  const model = useMemo(() => buildModel(pieces, activationId), [pieces, activationId]);
  const accuracy = useMemo(() => getAccuracy(model, points), [model, points]);
  const active = hovered ?? (picked !== null && picked < pieces.length ? picked : null);

  const latestRef = useRef({});
  latestRef.current = { model, points, pieces, active };

  const draw = () => {
    const latest = latestRef.current;
    const graph = graphCanvasRef.current;
    const line = lineCanvasRef.current;
    if (!graph || !line) return;
    if (!fieldCanvasRef.current) fieldCanvasRef.current = document.createElement("canvas");
    graphHitRef.current = drawNeuronGraph(graph, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: OUTPUT,
      foldT: 1,
      plotSize: line.offsetWidth,
      range: GRAPH_RANGE,
      activePiece: latest.active,
      tips: latest.pieces.map((piece) => piece.to),
    });
    drawNumberLine(line, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.active === null ? OUTPUT : { layer: 0, index: latest.active },
      fieldCanvas: fieldCanvasRef.current,
    });
  };

  useEffect(draw, [model, points, active]);
  useSandboxScale(viewportRef, SANDBOX_WIDTH, SANDBOX_HEIGHT, draw);

  // Changes that swap the whole picture crossfade from the old one.
  const crossfade = () => {
    crossfadeCanvas(graphCanvasRef.current, graphFadeRef.current);
    crossfadeCanvas(lineCanvasRef.current, lineFadeRef.current);
  };

  const startOver = () => {
    crossfade();
    setPieces([]);
    setPicked(null);
    setHovered(null);
  };

  const changeDataset = (id) => {
    startOver();
    setDatasetId(id);
  };

  // Your bends take the new activation's shape, still passing through every
  // dot you placed.
  const changeActivation = (id) => {
    crossfade();
    setPieces((current) => retargetPieces(current, activationId, id));
    setActivationId(id);
  };

  const removePiece = (index) => {
    crossfade();
    setPieces((current) => current.filter((_, k) => k !== index));
    setPicked(null);
    setHovered(null);
  };

  // Delete or Backspace takes away the bend picked out in cyan (clicked on
  // the graph or on the map), unless you're typing somewhere.
  const removeActiveRef = useRef(null);
  removeActiveRef.current = () => {
    if (active === null || dragRef.current) return false;
    removePiece(active);
    return true;
  };
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }
      if (removeActiveRef.current?.()) event.preventDefault();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ── Tooltips ──
  // Over the graph, a tooltip only shows on the plot and its labels, and a
  // bend's own tooltip over its dashed line or dot.
  const resolveTip = (id, target, event) => {
    if (id !== "surface") return id;
    const [x, y] = toCanvasLayoutPoint(target, event.clientX, event.clientY);
    const hit = graphHitRef.current;
    if (!hit) return null;
    if (hit.isOverTip(x, y)) return `piece:${active}`;
    const bend = hit.bendAt(x, y);
    if (bend !== null) return `piece:${bend}`;
    if (hit.levelLabelAt(x, y) !== null) return "level:0";
    if (hit.isOverHeightLabel(x, y)) return "height";
    if (hit.inputLabelAt(x, y) != null) return "input:0";
    return hit.isOverSheet(x, y) ? id : null;
  };
  const { tip, hideTip, tipHandlers } = useSandboxTooltip({
    resolveId: resolveTip,
    isBusy: () => Boolean(dragRef.current),
  });

  // ── Bending the graph by hand ──

  const pointerValue = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return graphHitRef.current?.toValue(x, y) ?? [0, 0];
  };

  // Aims piece `index` at the pointer: its drag now ends at x, and the whole
  // graph passes through the pointer there.
  const aim = (list, index, x, height) => {
    const piece = list[index];
    let to = x;
    if (Math.abs(to - piece.at) < MIN_SPAN) to = piece.at + (to >= piece.at ? MIN_SPAN : -MIN_SPAN);
    const rise = height - builtValue(list, activationId, to, index);
    return list.map((other, k) => (k === index ? { ...other, to, rise } : other));
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0) return;
    hideTip();
    const canvas = event.currentTarget;
    const [cx, cy] = toCanvasLayoutPoint(canvas, event.clientX, event.clientY);
    const hit = graphHitRef.current;
    if (!hit) return;
    const [x] = hit.toValue(cx, cy);
    if (active !== null && hit.isOverTip(cx, cy)) {
      dragRef.current = { kind: "aim", index: active };
    } else if (hit.bendAt(cx, cy) !== null) {
      const index = hit.bendAt(cx, cy);
      dragRef.current = { kind: "move", index, grabbedAt: x, from: pieces[index] };
    } else if (hit.isOverSheet(cx, cy) && pieces.length < MAX_PIECES) {
      dragRef.current = { kind: "new", index: null, at: x };
    } else {
      return;
    }
    canvas.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const canvas = event.currentTarget;
    const drag = dragRef.current;
    if (!drag) {
      // Picks out the bend under the pointer, and shows what a press would do.
      const [cx, cy] = toCanvasLayoutPoint(canvas, event.clientX, event.clientY);
      const hit = graphHitRef.current;
      const overTip = active !== null && hit?.isOverTip(cx, cy);
      const bend = overTip ? active : hit?.bendAt(cx, cy) ?? null;
      setHovered(bend);
      canvas.style.cursor = overTip
        ? "grab"
        : bend !== null
          ? "ew-resize"
          : hit?.isOverSheet(cx, cy) && pieces.length < MAX_PIECES
            ? "crosshair"
            : "";
      return;
    }
    const [x, height] = pointerValue(event);
    if (drag.kind === "new") {
      if (drag.index === null) {
        if (Math.abs(x - drag.at) < MIN_SPAN) return;
        const index = pieces.length;
        drag.index = index;
        setPicked(index);
        setHovered(index);
        setPieces((current) => aim([...current, { at: drag.at, to: x, rise: 0 }], index, x, height));
        return;
      }
      setPieces((current) => aim(current, drag.index, x, height));
    } else if (drag.kind === "aim") {
      setPieces((current) => aim(current, drag.index, x, height));
    } else {
      // Moving a bend slides the whole piece, keeping its shape.
      const shift = x - drag.grabbedAt;
      const at = Math.min(EXTENT, Math.max(-EXTENT, drag.from.at + shift));
      setPieces((current) =>
        current.map((piece, k) =>
          k === drag.index ? { ...piece, at, to: at + (drag.from.to - drag.from.at) } : piece
        )
      );
    }
  };

  const handlePointerUp = (event) => {
    const drag = dragRef.current;
    dragRef.current = null;
    // Clicking a bend picks it; clicking empty graph lets go of it.
    if (drag) setPicked(drag.index);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const overPlot = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return Boolean(graphHitRef.current?.isOverSheet(x, y));
  };

  const handleDoubleClick = (event) => {
    if (!overPlot(event)) return;
    // Never toggles fullscreen from the graph.
    event.stopPropagation();
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    const hit = graphHitRef.current;
    const index = active !== null && hit.isOverTip(x, y) ? active : hit.bendAt(x, y);
    if (index !== null) removePiece(index);
  };

  // ── Tooltip text ──
  const activation = ACTIVATIONS[activationId];
  const count = pieces.length;

  const pieceTip = (index, withGestures) => {
    const formula = neuronFormula(model, 0, index).replace(/^z = /, "");
    const shown = activation.isLinear
      ? `$$${formula}.$$`
      : `$$${HEIGHT_LABEL_NAMES[activationId]}(${formula}).$$`;
    const gestures = withGestures
      ? "\n\nYou can drag the dashed line to move the bend or drag the dot to reshape it. To take it away, click it and press Delete, or double-click it."
      : "\n\nYou can click it to pick out its bend on the graph, then press Delete to take it away.";
    return {
      title: `Layer 1, Neuron ${index + 1}`,
      body: `${PIECE_SHAPES[activationId]} Here's what this neuron looks like: ${shown}${gestures}`,
    };
  };

  const getTipContent = (id) => {
    const [kind, first, second] = id.split(":");
    switch (kind) {
      case "surface": {
        const what =
          "This graph is your network's answer at each spot on the number line. Where it's above zero, it says {Class 1}, and where it's below zero, it says {Class 2}.";
        const now =
          count === 0
            ? " With no neurons yet, it's a flat line just below zero, so it says {Class 2} everywhere."
            : count === 1
              ? " Your neuron bends it in one place, at the dashed line."
              : ` Each of your ${count} neurons bends it in one place, at a dashed line.`;
        const action =
          count < MAX_PIECES
            ? "\n\nYou can press anywhere on the graph and drag to bend it there. Each bend adds a neuron."
            : "\n\nThat's eight bends, the most you can add. To take one away, click its dashed line and press Delete.";
        return { title: "Your network", body: `${what}${now}${action}` };
      }
      case "piece":
        return pieceTip(Number(first), true);
      case "height":
        return {
          title: "Height",
          body: "The height is $z$, the output neuron's score at each spot. Where it's above zero, $\\hat{y} = \\sigma(z)$ is over one half, so the network says {Class 1}. Where it's below zero, it says {Class 2}.",
        };
      case "level":
        return {
          title: "Zero",
          body: "This is the zero level. Wherever the graph is above it, your network says {Class 1}, and wherever it's below, {Class 2}.",
        };
      case "input-space":
        return {
          body: `Each dot is a point, placed by its one input number. Your network shades every spot on the line by the class it would guess there, so you can see its answer everywhere, not just at the dots.${
            count > 0
              ? "\n\nThe dark lines are where its answer switches, and the thin dashed lines are your bends."
              : ""
          }`,
        };
      case "data":
        return {
          title: LINE_DATASETS[first].label,
          body: `${BUILD_DATASET_TIPS[first]}${first === datasetId ? START_OVER_TIP : ""}`,
        };
      case "activation":
        return {
          title: ACTIVATIONS[first].label,
          body: `${LINE_ACTIVATION_TIPS[first]}${
            count > 0 && first !== activationId ? "\n\nYour bends will all take this shape." : ""
          }`,
        };
      case "accuracy":
        return {
          title: "Accuracy",
          body: "This is how many of the points your network puts in the right class. It reaches 100% once the graph is above zero at every {Class 1} point and below zero at every {Class 2} point.",
        };
      case "map":
        return {
          title: "Your network",
          body: `This is the network you've built. ${
            count === 0
              ? "It has no neurons in the middle yet, so the output is just its {bias}."
              : "Each neuron in the middle is one of your bends."
          } The lines are {weights}: green ones add and red ones subtract, and darker, thicker lines count for more.${
            count > 0 ? "\n\nYou can click a neuron to pick out its bend, then press Delete to take it away." : ""
          }`,
        };
      case "input":
        return {
          title: "Input x₁",
          body: "$x_1$ is your input neuron's value. Here, each point's input is where it sits on the number line, so $x_1$ is how far left or right the point is.",
        };
      case "node": {
        const layer = Number(first);
        if (layer === 0) return pieceTip(Number(second), false);
        const sum = neuronFormula(model, 1, 0).replace(/^z = /, "");
        const inputs = count === 0 ? "" : `, where $h_1$ to $h_{${count}}$ are what your neurons pass on`;
        return {
          title: "Output",
          body: `The output neuron adds up what your neurons pass on, each times its {weight}, plus a {bias}. For your network, that's $$z = ${sum}${count === 0 ? "." : ","}$$${inputs}${
            count === 0 ? "" : "."
          } Where $z$ is above zero, the network says {Class 1}, and where it's below zero, {Class 2}.`,
        };
      }
      default:
        return null;
    }
  };

  const mapSelected = active === null ? OUTPUT : { layer: 0, index: active };

  return (
    <div
      className="fold-sandbox-viewport"
      ref={viewportRef}
      role="group"
      aria-label="Build a classifier sandbox"
      {...tipHandlers}
    >
      <div className="fold-sandbox-map">
        <NetworkDiagram
          model={model}
          selected={mapSelected}
          offNeurons={new Set()}
          onSelect={(neuron) => setPicked(neuron.layer === 0 ? neuron.index : null)}
        />
      </div>
      <div className="fold-sandbox">
        <div className="fold-sandbox-stage is-line">
          <figure className="fold-sandbox-panel is-surface">
            <div className="fold-sandbox-canvas-shell is-surface">
              <canvas
                ref={graphCanvasRef}
                className="fold-sandbox-canvas is-draggable"
                role="img"
                aria-label="Graph of your network's answer"
                data-tip="surface"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => {
                  if (!dragRef.current) setHovered(null);
                }}
                onContextMenu={(event) => event.preventDefault()}
                onMouseDown={(event) => {
                  if (event.detail >= 2 && overPlot(event)) event.stopPropagation();
                }}
                onDoubleClick={handleDoubleClick}
              />
              <canvas ref={graphFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
            </div>
          </figure>

          <figure className="fold-sandbox-panel">
            <div className="fold-sandbox-canvas-shell is-line">
              <canvas
                ref={lineCanvasRef}
                className="fold-sandbox-canvas"
                role="img"
                aria-label="Number line with your network's answer, your bends, and the data points"
                data-tip="input-space"
              />
              <canvas ref={lineFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
              <AccuracyReadout value={accuracy} />
              <span className="fold-sandbox-axis is-x1" aria-hidden="true" data-tip="input:0">
                <MathLabel base="x" sub="1" />
                <svg viewBox="0 0 28 10">
                  <path d="M1 5 H26 M21.5 1.5 L26 5 L21.5 8.5" />
                </svg>
              </span>
            </div>
          </figure>
        </div>

        <div className="fold-sandbox-controls">
          <div className="fold-sandbox-control-group">
            <ChoiceGroup
              label="Data"
              tipPrefix="data"
              value={datasetId}
              onChange={changeDataset}
              onReselect={startOver}
              options={LINE_DATASET_IDS.map((id) => ({ id, label: LINE_DATASETS[id].label }))}
            />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <ChoiceGroup
              label="Activation"
              tipPrefix="activation"
              value={activationId}
              onChange={changeActivation}
              options={ACTIVATION_IDS.map((id) => ({
                id,
                label: ACTIVATION_SHORT_LABELS[id] ?? ACTIVATIONS[id].label,
              }))}
            />
          </div>
        </div>

        <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
      </div>
    </div>
  );
}

export default BuildSandbox;
