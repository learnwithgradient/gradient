"use client";

// Reading: what an activation function is, why a network needs one, where
// they sit in a model, and why the choice matters. Written for the start of
// the lesson, for someone who has just met neurons and layers. Every number
// in it is shown where it's used.

import React, { useEffect, useRef, useState } from "react";
import { ACTIVATIONS } from "../sandboxes/foldNet";
import { ChoiceGroup, Tooltip, renderTipText, toCanvasLayoutPoint, useSandboxTooltip } from "../sandboxes/sandboxUI";
import {
  InkText,
  P,
  Tex,
  aboveLine,
  clamp,
  factor,
  link,
  number,
  signedText,
  signedWeightTex,
  sumOf,
  sumTex,
  tex,
  usePlayOnView,
  word,
  written,
} from "./readingFigures";

const relu = (z) => Math.max(0, z);

// ── One neuron, start to finish ──
// The inputs in their squares, each weight above its line, the neuron's
// total in its circle with its bias under it, ReLU of the total in its box
// with the two numbers it compares under it, and what the neuron passes on.
// Plays out in order when it comes into view; a click plays it again, and
// each number explains itself on hover.

// Framed on what's drawn: the inputs' left edge to the output's right, and the
// inputs' names to the second input's bottom.
const NEURON_FIG = { minX: 20, minY: 20, width: 393, height: 153 };
const NEURON_INPUTS = [
  { x: 44, y: 60, sub: "1" },
  { x: 44, y: 150, sub: "2" },
];
const NEURON = { x: 170, y: 105, r: 21, weights: [1.5, -1], bias: -0.5 };
const RELU_BOX = { x: 270, y: 105, width: 58, height: 30 };
const NEURON_OUTPUT = { x: 380, y: 105, r: 23 };
const SQUARE_HALF = 15;
const NEURON_STEP_MS = { inputs: 0, weights: 250, sum: 700, toRelu: 950, relu: 1250, toOutput: 1500, output: 1800 };

