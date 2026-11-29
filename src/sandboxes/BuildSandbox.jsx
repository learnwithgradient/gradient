"use client";

// Hands-On 2: build a classifier by hand, on a real network. Nothing trains:
// the learner sets every weight and bias. Each neuron adds up its inputs,
// each times its weight, plus its bias, then passes the total through the
// activation, exactly as in a real network. Three columns, cause to effect:
// the network (pick a neuron), the picked neuron (its graph, with a dot on
// each part to drag, and its formula, whose numbers drag too), and the
// network's answer on the number line. Rules follow README.md.

import React, { useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import { MdReplay } from "react-icons/md";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  LINE_DATASETS,
  LINE_DATASET_IDS,
  createRng,
  evaluateLine,
  findOffNeurons,
  getAccuracy,
  getNeuronInput,
  handNet,
  handNetModel,
  handWidths,
  withBias,
  withDepth,
  withNeuron,
  withWeight,
  withoutNeuron,
} from "./foldNet";
import { drawNumberLine } from "./foldRender";
import {
  AccuracyReadout,
  ChoiceGroup,
  MathLabel,
  NetworkDiagram,
  Stepper,
  Tooltip,
  crossfadeCanvas,
  getNeuronLabel,
  neuronFormula,
  toCanvasLayoutPoint,
  useSandboxScale,
  useSandboxTooltip,
} from "./sandboxUI";
import { ACTIVATION_SHORT_LABELS, HEIGHT_LABEL_EFFECTS, HEIGHT_LABEL_NAMES, LINE_ACTIVATION_TIPS } from "./foldCopy";

