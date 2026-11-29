import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  DATASETS,
  DATASET_IDS,
  countLinearRegions,
  createModel,
  createRng,
  getAccuracy,
  trainSteps,
} from "./foldNet";
import { FOLD_COLORS, drawInputSpace, drawNeuronSurface } from "./foldRender";

const EXTENT = 1.2;
const STEPS_PER_FRAME = 2;
const LEARNING_RATE = 0.03;
const MAX_STEPS = 6000;
const FIT_LOSS = 0.01;
const STATS_EVERY_FRAMES = 6;
const FOLD_ANIMATION_MS = 1100;

const ACTIVATION_SHORT_LABELS = { leaky: "Leaky" };

const ACTIVATION_NOTES = {
  none:
    "No activation: each layer is a flat plane, and planes stacked on planes are still one flat plane. However deep the network, it can only cut with one straight line.",
  relu:
    "ReLU keeps the part of each neuron's plane above zero and flattens the rest, creasing space along a straight line. Later layers fold the already-folded sheet, so their creases bend.",
  leaky:
    "Leaky ReLU tilts the negative side to a shallow slope instead of flattening it. The crease is still there, but nothing gets squashed to zero.",
  tanh:
    "Tanh bends each plane into a smooth S-shaped ramp instead of creasing it, so the boundary curves without sharp corners and there are no flat pieces to count.",
  sigmoid:
    "Sigmoid also bends smoothly, but it squashes every neuron into 0 to 1, so its sheets are flatter and it learns more slowly.",
};

function getStatusText(stats, activationId) {
  switch (stats.status) {
    case "fit":
      return `Separated in ${stats.step.toLocaleString()} steps`;
    case "stuck":
      return activationId === "none"
        ? "Stuck: a flat plane can't separate these points"
        : "Stuck: try more layers or press Reset";
    case "limit":
      return "Stopped at the step limit";
    case "paused":
      return "Paused";
    default:
      return "Training…";
  }
}

function getNeuronLabel(selected, outputLayer) {
  if (selected.layer === outputLayer) return "Output";
  return `Layer ${selected.layer + 1} · Neuron ${selected.index + 1}`;
}

// Segments sit on a 6-column grid so 4 options make 2 rows of 2 and 5 options
// make a row of 3 over a row of 2, with no empty cells.
function getSegmentSpan(index, count) {
  if (count <= 3) return 6 / count;
  if (count === 5) return index < 3 ? 2 : 3;
  return count === 4 ? 3 : 2;
}