function NeuronFigure({ inputs, name, children }) {
  const z = sumOf(NEURON, inputs);
  const a = relu(z);
  const { isPlayed, ref, replay } = usePlayOnView();
  const { tip, tipHandlers } = useSandboxTooltip();

  const getTipContent = (id) => {
    const [kind, index] = id.split(":");
    switch (kind) {
      case "input": {
        const i = Number(index);
        return {
          title: `Input ${i + 1}`,
          body: `This is the ${i === 0 ? "first" : "second"} input, $x_${i + 1} = ${tex(inputs[i])}$. On its way into the neuron, it's multiplied by the {weight} on its line.`,
        };
      }
      case "weight": {
        const i = Number(index);
        const w = NEURON.weights[i];
        return {
          title: "Weight",
          body: `This line carries $x_${i + 1} = ${tex(inputs[i])}$ into the neuron, times its {weight} of $${signedWeightTex(w)}$. Here that's$$${w < 0 ? `(${signedWeightTex(w)})` : signedWeightTex(w)} \\times ${factor(inputs[i])} = ${tex(w * inputs[i])},$$which goes into the neuron's total.`,
        };
      }
      case "bias":
        return {
          title: "Bias",
          body: `The neuron's {bias} is $\\htmlClass{tip-bias}{${tex(NEURON.bias)}}$. It's added to the total whatever the inputs are.`,
        };
      case "sum":
        return {
          title: "Total",
          body: `The neuron adds up its inputs, each times its {weight}, plus its {bias}. Here's what that looks like:$$z = ${sumTex(NEURON, inputs)}.$$`,
        };
      case "relu":
        return {
          title: "ReLU",
          body: `ReLU keeps a positive number as it is and turns a negative one into 0. Here that's$$\\text{ReLU}(${tex(z)}) = \\max(0, ${tex(z)}) = ${tex(a)}.$$${
            z > 0 ? "The total is positive, so it passes through unchanged." : "The total is negative, so ReLU turns it into 0."
          }`,
        };
      case "output":
        return {
          title: "Output",
          body: `This is what the neuron passes on to the next layer, $a = ${tex(a)}$.`,
        };
      default:
        return null;
    }
  };

  const played = isPlayed ? " is-played" : "";
  const step = (ms) => ({ "--step-delay": `${ms}ms` });
  const drawn = (key, ms, props, className = "reading-edge", style = {}) => (
    <line key={key} {...props} pathLength={1} className={`${className} reading-draw${played}`} style={{ ...style, ...step(ms) }} />
  );
  const shown = (ms, node) => (
    <g className={`reading-step${played}`} style={step(ms)}>
      {node}
    </g>
  );
  const weightLinks = NEURON_INPUTS.map((input, i) => {
    const line = link({ x: input.x + SQUARE_HALF, y: input.y }, NEURON, 0, NEURON.r);
    return { i, weight: NEURON.weights[i], line, labelAt: aboveLine(line, signedText(NEURON.weights[i]), 11, 0.45) };
  });
  const boxLeft = { x: RELU_BOX.x - RELU_BOX.width / 2, y: RELU_BOX.y };
  const boxRight = { x: RELU_BOX.x + RELU_BOX.width / 2, y: RELU_BOX.y };

  return (
    <figure className="reading-figure">
      <svg
        ref={ref}
        className="reading-wiring"
        width={NEURON_FIG.width}
        height={NEURON_FIG.height}
        viewBox={`${NEURON_FIG.minX} ${NEURON_FIG.minY} ${NEURON_FIG.width} ${NEURON_FIG.height}`}
        role="img"
        aria-label={`${name}: inputs ${written(inputs[0])} and ${written(inputs[1])}, the neuron's total ${written(z)}, and ReLU of it, ${written(a)}, passed on`}
        data-fullscreen-ignore=""
        onClick={replay}
        {...tipHandlers}
      >
        {weightLinks.map(({ i, weight, line }) =>
          drawn(`w${i}`, NEURON_STEP_MS.weights, line, `reading-weight ${weight < 0 ? "is-negative" : "is-positive"}`, {
            strokeWidth: 1.2 + 0.8 * Math.abs(weight),
          }),
        )}
        {drawn("to-relu", NEURON_STEP_MS.toRelu, link(NEURON, boxLeft, NEURON.r, 0))}
        {drawn("to-output", NEURON_STEP_MS.toOutput, link(boxRight, NEURON_OUTPUT, 0, NEURON_OUTPUT.r))}
        {weightLinks.map(({ i, line }) => (
          <line key={`hit${i}`} {...line} className="reading-hit" data-tip={`weight:${i}`} />
        ))}
        {weightLinks.map(({ i, weight, labelAt }) => (
          <g key={`label${i}`} data-tip={`weight:${i}`}>
            {shown(
              NEURON_STEP_MS.weights,
              <InkText
                x={labelAt.x}
                y={labelAt.y}
                runs={number(signedText(weight))}
                size={11}
                className={weight < 0 ? "reading-ink-negative" : "reading-ink-positive"}
              />,
            )}
          </g>
        ))}

        {NEURON_INPUTS.map((input, i) => (
          <g key={input.sub} data-tip={`input:${i}`}>
            <rect
              x={input.x - SQUARE_HALF}
              y={input.y - SQUARE_HALF}
              width={SQUARE_HALF * 2}
              height={SQUARE_HALF * 2}
              className="reading-node"
            />
            {shown(
              NEURON_STEP_MS.inputs,
              <InkText x={input.x} y={input.y} runs={number(written(inputs[i]))} className="reading-ink-number" />,
            )}
            <InkText
              x={input.x}
              y={input.y - SQUARE_HALF - 11}
              runs={[{ text: "x", italic: true }, { text: input.sub, sub: true }]}
              size={15}
              className="reading-ink-label"
            />
          </g>
        ))}

        <g data-tip="sum">
          <circle cx={NEURON.x} cy={NEURON.y} r={NEURON.r} className="reading-node" />
          {shown(NEURON_STEP_MS.sum, <InkText x={NEURON.x} y={NEURON.y} runs={number(written(z))} className="reading-ink-number" />)}
          <InkText x={NEURON.x} y={NEURON.y - NEURON.r - 11} runs={word("total")} size={12} className="reading-ink-label" />
        </g>
        <g data-tip="bias">
          {shown(
            NEURON_STEP_MS.weights,
            <InkText
              x={NEURON.x}
              y={NEURON.y + NEURON.r + 11}
              runs={[{ text: "bias ", body: true }, { text: written(NEURON.bias) }]}
              size={11}
              className="reading-ink-bias"
            />,
          )}
        </g>

        <g data-tip="relu">
          <rect
            x={RELU_BOX.x - RELU_BOX.width / 2}
            y={RELU_BOX.y - RELU_BOX.height / 2}
            width={RELU_BOX.width}
            height={RELU_BOX.height}
            rx={6}
            className="reading-node"
          />
          {shown(NEURON_STEP_MS.relu, <InkText x={RELU_BOX.x} y={RELU_BOX.y} runs={number(written(a))} className="reading-ink-number" />)}
          <InkText x={RELU_BOX.x} y={RELU_BOX.y - RELU_BOX.height / 2 - 11} runs={word("ReLU")} size={12} className="reading-ink-label" />
          {shown(
            NEURON_STEP_MS.relu,
            <InkText
              x={RELU_BOX.x}
              y={RELU_BOX.y + RELU_BOX.height / 2 + 11}
              runs={number(`max(0, ${written(z)})`)}
              size={11}
              className="reading-ink-label"
            />,
          )}
        </g>

        <g data-tip="output">
          <circle cx={NEURON_OUTPUT.x} cy={NEURON_OUTPUT.y} r={NEURON_OUTPUT.r} className="reading-node" />
          {shown(
            NEURON_STEP_MS.output,
            <InkText x={NEURON_OUTPUT.x} y={NEURON_OUTPUT.y} runs={number(written(a))} className="reading-ink-number" />,
          )}
          <InkText
            x={NEURON_OUTPUT.x}
            y={NEURON_OUTPUT.y - NEURON_OUTPUT.r - 11}
            runs={word("output")}
            size={12}
            className="reading-ink-label"
          />
        </g>
      </svg>
      <figcaption>{children}</figcaption>
      <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
    </figure>
  );
}