const EXTENT = 1.2;
const SANDBOX_WIDTH = 740;
const SANDBOX_HEIGHT = 540;
// The graph shows heights from −RANGE to RANGE and never rescales, so it
// stays put under the pointer.
const RANGE = 2;
const GRAPH = 184;
const SAMPLES = 161;
const XS = Array.from({ length: SAMPLES }, (_, k) => -EXTENT + (k / (SAMPLES - 1)) * 2 * EXTENT);
const GRID = [-0.8, -0.4, 0, 0.4, 0.8];
const MAX_WEIGHT = 6;
const MAX_LAYERS = 3;
const MAX_NEURONS = 4;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fmt = (v) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}`;
const toX = (x) => ((x + EXTENT) / (2 * EXTENT)) * GRAPH;
const toY = (v) => GRAPH / 2 - (v / RANGE) * (GRAPH / 2 - 10);
const fromY = (y) => ((GRAPH / 2 - y) / (GRAPH / 2 - 10)) * RANGE;
const signColor = (v) => (v < 0 ? "var(--negative)" : "var(--positive)");

function pathOf(values) {
  return values
    .map((v, k) => `${k === 0 ? "M" : "L"}${toX(XS[k]).toFixed(1)},${toY(clamp(v, -3, 3)).toFixed(1)}`)
    .join("");
}

// The parts of a sampled curve where `keep(value)` holds, as one path.
function runsOf(values, keep) {
  let d = "";
  values.forEach((v, k) => {
    if (!keep(v) && !(k > 0 && keep(values[k - 1]))) return;
    const starts = k === 0 || (!keep(values[k - 1]) && keep(v));
    d += `${starts ? "M" : "L"}${toX(XS[k]).toFixed(1)},${toY(clamp(v, -3, 3)).toFixed(1)}`;
  });
  return d;
}

// Where a sampled value crosses zero, as x positions.
function crossingsOf(values) {
  const out = [];
  for (let k = 1; k < values.length; k += 1) {
    const a = values[k - 1];
    const b = values[k];
    if (a > 0 !== b > 0) out.push(XS[k - 1] + (a / (a - b)) * (XS[k] - XS[k - 1]));
  }
  return out;
}

// Where each input's dot goes: where that input is big and the others are
// small, at least 26 pixels from every earlier dot, so dots never stack.
function dotSpots(inputs) {
  const taken = [];
  return inputs.map((input) => {
    const candidates = [];
    for (let k = 0; k < SAMPLES; k += 4) {
      if (Math.abs(XS[k]) > 1) continue;
      const v = input.values[k];
      const rest = inputs.reduce((sum, other) => (other === input ? sum : sum + Math.abs(other.values[k])), 0);
      candidates.push({ k, v, score: Math.abs(v) * (Math.abs(v) / (Math.abs(v) + rest + 1e-6)) });
    }
    candidates.sort((a, b) => b.score - a.score);
    const spot = candidates.find((c) => Math.abs(c.v) > 1e-3 && taken.every((t) => Math.abs(toX(XS[c.k]) - t) > 26));
    if (spot) taken.push(toX(XS[spot.k]));
    return spot ? { x: XS[spot.k], v: spot.v } : null;
  });
}

// Starts a pointer drag: calls onMove(event, start) until release.
function startDrag(event, onMove, onEnd) {
  event.preventDefault();
  event.stopPropagation();
  const target = event.currentTarget;
  target.setPointerCapture(event.pointerId);
  const start = { x: event.clientX, y: event.clientY };
  const move = (e) => onMove(e, start);
  const up = () => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", up);
    target.removeEventListener("pointercancel", up);
    onEnd?.();
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", up);
}

const KATEX_TRUST = {
  throwOnError: false,
  trust: (context) => context.command === "\\htmlClass" || context.command === "\\htmlData",
};

function Tex({ tex }) {
  return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, KATEX_TRUST) }} />;
}

// A dot to drag: one weight or the bias.
function Dot({ x, y, color, tip, active, bubble, onPointerDown, onEnter, onLeave }) {
  return (
    <g className="fold-build-dot" data-tip={tip} onPointerDown={onPointerDown} onPointerEnter={onEnter} onPointerLeave={onLeave}>
      <circle cx={x} cy={y} r={13} fill="transparent" />
      <circle className="fold-build-dot-halo" cx={x} cy={y} r={active ? 11 : 9} fill={color} fillOpacity={active ? 0.24 : 0.14} />
      <circle cx={x} cy={y} r={5.5} fill={color} stroke="var(--surface)" strokeWidth={1.6} />
      {bubble ? (
        <g transform={`translate(${x},${y - 14})`} style={{ pointerEvents: "none" }}>
          <rect x={-27} y={-22} width={54} height={19} rx={9.5} fill="var(--line)" />
          <text x={0} y={-8.5} textAnchor="middle" className="fold-build-bubble">
            {bubble}
          </text>
        </g>
      ) : null}
    </g>
  );
}

const BUILD_DATASET_TIPS = {
  split:
    "{Class 1} is on the left and {Class 2} is on the right, so the answer only has to cross zero once, between them.",
  middle:
    "{Class 1} sits in the middle with {Class 2} on both sides, so the answer has to be above zero in the middle and below zero on both sides.",
  stripes:
    "{Class 1} and {Class 2} take turns along the line, so the answer has to cross zero again and again.",
};

function BuildSandbox() {
  const [datasetId, setDatasetId] = useState("middle");
  const [activationId, setActivationId] = useState("relu");
  const [net, setNet] = useState(() => handNet([2]));
  const [picked, setPicked] = useState({ layer: 0, index: 0 });
  // The weight or bias under the pointer (or being dragged): "w:j" or "bias".
  const [lit, setLit] = useState(null);
  const [dragging, setDragging] = useState(null);
  // Bumped on changes that swap the whole graph, so it fades in.
  const [fresh, setFresh] = useState(0);
  // How many times Restart has turned its icon a full turn.
  const [spins, setSpins] = useState(0);

  const viewportRef = useRef(null);
  const graphRef = useRef(null);
  const lineCanvasRef = useRef(null);
  const lineFadeRef = useRef(null);
  const fieldCanvasRef = useRef(null);

  const activation = ACTIVATIONS[activationId];
  const act = activation.fn;
  const points = useMemo(
    () => LINE_DATASETS[datasetId].generate(createRng(7 + LINE_DATASET_IDS.indexOf(datasetId))),
    [datasetId]
  );
  const model = useMemo(() => handNetModel(net, activationId), [net, activationId]);
  const line = useMemo(() => evaluateLine(model, EXTENT, SAMPLES), [model]);
  const accuracy = useMemo(() => getAccuracy(model, points), [model, points]);
  const offKey = useMemo(() => findOffNeurons(model, line).join(","), [model, line]);
  const offNeurons = useMemo(() => new Set(offKey ? offKey.split(",") : []), [offKey]);
  const widths = handWidths(net);
  const outputLayer = net.length - 1;
  const safe =
    picked.layer <= outputLayer && picked.index < net[picked.layer].b.length ? picked : { layer: 0, index: 0 };
  const isOutput = safe.layer === outputLayer;
  const neuronLabel = getNeuronLabel(safe, outputLayer);
  const fanIn = model.layers[safe.layer].fanIn;
  const fanOut = model.layers[safe.layer].fanOut;

  // The picked neuron's inputs as curves over the number line: x₁, or what
  // the layer before passes on.
  const inputs = net[safe.layer].W[safe.index].map((weight, j) => ({
    j,
    key: `w:${j}`,
    weight,
    label: safe.layer === 0 ? "x_1" : `h_{${j + 1}}`,
    name: safe.layer === 0 ? "$x_1$" : getNeuronLabel({ layer: safe.layer - 1, index: j }, outputLayer),
    values: XS.map((x, k) => (safe.layer === 0 ? x : act(line.pre[safe.layer - 1][k * fanIn + j]))),
  }));
  const bias = net[safe.layer].b[safe.index];
  const zValues = XS.map((_, k) => line.pre[safe.layer][k * fanOut + safe.index]);
  const spots = dotSpots(inputs);

  // ── Changing the network ──

  const setWeight = (j, value) =>
    setNet((current) => withWeight(current, safe.layer, safe.index, j, clamp(value, -MAX_WEIGHT, MAX_WEIGHT)));
  const setBias = (value) => setNet((current) => withBias(current, safe.layer, safe.index, clamp(value, -RANGE, RANGE)));

  // Changes that swap the whole picture crossfade the number line and fade
  // the graph in.
  const swapWith = (change) => {
    crossfadeCanvas(lineCanvasRef.current, lineFadeRef.current);
    setFresh((count) => count + 1);
    change();
  };
  const restart = () => {
    setSpins((count) => count + 1);
    swapWith(() => setNet(handNet(widths)));
  };
  const setDepth = (depth) => swapWith(() => setNet((current) => withDepth(current, depth)));
  // The Neurons stepper sizes the picked neuron's layer (the last hidden one
  // when the output is picked).
  const sizedLayer = isOutput ? outputLayer - 1 : safe.layer;
  const setLayerWidth = (width) =>
    swapWith(() =>
      setNet((current) => {
        const now = current[sizedLayer].b.length;
        return width > now ? withNeuron(current, sizedLayer) : withoutNeuron(current, sizedLayer, now - 1);
      })
    );

  // Delete or Backspace takes the picked hidden neuron away (unless it's the
  // last in its layer, or you're typing somewhere).
  const removePickedRef = useRef(null);
  removePickedRef.current = () => {
    if (isOutput || net[safe.layer].b.length <= 1 || dragging) return false;
    swapWith(() => {
      setNet((current) => withoutNeuron(current, safe.layer, safe.index));
      setPicked({ layer: safe.layer, index: Math.max(0, safe.index - 1) });
    });
    return true;
  };
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) {
        return;
      }
      if (removePickedRef.current?.()) event.preventDefault();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ── The number line (canvas, like Hands-On 1's) ──

  const latestRef = useRef({});
  latestRef.current = { model, points, selected: safe };
  const drawLine = () => {
    const canvas = lineCanvasRef.current;
    if (!canvas) return;
    if (!fieldCanvasRef.current) fieldCanvasRef.current = document.createElement("canvas");
    const latest = latestRef.current;
    drawNumberLine(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      fieldCanvas: fieldCanvasRef.current,
    });
  };
  useEffect(drawLine, [model, points, safe.layer, safe.index]);
  useSandboxScale(viewportRef, SANDBOX_WIDTH, SANDBOX_HEIGHT, drawLine);

  // ── Tooltips ──

  const { tip, hideTip, tipHandlers } = useSandboxTooltip({ isBusy: () => Boolean(dragging) });

  // ── Dragging a dot ──

  const valueAt = (event) => {
    const [, y] = toCanvasLayoutPoint(graphRef.current, event.clientX, event.clientY);
    return fromY(y);
  };
  const dragDot = (key, apply) => (event) => {
    hideTip();
    setDragging(key);
    setLit(key);
    startDrag(
      event,
      (e) => apply(valueAt(e)),
      () => {
        setDragging(null);
        setLit(null);
      }
    );
  };

  // ── The formula: plain LaTeX, drag a number sideways ──

  const term = (value, key, kind) => {
    const color = kind === "bias" ? "is-bias" : value < 0 ? "is-negative" : "is-positive";
    return `\\htmlData{term=${key}}{\\htmlClass{fold-build-term ${color}${lit === key ? " is-lit" : ""}}{${Math.abs(value).toFixed(2)}}}`;
  };
  let formula = "z =";
  inputs.forEach((input, n) => {
    const sign = input.weight < 0 ? "-" : n === 0 ? "" : "+";
    formula += ` ${sign} ${term(input.weight, input.key, "weight")}\\,${input.label}`;
  });
  formula += ` ${bias < 0 ? "-" : "+"} ${term(bias, "bias", "bias")}`;
  const termAt = (target) => (target instanceof Element ? target.closest("[data-term]")?.getAttribute("data-term") : null);

  const getTipContent = (id) => {
    const [kind, first, second] = id.split(":");
    const name = HEIGHT_LABEL_NAMES[activationId];
    switch (kind) {
      case "graph": {
        const gestures = "\n\nYou can drag a dot up or down to change its {weight} or the {bias}.";
        if (isOutput) {
          return {
            title: "Output",
            body: `This is your network's answer. The output neuron adds up what the last layer passes on, each times its {weight}, plus its {bias}. Where the total is above zero, it says {Class 1}, and where it's below zero, it says {Class 2}.${gestures}`,
          };
        }
        const shape = activation.isLinear
          ? "The cyan line is $z$ itself, since there's no activation function to change it."
          : `The cyan line is $${name}(z)$, which is ${HEIGHT_LABEL_EFFECTS[activationId]}, and it's what this neuron passes on.`;
        return {
          title: neuronLabel,
          body: `This neuron adds up what comes into it, each times its {weight}, plus its {bias}. The thin lines are those parts: each input times its {weight} in green or red, and the {bias} in orange. Added together, they make the thin gray line, $z$. ${shape}${gestures}`,
        };
      }
      case "weight": {
        const input = inputs[Number(first)];
        if (!input) return null;
        return {
          title: "Weight",
          body: `This line is ${input.name} times its {weight}. It's green when the {weight} is positive and red when it's negative.\n\nYou can drag the dot up or down, or its number in the formula sideways, to change the {weight}.`,
        };
      }
      case "bias":
        return {
          title: "Bias",
          body: "This flat line is the neuron's {bias}. It lifts or lowers everything the neuron adds up.\n\nYou can drag the dot up or down, or its number in the formula sideways, to change it.",
        };
      case "formula":
        return {
          title: "Formula",
          body: "This is how the neuron works out $z$: each input times its {weight}, plus its {bias}. The numbers are the same ones the dots on the graph show.\n\nYou can drag a number sideways to change it.",
        };
      case "height":
        return {
          title: "Height",
          body: isOutput
            ? "The height is $z$, the output neuron's total at each spot. Where it's above zero, $\\hat{y} = \\sigma(z)$ is over one half, so the network says {Class 1}. Where it's below zero, it says {Class 2}."
            : activation.isLinear
              ? "The height is $z$, what this neuron passes on at each spot on the number line."
              : `The height is $${name}(z)$, what this neuron passes on at each spot on the number line.`,
        };
      case "level":
        return {
          title: "Zero",
          body: "This is the zero level. Wherever the graph is above it, the value is positive, and wherever it's below, the value is negative.",
        };
      case "input-space":
        return {
          body: `Each dot is a point, placed by its one input number. Your network shades every spot on the line by the class it would guess there, so you can see its answer everywhere, not just at the dots.\n\nThe dark lines are where its answer switches. The dashed lines are where its neurons bend${
            isOutput ? "." : ", and the cyan one belongs to the neuron you picked."
          }`,
        };
      case "data":
        return {
          title: LINE_DATASETS[first].label,
          body: `${BUILD_DATASET_TIPS[first]}${first === datasetId ? "\n\nYou can click it again to start over." : ""}`,
        };
      case "activation":
        return { title: ACTIVATIONS[first].label, body: LINE_ACTIVATION_TIPS[first] };
      case "layers":
        return {
          title: "Layers",
          body: "How many layers of neurons sit between the input and the answer. A new layer starts by passing what comes into it straight through, so it doesn't change the answer until you change its {weights}.",
        };
      case "neurons":
        return {
          title: "Neurons",
          body: "How many neurons the picked neuron's layer has. A new neuron starts with nothing coming in, so it does nothing until you give it {weights}.\n\nYou can also pick a neuron on the map and press Delete to take it away.",
        };
      case "restart":
        return {
          title: "Restart",
          body: "Starts over: every {weight} and {bias} goes back to where it began. The layers and neurons stay as they are.",
        };
      case "accuracy":
        return {
          title: "Accuracy",
          body: "This is how many of the points your network puts in the right class. It reaches 100% once the answer is above zero at every {Class 1} point and below zero at every {Class 2} point.",
        };
      case "map":
        return {
          title: "Your network",
          body: "Each line is a {weight}: green ones add and red ones subtract, and darker, thicker lines count for more. Layer 1 starts with every {weight} at zero. Every later layer starts by passing what comes into it straight through, and the output starts by adding up the last layer, so whatever you build shows up in the answer.\n\nYou can click a neuron to work on it, and press Delete to take a hidden neuron away.",
        };
      case "input":
        return {
          title: "Input x₁",
          body: "$x_1$ is your input neuron's value. Here, each point's input is where it sits on the number line, so $x_1$ is how far left or right the point is.",
        };
      case "node": {
        const layer = Number(first);
        const index = Number(second);
        const sum = neuronFormula(model, layer, index).replace(/^z = /, "");
        const action =
          safe.layer === layer && safe.index === index ? "You're working on it now." : "You can click it to work on it.";
        if (layer === outputLayer) {
          return {
            title: "Output",
            body: `The output neuron adds up what the last layer passes on, each times its {weight}, plus its {bias}. For your network, that's $$z = ${sum}.$$ Where $z$ is above zero, the network says {Class 1}, and where it's below zero, {Class 2}.\n\n${action}`,
          };
        }
        const shown = activation.isLinear ? `$$${sum}.$$` : `$$${name}(${sum}).$$`;
        return {
          title: getNeuronLabel({ layer, index }, outputLayer),
          body: `This neuron adds up what comes into it, each times its {weight}, plus its {bias}, and then passes the total through ${activation.label}. Here's what that looks like: ${shown}\n\n${action}`,
        };
      }
      default:
        return null;
    }
  };

  // ── Drawing the graph ──

  const outputValues = isOutput ? zValues : zValues.map(act);
  const heightTex = isOutput || activation.isLinear ? "z" : `${HEIGHT_LABEL_NAMES[activationId]}(z)`;
  const hiddenBends = activation.isLinear
    ? []
    : net.slice(0, -1).flatMap((layer, l) =>
        layer.b.map((_, i) => ({
          picked: !isOutput && safe.layer === l && safe.index === i,
          xs: crossingsOf(XS.map((_, k) => line.pre[l][k * model.layers[l].fanOut + i])),
        }))
      );
  const answerSwitches = crossingsOf(XS.map((_, k) => line.pre[outputLayer][k]));
  const dotColor = (value) => (value === 0 ? "var(--line)" : signColor(value));

  return (
    <div className="fold-sandbox-viewport" ref={viewportRef} role="group" aria-label="Build a classifier sandbox" {...tipHandlers}>
      <div className="fold-sandbox is-build">
        <div className="fold-sandbox-stage is-build">
          {/* The network: pick a neuron to work on. */}
          <div className="fold-build-map">
            <NetworkDiagram model={model} selected={safe} offNeurons={offNeurons} onSelect={setPicked} endScale={1.5} />
          </div>

          {/* The picked neuron: its graph, and its formula under it. */}
            <div className="fold-build-graph" ref={graphRef}>
              <span className="fold-build-label is-height" data-tip="height" aria-hidden="true">
                <Tex tex={heightTex} />
              </span>
              <span className="fold-build-label is-zero" data-tip="level:0" aria-hidden="true">
                <Tex tex="0" />
              </span>
              <svg
                key={fresh}
                className={fresh ? "is-fresh" : undefined}
                width={GRAPH}
                height={GRAPH}
                viewBox={`0 0 ${GRAPH} ${GRAPH}`}
                role="img"
                aria-label={`Graph of ${neuronLabel}`}
              >
                <defs>
                  <clipPath id="fold-build-clip">
                    <rect x={1} y={1} width={GRAPH - 2} height={GRAPH - 2} />
                  </clipPath>
                </defs>
                <rect x={0} y={0} width={GRAPH} height={GRAPH} fill="transparent" data-tip="graph" />
                <g clipPath="url(#fold-build-clip)" style={{ pointerEvents: "none" }}>
                  {GRID.map((x) => (
                    <line key={x} x1={toX(x)} x2={toX(x)} y1={0} y2={GRAPH} className="fold-build-grid" />
                  ))}
                  <line x1={0} x2={GRAPH} y1={toY(0)} y2={toY(0)} className="fold-build-zero" />
                  {hiddenBends.map((bend, n) =>
                    bend.xs.map((x, m) => (
                      <line
                        key={`${n}-${m}`}
                        x1={toX(x)}
                        x2={toX(x)}
                        y1={0}
                        y2={GRAPH}
                        className={bend.picked ? "fold-build-bend is-picked" : "fold-build-bend"}
                      />
                    ))
                  )}
                  {answerSwitches.map((x, m) => (
                    <line key={`out-${m}`} x1={toX(x)} x2={toX(x)} y1={0} y2={GRAPH} className="fold-build-switch" />
                  ))}
                  {inputs.map((input) => (
                    <path
                      key={input.key}
                      d={pathOf(input.values.map((v) => v * input.weight))}
                      stroke={signColor(input.weight)}
                      strokeWidth={lit === input.key ? 2.4 : 1.4}
                      fill="none"
                      className="fold-build-part"
                    />
                  ))}
                  <path d={pathOf(XS.map(() => bias))} stroke="var(--bias)" strokeWidth={lit === "bias" ? 2.4 : 1.4} fill="none" className="fold-build-part" />
                  {isOutput ? (
                    <>
                      <path d={runsOf(zValues, (v) => v > 0)} stroke="var(--class-a)" strokeWidth={2.6} fill="none" />
                      <path d={runsOf(zValues, (v) => v <= 0)} stroke="var(--class-b)" strokeWidth={2.6} fill="none" />
                    </>
                  ) : (
                    <>
                      <path d={pathOf(zValues)} stroke="rgba(31, 28, 24, 0.4)" strokeWidth={1.2} fill="none" />
                      <path d={pathOf(outputValues)} stroke="var(--highlight)" strokeWidth={2.6} fill="none" />
                    </>
                  )}
                  {points.map((point) => {
                    const z = getNeuronInput(model, point.x, 0, safe.layer, safe.index);
                    return (
                      <circle
                        key={point.x}
                        cx={toX(point.x)}
                        cy={toY(clamp(isOutput ? z : act(z), -3, 3))}
                        r={3.2}
                        className={point.label ? "fold-build-point is-a" : "fold-build-point is-b"}
                      />
                    );
                  })}
                </g>
                <rect x={1} y={1} width={GRAPH - 2} height={GRAPH - 2} className="fold-build-frame" />
                {inputs.map((input, n) => {
                  const spot = spots[n];
                  if (!spot) return null;
                  return (
                    <Dot
                      key={input.key}
                      x={toX(spot.x)}
                      y={toY(clamp(input.weight * spot.v, -RANGE, RANGE))}
                      color={dotColor(input.weight)}
                      tip={`weight:${input.j}`}
                      active={lit === input.key}
                      bubble={dragging === input.key ? fmt(input.weight) : null}
                      onEnter={() => setLit(input.key)}
                      onLeave={() => dragging !== input.key && setLit(null)}
                      onPointerDown={dragDot(input.key, (value) => setWeight(input.j, value / spot.v))}
                    />
                  );
                })}
                <Dot
                  x={toX(-1.13)}
                  y={toY(bias)}
                  color="var(--bias)"
                  tip="bias"
                  active={lit === "bias"}
                  bubble={dragging === "bias" ? fmt(bias) : null}
                  onEnter={() => setLit("bias")}
                  onLeave={() => dragging !== "bias" && setLit(null)}
                  onPointerDown={dragDot("bias", setBias)}
                />
              </svg>
              <span className="fold-sandbox-axis is-x1" aria-hidden="true" data-tip="input:0">
                <MathLabel base="x" sub="1" />
                <svg viewBox="0 0 28 10">
                  <path d="M1 5 H26 M21.5 1.5 L26 5 L21.5 8.5" />
                </svg>
              </span>
            </div>
            <div
              className="fold-build-formula"
              data-tip="formula"
              onPointerOver={(e) => !dragging && setLit(termAt(e.target))}
              onPointerLeave={() => !dragging && setLit(null)}
              onPointerDown={(e) => {
                const key = termAt(e.target);
                if (!key) return;
                hideTip();
                const input = inputs.find((candidate) => candidate.key === key);
                const start = input ? input.weight : bias;
                setDragging(key);
                setLit(key);
                startDrag(
                  e,
                  (ev, from) => {
                    const value = start + (ev.clientX - from.x) * 0.02;
                    if (input) setWeight(input.j, value);
                    else setBias(value);
                  },
                  () => {
                    setDragging(null);
                    setLit(null);
                  }
                );
              }}
              dangerouslySetInnerHTML={{ __html: katex.renderToString(formula, KATEX_TRUST) }}
            />

          {/* The answer: the number line, like Hands-On 1's. */}
          <figure className="fold-sandbox-panel fold-build-answer">
            <div className="fold-sandbox-canvas-shell is-line">
              <canvas
                ref={lineCanvasRef}
                className="fold-sandbox-canvas"
                role="img"
                aria-label="Number line with your network's answer, its bends, and the data points"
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
              label="Distribution types"
              tipPrefix="data"
              value={datasetId}
              onChange={(id) => swapWith(() => setDatasetId(id))}
              onReselect={restart}
              options={LINE_DATASET_IDS.map((id) => ({ id, label: LINE_DATASETS[id].label }))}
            />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <ChoiceGroup
              label="Activation functions"
              tipPrefix="activation"
              value={activationId}
              onChange={(id) => swapWith(() => setActivationId(id))}
              options={ACTIVATION_IDS.map((id) => ({ id, label: ACTIVATION_SHORT_LABELS[id] ?? ACTIVATIONS[id].label }))}
            />
          </div>
          <span className="fold-sandbox-divider is-between-groups" aria-hidden="true" />
          <div className="fold-sandbox-control-group">
            <Stepper label="Layers" tip="layers" value={widths.length} min={1} max={MAX_LAYERS} onChange={setDepth} />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <Stepper label="Neurons" tip="neurons" value={widths[sizedLayer]} min={1} max={MAX_NEURONS} onChange={setLayerWidth} />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <div className="fold-sandbox-section" role="group" aria-label="Restart" data-tip="restart">
              <span className="fold-sandbox-section-label">Restart</span>
              <div className="fold-sandbox-choices">
                <button type="button" className="fold-sandbox-choice fold-build-restart" aria-label="Restart" onClick={restart}>
                  <MdReplay aria-hidden="true" style={{ rotate: `${-360 * spins}deg` }} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
      </div>
    </div>
  );
}

export default BuildSandbox;