function SegmentedControl({ label, options, value, onChange }) {
  return (
    <div className="fold-sandbox-field" role="group" aria-label={label}>
      <span className="fold-sandbox-field-label">{label}</span>
      <div className="fold-sandbox-segments">
        {options.map((option, index) => (
          <button
            key={option.id}
            type="button"
            className={`fold-sandbox-segment${option.id === value ? " is-active" : ""}`}
            style={{ gridColumn: `span ${getSegmentSpan(index, options.length)}` }}
            aria-pressed={option.id === value}
            title={option.title}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }) {
  return (
    <div className="fold-sandbox-field" role="group" aria-label={label}>
      <span className="fold-sandbox-field-label">{label}</span>
      <div className="fold-sandbox-stepper">
        <button
          type="button"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <span aria-live="polite">{value}</span>
        <button
          type="button"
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

// Small wiring diagram of the network. Hidden and output neurons are buttons
// that choose which neuron the 3D view shows.
function NetworkDiagram({ model, selected, onSelect }) {
  const width = 220;
  const height = 92;
  const columns = model.sizes.length;
  const widest = Math.max(...model.sizes);
  const spacing = Math.min(18, (height - 24) / Math.max(1, widest - 1));
  const radius = Math.min(6.5, spacing * 0.42);
  const xOf = (column) => 14 + (column * (width - 28)) / (columns - 1);
  const yOf = (index, count) => (height - 14) / 2 + (index - (count - 1) / 2) * spacing;

  const edges = [];
  model.layers.forEach((layer, l) => {
    for (let j = 0; j < layer.fanOut; j += 1) {
      for (let i = 0; i < layer.fanIn; i += 1) {
        const weight = layer.W[j * layer.fanIn + i];
        const strength = Math.min(1, Math.abs(weight) / 2);
        edges.push(
          <line
            key={`${l}-${j}-${i}`}
            x1={xOf(l)}
            y1={yOf(i, layer.fanIn)}
            x2={xOf(l + 1)}
            y2={yOf(j, layer.fanOut)}
            stroke={FOLD_COLORS.ink}
            strokeOpacity={0.18 + 0.6 * strength}
            strokeWidth={0.5 + 1.9 * strength}
            strokeDasharray={weight < 0 ? "3 2" : undefined}
          />
        );
      }
    }
  });

  return (
    <svg
      className="fold-sandbox-diagram"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label="Network diagram. Choose a neuron to inspect."
    >
      {edges}
      {[0, 1].map((i) => (
        <g key={`input-${i}`}>
          <rect
            x={xOf(0) - radius}
            y={yOf(i, 2) - radius}
            width={radius * 2}
            height={radius * 2}
            rx={2}
            fill={FOLD_COLORS.paper}
            stroke={FOLD_COLORS.ink}
            strokeWidth={1.4}
          />
        </g>
      ))}
      {model.layers.map((layer, l) =>
        Array.from({ length: layer.fanOut }, (_, j) => {
          const isSelected = selected.layer === l && selected.index === j;
          const label =
            l === model.layers.length - 1 ? "Output" : `Layer ${l + 1}, neuron ${j + 1}`;
          return (
            <circle
              key={`${l}-${j}`}
              className="fold-sandbox-diagram-node"
              cx={xOf(l + 1)}
              cy={yOf(j, layer.fanOut)}
              r={radius}
              fill={isSelected ? FOLD_COLORS.highlight : FOLD_COLORS.paper}
              stroke={FOLD_COLORS.ink}
              strokeWidth={1.6}
              role="button"
              tabIndex={0}
              aria-label={label}
              aria-pressed={isSelected}
              onClick={() => onSelect({ layer: l, index: j })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect({ layer: l, index: j });
                }
              }}
            >
              <title>{label}</title>
            </circle>
          );
        })
      )}
      {model.sizes.map((_, column) => (
        <text
          key={`label-${column}`}
          x={xOf(column)}
          y={height - 2}
          textAnchor="middle"
          className="fold-sandbox-diagram-label"
        >
          {column === 0 ? "In" : column === columns - 1 ? "Out" : `L${column}`}
        </text>
      ))}
    </svg>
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

  const planeCanvasRef = useRef(null);
  const surfaceCanvasRef = useRef(null);
  const fieldCanvasRef = useRef(null);
  const stageRef = useRef(null);
  const viewRef = useRef({ yaw: -0.72, elevation: 0.44 });
  const dragRef = useRef(null);
  const foldAnimationRef = useRef(0);
  const lossHistoryRef = useRef([]);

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
    drawNeuronSurface(canvas, {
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
    return drawInputSpace(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      fieldCanvas: fieldCanvasRef.current,
    });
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

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      drawPlane();
      drawSurface();
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [drawPlane, drawSurface]);

  useEffect(() => () => cancelAnimationFrame(foldAnimationRef.current), []);

  const isFinished = !isTraining && (stats.status === "fit" || stats.status === "limit");

  const handleTrainToggle = () => {
    if (isTraining) {
      setIsTraining(false);
      setStats((current) => ({ ...current, status: "paused" }));
      return;
    }
    if (isFinished) {
      setSeed((current) => current + 1);
      return;
    }
    lossHistoryRef.current = [];
    setStats((current) => ({ ...current, status: "training" }));
    setIsTraining(true);
  };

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

  const handleSurfacePointerDown = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, ...viewRef.current };
  };

  const handleSurfacePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    viewRef.current = {
      yaw: drag.yaw + (event.clientX - drag.x) * 0.01,
      elevation: Math.min(1.5, Math.max(0.12, drag.elevation + (event.clientY - drag.y) * 0.008)),
    };
    drawSurface();
  };

  const handleSurfacePointerUp = (event) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const isOutputSelected = safeSelected.layer === outputLayer;
  const activation = ACTIVATIONS[activationId];
  const regionsText =
    stats.regions === null ? (activation.creases ? "…" : "Smooth") : stats.regions.toLocaleString();

  // Layout (see README.md): the cause (one neuron's fold) on the left, an
  // arrow, its effect (the input space) on the right, and every control in a
  // bottom-aligned rail on the right so nothing sits under the projector rope.
  return (
    <div className="fold-sandbox" role="group" aria-label="Folding space sandbox">
      <div className="fold-sandbox-stage" ref={stageRef}>
        <figure className="fold-sandbox-panel">
          <figcaption className="fold-sandbox-panel-head">
            <span className="fold-sandbox-panel-title">{getNeuronLabel(safeSelected, outputLayer)}</span>
            <span className="fold-sandbox-hint">Drag to rotate</span>
          </figcaption>
          <div className="fold-sandbox-canvas-shell">
            <canvas
              ref={surfaceCanvasRef}
              className="fold-sandbox-canvas is-draggable"
              role="img"
              aria-label={`3D view of ${getNeuronLabel(safeSelected, outputLayer)}`}
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerUp}
            />
          </div>
          <div className="fold-sandbox-panel-foot">
            {isOutputSelected || activation.isLinear ? (
              <p className="fold-sandbox-fold-note">
                {isOutputSelected
                  ? "The boundary is where this sheet crosses zero."
                  : "No activation, so this plane never folds."}
              </p>
            ) : (
              <div className="fold-sandbox-fold">
                <button type="button" className="fold-sandbox-button" onClick={animateFold}>
                  {foldT > 0.5 ? "Unfold" : "Fold"}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={foldT}
                  aria-label="Fold amount: 0 is before the activation, 1 is after"
                  onChange={(event) => {
                    cancelAnimationFrame(foldAnimationRef.current);
                    setFoldT(Number(event.target.value));
                  }}
                />
                <span className="fold-sandbox-fold-label">
                  {foldT < 0.02 ? "Before" : foldT > 0.98 ? "After" : "Folding"}
                </span>
              </div>
            )}
          </div>
        </figure>

        <svg className="fold-sandbox-arrow" viewBox="0 0 40 14" aria-hidden="true">
          <path d="M2 7 H36 M29 1.5 L37 7 L29 12.5" />
        </svg>

        <figure className="fold-sandbox-panel">
          <figcaption className="fold-sandbox-panel-head">
            <span className="fold-sandbox-panel-title">Input space</span>
          </figcaption>
          <div className="fold-sandbox-canvas-shell">
            <canvas
              ref={planeCanvasRef}
              className="fold-sandbox-canvas"
              role="img"
              aria-label="Input space with the network's creases, decision boundary, and data points"
            />
          </div>
          <div className="fold-sandbox-panel-foot">
            <p className="fold-sandbox-legend">
              <span>
                <i className="is-crease" /> Crease
              </span>
              <span>
                <i className="is-selected" /> Selected
              </span>
              <span>
                <i className="is-boundary" /> Boundary
              </span>
            </p>
          </div>
        </figure>
      </div>

      <div className="fold-sandbox-rail">
        <SegmentedControl
          label="Data"
          value={datasetId}
          onChange={setDatasetId}
          options={DATASET_IDS.map((id) => ({ id, label: DATASETS[id].label }))}
        />
        <SegmentedControl
          label="Activation"
          value={activationId}
          onChange={setActivationId}
          options={ACTIVATION_IDS.map((id) => ({
            id,
            label: ACTIVATION_SHORT_LABELS[id] ?? ACTIVATIONS[id].label,
            title: ACTIVATIONS[id].label,
          }))}
        />
        <div className="fold-sandbox-rail-row">
          <Stepper label="Layers" value={depth} min={1} max={4} onChange={setDepth} />
          <Stepper label="Neurons" value={width} min={2} max={8} onChange={setWidth} />
        </div>
        <div className="fold-sandbox-actions">
          <button type="button" className="fold-sandbox-button is-primary" onClick={handleTrainToggle}>
            {isTraining ? "Pause" : isFinished ? "Train again" : "Train"}
          </button>
          <button
            type="button"
            className="fold-sandbox-button"
            onClick={() => setSeed((current) => current + 1)}
            title="Start over from new random weights"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="fold-sandbox-footer">
        <NetworkDiagram model={model} selected={safeSelected} onSelect={setSelected} />
        <div className="fold-sandbox-readout">
          <dl className="fold-sandbox-stats">
            <div title="Flat pieces the creases cut the plane into">
              <dt>Regions</dt>
              <dd>{regionsText}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>{stats.accuracy === null ? "…" : `${Math.round(stats.accuracy * 100)}%`}</dd>
            </div>
            <div>
              <dt>Step</dt>
              <dd>{stats.step.toLocaleString()}</dd>
            </div>
          </dl>
          <p className="fold-sandbox-status">{getStatusText(stats, activationId)}</p>
          <p className="fold-sandbox-note">{ACTIVATION_NOTES[activationId]}</p>
        </div>
      </div>
    </div>
  );
}

export default FoldingSandbox;