// ── Why bend at all: a tiny network, with and without ReLU ──
// One input, two hidden neurons and an output, with its weights above the
// lines and biases under the neurons, and next to it, cause to effect, the
// graph of what comes out for every input. Switching the activation bends
// the straight line into a peak (the curve morphs); dragging along the graph
// moves the dot, and the numbers under it show the whole calculation there.

const TINY = { minX: 12, width: 453, height: 262 };
const TINY_X = { x: 36, y: 125, sub: null };
const H1 = { x: 126, y: 70, r: 19, weights: [1], bias: 1, name: "1" };
const H2 = { x: 126, y: 180, r: 19, weights: [1], bias: -1, name: "2" };
const TINY_Y = { x: 216, y: 125, r: 19, weights: [1, -2], bias: 0 };
const GRAPH = { x: 276, y: 35, size: 180 };
// What's drawn reaches a little past where the dot can go, so the dot always
// sits fully inside the frame.
const X_RANGE = [-3.4, 3.4];
const X_LIMIT = 3;
const Y_RANGE = [-1, 6.6];
const X_STEP = 0.5;
const MORPH_MS = 600;

const gx = (x) => GRAPH.x + ((x - X_RANGE[0]) / (X_RANGE[1] - X_RANGE[0])) * GRAPH.size;
const gy = (y) => GRAPH.y + GRAPH.size - ((y - Y_RANGE[0]) / (Y_RANGE[1] - Y_RANGE[0])) * GRAPH.size;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// What the tiny network does at x, with the hidden neurons' activation
// blended between none (0) and ReLU (1).
function tinyNet(x, bend) {
  const z1 = x + 1;
  const z2 = x - 1;
  const a1 = (1 - bend) * z1 + bend * relu(z1);
  const a2 = (1 - bend) * z2 + bend * relu(z2);
  return { z1, z2, a1, a2, y: a1 - 2 * a2 };
}

function TinyNetFigure() {
  const [activation, setActivation] = useState("relu");
  const [x, setX] = useState(-2);
  const [bend, setBend] = useState(1);
  const bendRef = useRef(1);
  const frameRef = useRef(0);
  const wrapRef = useRef(null);
  const { tip, tipHandlers } = useSandboxTooltip();

  // The curve bends into its new shape rather than jumping.
  const pick = (id) => {
    setActivation(id);
    cancelAnimationFrame(frameRef.current);
    const from = bendRef.current;
    const to = id === "relu" ? 1 : 0;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / MORPH_MS);
      bendRef.current = from + (to - from) * ease(t);
      setBend(bendRef.current);
      if (t < 1) frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  // Pressing on the graph moves the dot to that input (in half steps), and it
  // follows the pointer while held.
  const startDrag = (event) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    event.preventDefault();
    let pointer = [event.clientX, event.clientY];
    const move = () => {
      const [px] = toCanvasLayoutPoint(wrap, pointer[0], pointer[1]);
      const raw = X_RANGE[0] + ((px + TINY.minX - GRAPH.x) / GRAPH.size) * (X_RANGE[1] - X_RANGE[0]);
      setX(clamp(Math.round(raw / X_STEP) * X_STEP, -X_LIMIT, X_LIMIT));
    };
    move();
    let frameId = requestAnimationFrame(function follow() {
      move();
      frameId = requestAnimationFrame(follow);
    });
    const element = event.currentTarget;
    element.setPointerCapture?.(event.pointerId);
    const onMove = (e) => {
      pointer = [e.clientX, e.clientY];
    };
    const onUp = () => {
      cancelAnimationFrame(frameId);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
    };
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
  };

  const now = tinyNet(x, bend);
  const exact = tinyNet(x, activation === "relu" ? 1 : 0);
  const curve = (() => {
    const points = [];
    for (let k = 0; k <= 120; k += 1) {
      const xi = X_RANGE[0] + ((X_RANGE[1] - X_RANGE[0]) * k) / 120;
      points.push(`${gx(xi).toFixed(2)},${gy(tinyNet(xi, bend).y).toFixed(2)}`);
    }
    return `M${points.join(" L")}`;
  })();

  // The whole calculation at the dot, step by step.
  const isRelu = activation === "relu";
  // Three lines either way, so switching doesn't change its height.
  const readout = isRelu
    ? `\\begin{aligned} y &= \\text{ReLU}(${tex(x)} + 1) - 2\\,\\text{ReLU}(${tex(x)} - 1) \\\\ &= \\text{ReLU}(${tex(exact.z1)}) - 2\\,\\text{ReLU}(${tex(exact.z2)}) \\\\ &= ${tex(exact.a1)} - 2 \\times ${factor(exact.a2)} = ${tex(exact.y)} \\end{aligned}`
    : `\\begin{aligned} y &= (${tex(x)} + 1) - 2(${tex(x)} - 1) \\\\ &= ${tex(exact.z1)} - 2 \\times ${factor(exact.z2)} \\\\ &= ${tex(exact.y)} \\end{aligned}`;

  const getTipContent = (id) => {
    switch (id) {
      case "x":
        return { title: "Input", body: `The network's one input, here $x = ${tex(x)}$. Drag along the graph to change it.` };
      case "h1":
        return {
          title: "Hidden neuron 1",
          body: `It adds up $x$ times its {weight}, 1.0, plus its {bias}, 1, so its total is$$z_1 = ${tex(x)} + 1 = ${tex(exact.z1)}.$$${
            isRelu ? `ReLU turns that into $${tex(exact.a1)}$.` : "With no activation, it passes that on as it is."
          }`,
        };
      case "h2":
        return {
          title: "Hidden neuron 2",
          body: `It adds up $x$ times its {weight}, 1.0, plus its {bias}, −1, so its total is$$z_2 = ${tex(x)} - 1 = ${tex(exact.z2)}.$$${
            isRelu ? `ReLU turns that into $${tex(exact.a2)}$.` : "With no activation, it passes that on as it is."
          }`,
        };
      case "y":
        return {
          title: "Output",
          body: `It adds up the first hidden neuron times 1.0 and the second times −2.0, plus its {bias} of 0:$$y = ${tex(exact.a1)} - 2 \\times ${factor(exact.a2)} = ${tex(exact.y)}.$$`,
        };
      case "graph":
        return {
          title: "What comes out",
          body: `Across is the input $x$, and up is what the network gives back, $y$. ${
            isRelu
              ? "With ReLU, the line stays flat, climbs, then falls: a peak."
              : "With no activation, it's a straight line, whatever the weights."
          }\n\nYou can drag along the graph to move the dot.`,
        };
      default:
        return null;
    }
  };

  const neuronLinks = [
    { key: "x-h1", from: { x: TINY_X.x + SQUARE_HALF, y: TINY_X.y }, to: H1, fromR: 0, toR: H1.r, w: 1 },
    { key: "x-h2", from: { x: TINY_X.x + SQUARE_HALF, y: TINY_X.y }, to: H2, fromR: 0, toR: H2.r, w: 1 },
    { key: "h1-y", from: H1, to: TINY_Y, fromR: H1.r, toR: TINY_Y.r, w: 1 },
    { key: "h2-y", from: H2, to: TINY_Y, fromR: H2.r, toR: TINY_Y.r, w: -2 },
  ].map((edge) => {
    const line = link(edge.from, edge.to, edge.fromR, edge.toR);
    return { ...edge, line, labelAt: aboveLine(line, signedText(edge.w), 11, 0.5) };
  });
  const neuron = (node, id, nameRuns, bias, value) => (
    <g data-tip={id}>
      <circle cx={node.x} cy={node.y} r={node.r} className="reading-node" />
      <InkText x={node.x} y={node.y} runs={number(written(value))} size={13} className="reading-ink-number" />
      <InkText x={node.x} y={node.y - node.r - 11} runs={nameRuns} size={14} className="reading-ink-label" />
      <InkText
        x={node.x}
        y={node.y + node.r + 11}
        runs={[{ text: "bias ", body: true }, { text: written(bias) }]}
        size={11}
        className="reading-ink-bias"
      />
    </g>
  );

  return (
    <figure className="reading-figure">
      <div ref={wrapRef} className="reading-tiny" style={{ width: TINY.width, height: TINY.height }} data-fullscreen-ignore="">
        <svg
          width={TINY.width}
          height={TINY.height}
          viewBox={`${TINY.minX} 0 ${TINY.width} ${TINY.height}`}
          role="img"
          aria-label={`A network with one input, two hidden neurons and an output, and the graph of its output, ${isRelu ? "with ReLU, a peak" : "with no activation, a straight line"}`}
          {...tipHandlers}
        >
          {neuronLinks.map(({ key, line, w }) => (
            <line
              key={key}
              {...line}
              className={`reading-weight ${w < 0 ? "is-negative" : "is-positive"}`}
              style={{ strokeWidth: 1.2 + 0.8 * Math.abs(w) }}
            />
          ))}
          {neuronLinks.map(({ key, w, labelAt }) => (
            <InkText
              key={`label-${key}`}
              x={labelAt.x}
              y={labelAt.y}
              runs={number(signedText(w))}
              size={11}
              className={w < 0 ? "reading-ink-negative" : "reading-ink-positive"}
            />
          ))}

          <g data-tip="x">
            <rect
              x={TINY_X.x - SQUARE_HALF}
              y={TINY_X.y - SQUARE_HALF}
              width={SQUARE_HALF * 2}
              height={SQUARE_HALF * 2}
              className="reading-node"
            />
            <InkText x={TINY_X.x} y={TINY_X.y} runs={number(written(x))} size={13} className="reading-ink-number" />
            <InkText x={TINY_X.x} y={TINY_X.y - SQUARE_HALF - 11} runs={[{ text: "x", italic: true }]} size={15} className="reading-ink-label" />
          </g>
          {neuron(H1, "h1", [{ text: "h", italic: true }, { text: "1", sub: true }], H1.bias, now.a1)}
          {neuron(H2, "h2", [{ text: "h", italic: true }, { text: "2", sub: true }], H2.bias, now.a2)}
          {neuron(TINY_Y, "y", [{ text: "y", italic: true }], TINY_Y.bias, now.y)}

          {/* The graph: input across, output up. */}
          <g data-tip="graph" onPointerDown={startDrag} className="reading-tiny-graph">
            <rect x={GRAPH.x} y={GRAPH.y} width={GRAPH.size} height={GRAPH.size} className="reading-tiny-hit" />
            <line x1={GRAPH.x} x2={GRAPH.x + GRAPH.size} y1={gy(0)} y2={gy(0)} className="fold-build-zero" />
            <line x1={gx(0)} x2={gx(0)} y1={GRAPH.y} y2={GRAPH.y + GRAPH.size} className="fold-build-grid" />
            {/* Everything plotted stays inside the frame; the dot goes on top. */}
            <g clipPath="url(#reading-tiny-clip)">
              <path d={curve} className="reading-curve" />
              <line x1={gx(x)} x2={gx(x)} y1={gy(0)} y2={gy(now.y)} className="fold-slope-stem" />
            </g>
            <rect x={GRAPH.x + 1} y={GRAPH.y + 1} width={GRAPH.size - 2} height={GRAPH.size - 2} className="fold-build-frame" />
            <circle cx={gx(x)} cy={gy(now.y)} r={5.5} className="reading-dot" />
          </g>
          <defs>
            <clipPath id="reading-tiny-clip">
              <rect x={GRAPH.x + 1} y={GRAPH.y + 1} width={GRAPH.size - 2} height={GRAPH.size - 2} />
            </clipPath>
          </defs>
          <InkText x={GRAPH.x + GRAPH.size / 2 - 14} y={GRAPH.y + GRAPH.size + 16} runs={[{ text: "x", italic: true }]} size={15} className="reading-ink-label" />
          <path
            d={`M${GRAPH.x + GRAPH.size / 2 - 4} ${GRAPH.y + GRAPH.size + 16} h22 m-4.5 -3.5 l4.5 3.5 l-4.5 3.5`}
            className="reading-axis-arrow"
          />
          <InkText x={GRAPH.x - 14} y={GRAPH.y + GRAPH.size / 2 + 12} runs={[{ text: "y", italic: true }]} size={15} className="reading-ink-label" />
          <path
            d={`M${GRAPH.x - 14} ${GRAPH.y + GRAPH.size / 2 + 2} v-22 m-3.5 4.5 l3.5 -4.5 l3.5 4.5`}
            className="reading-axis-arrow"
          />
        </svg>
      </div>
      <div className="reading-tiny-readout">
        <Tex tex={readout} display />
      </div>
      <div className="reading-tiny-choice">
        <ChoiceGroup
          label="Activation function"
          tipPrefix="tiny"
          options={[
            { id: "none", label: "None" },
            { id: "relu", label: "ReLU" },
          ]}
          value={activation}
          onChange={pick}
        />
      </div>
      <figcaption>
        Switch between no activation and ReLU to watch the line bend into a peak, and drag along the graph to try
        other inputs. The line under the graph works out the network&apos;s answer at the dot.
      </figcaption>
      <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
    </figure>
  );
}

// ── Where they sit in a model ──
// A small network: inputs, two hidden layers whose every neuron bends its
// total with ReLU (its curve drawn inside), and an output that uses sigmoid.

const MODEL = { width: 444, height: 232 };
const MODEL_COLUMNS = [
  { x: 56, ys: [80, 120, 160], kind: "input", name: "inputs" },
  { x: 166, ys: [60, 100, 140, 180], kind: "hidden", name: "hidden layer", under: "ReLU" },
  { x: 276, ys: [60, 100, 140, 180], kind: "hidden", name: "hidden layer", under: "ReLU" },
  { x: 386, ys: [120], kind: "output", name: "output", under: "sigmoid" },
];
const MODEL_R = { input: 10, hidden: 13, output: 15 };

// An activation's curve, small enough to sit inside a neuron.
function glyph(fn, range) {
  const points = [];
  for (let k = 0; k <= 32; k += 1) {
    const z = -4 + (8 * k) / 32;
    const v = (fn(z) - range[0]) / (range[1] - range[0]);
    points.push(`${(-7 + (14 * k) / 32).toFixed(2)},${(5 - v * 10).toFixed(2)}`);
  }
  return `M${points.join(" L")}`;
}
const RELU_GLYPH = glyph(relu, [-0.3, 4]);
const SIGMOID_GLYPH = glyph((z) => 1 / (1 + Math.exp(-z)), [-0.05, 1.05]);

function ModelFigure() {
  const { tip, tipHandlers } = useSandboxTooltip();
  const getTipContent = (id) => {
    switch (id) {
      case "input":
        return {
          title: "Input",
          body: "An input is just a number, like a pixel's brightness or a house's size. Inputs have no activation; they're passed straight in.",
        };
      case "hidden":
        return {
          title: "Hidden neuron",
          body: "Each hidden neuron adds up what comes into it, each times its {weight}, plus its {bias}, then bends the total with ReLU before passing it on.",
        };
      case "output":
        return {
          title: "Output",
          body: "The output neuron adds up the last hidden layer the same way, then uses sigmoid to turn its total into a probability between 0 and 1, like the probability that the answer is yes.",
        };
      default:
        return null;
    }
  };
  const lines = [];
  MODEL_COLUMNS.slice(1).forEach((column, c) => {
    const before = MODEL_COLUMNS[c];
    before.ys.forEach((y0) =>
      column.ys.forEach((y1) => {
        lines.push(
          <line
            key={`${c}-${y0}-${y1}`}
            {...link({ x: before.x, y: y0 }, { x: column.x, y: y1 }, MODEL_R[before.kind], MODEL_R[column.kind])}
            className="reading-model-edge"
          />,
        );
      }),
    );
  });
  return (
    <figure className="reading-figure">
      <svg
        width={MODEL.width}
        height={MODEL.height}
        viewBox={`0 0 ${MODEL.width} ${MODEL.height}`}
        role="img"
        aria-label="A network: three inputs, two hidden layers of four neurons that each use ReLU, and one output that uses sigmoid"
        {...tipHandlers}
      >
        {lines}
        {MODEL_COLUMNS.map((column) => (
          <g key={column.x}>
            {column.ys.map((y) => (
              <g key={y} data-tip={column.kind}>
                {column.kind === "input" ? (
                  <rect x={column.x - 10} y={y - 10} width={20} height={20} className="reading-node" />
                ) : (
                  <>
                    <circle cx={column.x} cy={y} r={MODEL_R[column.kind]} className="reading-node" />
                    <path
                      d={column.kind === "output" ? SIGMOID_GLYPH : RELU_GLYPH}
                      transform={`translate(${column.x} ${y})`}
                      className="reading-glyph"
                    />
                  </>
                )}
              </g>
            ))}
            <InkText
              x={column.x}
              y={column.ys[0] - MODEL_R[column.kind] - 14}
              runs={word(column.name)}
              size={12}
              className="reading-ink-label"
            />
            {column.under ? (
              <InkText
                x={column.x}
                y={column.ys[column.ys.length - 1] + MODEL_R[column.kind] + 14}
                runs={word(column.under)}
                size={12}
                className="reading-ink-number"
              />
            ) : null}
          </g>
        ))}
      </svg>
      <figcaption>
        Every hidden neuron bends its total with ReLU before passing it on. The output neuron uses sigmoid instead,
        to turn its total into a probability between 0 and 1.
      </figcaption>
      <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
    </figure>
  );
}

// ── The common ones, side by side on the same scale ──

const GALLERY_GRAPH = { width: 140, height: 86 };
const GALLERY_Z = [-4, 4];
const GALLERY_Y = [-1.5, 4];
const GALLERY = [
  { id: "relu", formula: "\\max(0,\\ z)", text: "Keeps positives and turns negatives into 0. Most image models use it because it's quick to work out, and its slope stays 1 for every positive number, so learning signals pass straight through." },
  {
    id: "leaky",
    formula: "\\max(0.1z,\\ z)",
    text: "Like ReLU, but lets a tenth of a negative through, so a neuron's slope is never 0 and it can always keep learning.",
  },
  { id: "tanh", formula: "\\tanh(z)", text: "Squeezes everything between −1 and 1. Older language models ran their numbers through the same layer again and again, and tanh kept them from growing out of control." },
  {
    id: "sigmoid",
    formula: "\\sigma(z) = \\frac{1}{1 + e^{-z}}",
    text: "Squeezes everything between 0 and 1, so what comes out can be read as a probability. That's why it's used for yes-or-no answers.",
  },
  {
    id: "gelu",
    formula: "z\\,\\Phi(z)",
    text: "A smooth ReLU that dips a little below 0. Φ(z) is the share of a bell curve that lies below z. BERT and GPT-2 use it because it trained a little better than ReLU in models like them.",
  },
  { id: "silu", formula: "z\\,\\sigma(z)", text: "Another smooth ReLU, z times sigmoid of z. It matched or beat ReLU when tested in deep networks, and it's the one inside SwiGLU." },
];

function galleryPath(fn) {
  const toX = (z) => ((z - GALLERY_Z[0]) / (GALLERY_Z[1] - GALLERY_Z[0])) * GALLERY_GRAPH.width;
  const toY = (v) => GALLERY_GRAPH.height - ((v - GALLERY_Y[0]) / (GALLERY_Y[1] - GALLERY_Y[0])) * GALLERY_GRAPH.height;
  const points = [];
  for (let k = 0; k <= 100; k += 1) {
    const z = GALLERY_Z[0] + ((GALLERY_Z[1] - GALLERY_Z[0]) * k) / 100;
    points.push(`${toX(z).toFixed(2)},${toY(clamp(fn(z), GALLERY_Y[0] - 1, GALLERY_Y[1] + 1)).toFixed(2)}`);
  }
  return { d: `M${points.join(" L")}`, zeroX: toX(0), zeroY: toY(0) };
}

function ActivationGallery() {
  return (
    <div className="reading-gallery">
      {GALLERY.map((item) => {
        const activation = ACTIVATIONS[item.id];
        const path = galleryPath(activation.fn);
        return (
          <div key={item.id} className="reading-gallery-card">
            <span className="reading-gallery-name">{activation.label}</span>
            <svg
              width={GALLERY_GRAPH.width}
              height={GALLERY_GRAPH.height}
              viewBox={`0 0 ${GALLERY_GRAPH.width} ${GALLERY_GRAPH.height}`}
              role="img"
              aria-label={`The graph of ${activation.label}`}
            >
              <defs>
                <clipPath id={`reading-gallery-${item.id}`}>
                  <rect width={GALLERY_GRAPH.width} height={GALLERY_GRAPH.height} />
                </clipPath>
              </defs>
              <line x1={0} x2={GALLERY_GRAPH.width} y1={path.zeroY} y2={path.zeroY} className="fold-build-zero" />
              <line x1={path.zeroX} x2={path.zeroX} y1={0} y2={GALLERY_GRAPH.height} className="fold-build-grid" />
              <path d={path.d} className="reading-curve" clipPath={`url(#reading-gallery-${item.id})`} />
              <rect x={0.75} y={0.75} width={GALLERY_GRAPH.width - 1.5} height={GALLERY_GRAPH.height - 1.5} className="reading-gallery-frame" />
            </svg>
            <span className="reading-gallery-formula">
              <Tex tex={item.formula} />
            </span>
            <span className="reading-gallery-text">{item.text}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── The reading ──

export default function ActivationBasicsReading() {
  return (
    <article className="reading-article">
      <header className="reading-header">
        <h1>What&apos;s an activation function?</h1>
        <p className="reading-subtitle">And why every neural network needs one</p>
      </header>

      <P>
        {
          "In the last lesson, you stacked neurons into layers to build a network. Each neuron does something simple. It multiplies each of its inputs by a {weight}, adds them all up, adds its {bias}, and passes the result on."
        }
      </P>
      <P>
        {
          "This lesson is about one small step every neuron takes before it passes anything on. It's called the activation function, and without it, a network of any size could only ever draw a straight line."
        }
      </P>

      <h2>Two steps inside every neuron</h2>
      <P>
        {String.raw`A neuron works in two steps. First it adds up: each input times its {weight}, plus its {bias}. That total is called $z$. Then it bends $z$ with its activation function, $f$, and what comes out is what the neuron passes on:$$a = f(z).$$`}
      </P>
      <P>
        {String.raw`The simplest activation in wide use is ReLU. It keeps a positive number as it is and turns a negative one into 0:$$\text{ReLU}(z) = \max(0, z).$$Here's a neuron with two inputs that uses ReLU.`}
      </P>
      <NeuronFigure inputs={[2, 1]} name="A neuron whose total is positive">
        The inputs come in on the left, each multiplied by the weight on its line. The neuron adds them up with its
        bias, and since the total is positive, ReLU lets it through unchanged. Hover over any number to see where it
        came from, or click to watch it again.
      </NeuronFigure>
      <P>{"Now give the same neuron different inputs. This time the total comes out negative."}</P>
      <NeuronFigure inputs={[1, 2]} name="The same neuron, with a negative total">
        Same neuron, different inputs. The total is negative this time, so ReLU turns it into 0, and that 0 is what
        the neuron passes on.
      </NeuronFigure>
      <P>
        {
          "That's all an activation function is: a small rule for bending each neuron's total before it moves on. ReLU's rule is about as simple as they come, and you'll meet others below. But why bend at all?"
        }
      </P>

      <h2>Why bend at all?</h2>
      <P>
        {
          "Without an activation function, every neuron just adds things up. And when you add up things that were themselves added up, you still only get something added up. However many layers you stack, the whole network boils down to one weighted sum of its inputs, which draws a straight line, or with two inputs, a flat sheet."
        }
      </P>
      <P>
        {
          "It's like stacking ramps. Put a ramp on top of a ramp and you get a steeper ramp, but never a hill. An activation function is what lets a network build hills, bumps and curves."
        }
      </P>
      <P>
        {String.raw`Here's a tiny network to see it happen. It has one input $x$, two hidden neurons and an output. The hidden neurons add up $x + 1$ and $x - 1$, and the output adds up the first minus twice the second. With no activation, the whole thing works out to$$y = (x + 1) - 2(x - 1) = -x + 3,$$a straight line. With ReLU on the hidden neurons, it's$$y = \text{ReLU}(x + 1) - 2\,\text{ReLU}(x - 1),$$which stays at 0 until $x = -1$, climbs to a peak of 2 at $x = 1$, then falls. No straight line can do that.`}
      </P>
      <TinyNetFigure />
      <P>
        {
          "Each ReLU neuron adds one bend. With more neurons, a network can put bends wherever it needs them, and with enough of them it can follow just about any curve. You'll build curves out of bends yourself in the hands-ons."
        }
      </P>

      <h2>Where they sit in a model</h2>
      <P>
        {
          "In a network, the activation sits inside every hidden neuron, right after its sum. Each layer adds up, bends and passes on, and the next layer does the same with what it gets."
        }
      </P>
      <ModelFigure />
      <P>
        {
          "The last layer is often different, because its job is to give the answer in the right form. For a yes-or-no question, the answer should be a probability, so the last layer uses sigmoid, which turns any total into a probability between 0 and 1. For picking one of many classes, exactly one class is right, so their probabilities have to add up to 1, and softmax turns a list of totals into probabilities that do. And for predicting a plain number, like a price or a temperature, the last layer uses no activation at all. The answer could be any size, and a temperature could even be negative, so bending the total would only get in the way: sigmoid would squeeze every answer between 0 and 1, and ReLU would rule out anything below 0. Left unbent, the last neuron's total can land anywhere on the answer's scale."
        }
      </P>
      <P>
        {
          "Bigger models follow the same pattern, for the same reason: without a bend between them, any stack of layers would add up to a single weighted sum. Image models put an activation after each of their filtering layers, and the language models behind chatbots put one in the middle of every layer. You'll meet the one most of them use today, SwiGLU, at the end of this lesson."
        }
      </P>

      <h2>Why it matters which one</h2>
      <P>{"Picking an activation sounds like a small detail, but it shapes three big things."}</P>
      <h3>What the network can draw</h3>
      <P>
        {
          "ReLU bends with a sharp corner, so a ReLU network builds its answers out of straight pieces, a bit like folding paper. Smooth activations like tanh and GELU bend gently, so the pieces blend into curves."
        }
      </P>
      <h3>How well it learns</h3>
      <P>
        {
          "A network learns by sending a signal back through every neuron, telling each one how to change. That signal gets scaled by the activation's slope on the way through, so where an activation is flat, only a small part of it gets past. Sigmoid is nearly flat at both ends, and in a deep network the signal shrinks a little more at every layer, until it's too small to change the first layers by much. That's a big part of why ReLU, whose slope is 1 for every positive number, took over in the early 2010s. You'll look at slopes yourself in Hands-On 1."
        }
      </P>
      <h3>What the answer looks like</h3>
      <P>
        {
          "The last layer's activation decides the shape of the answer: a probability between 0 and 1, a set of probabilities that add up to 1, or any number at all."
        }
      </P>
      <P>
        {
          "Knowing them pays off when you read about a model and it says it uses GELU, when a network won't learn and you need to guess why, and when you build one yourself."
        }
      </P>

      <h2>The common ones</h2>
      <P>
        {
          "Here are the activations you'll see most, all on the same scale so you can compare them. Across, $z$ runs from −4 to 4, and up is what comes out."
        }
      </P>
      <ActivationGallery />

      <h2>What&apos;s ahead</h2>
      <P>
        {
          "Next, Lecture 1 walks through the common activations. Two readings then look closer at them and at why bending helps, and a second lecture follows. In the hands-ons, you'll look at each activation's slope, watch a network fold a line and then a sheet to sort points, and build those folds yourself. The lesson ends with SwiGLU, the activation inside today's language models."
        }
      </P>
    </article>
  );
}
