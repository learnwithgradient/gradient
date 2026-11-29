import { ACTIVATIONS, evaluateGrid, getNeuronInput, sigmoid, zeroContour } from "./foldNet";

// Fallbacks only: the real values are the site's color tokens in
// Navbar.css (:root), read by siteColors() below.
export const FOLD_COLORS = {
  font: "sans-serif",
  ink: "#1f1c18",
  paper: "#f7f3ea",
  classA: "#d99a1e",
  classB: "#7a4f9a",
  highlight: "#1a9bb8",
};

// The site's color tokens, so the sandbox always matches the rest of the site.
export function siteColors() {
  if (typeof window === "undefined") return { ...FOLD_COLORS };
  const style = getComputedStyle(document.documentElement);
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  return {
    ink: read("--line", FOLD_COLORS.ink),
    paper: read("--surface", FOLD_COLORS.paper),
    classA: read("--class-a", FOLD_COLORS.classA),
    classB: read("--class-b", FOLD_COLORS.classB),
    highlight: read("--highlight", FOLD_COLORS.highlight),
    font: read("--font-body", "sans-serif"),
  };
}

const PAPER_RGB = [247, 243, 234];
const FOLDED_RGB = [196, 181, 155];

function hexToRgb(hex) {
  const value = parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixHex(from, to, amount) {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * amount)).join(",")})`;
}

// Colors for one draw: the site's tokens, with the class pair optionally
// swapped (the palette comparison page does that). Each data point is a
// lighter tint of its class color with a darker border of the same hue.
function resolvePalette(palette) {
  const site = siteColors();
  const classA = palette?.classA ?? site.classA;
  const classB = palette?.classB ?? site.classB;
  return {
    ...site,
    highlight: palette?.highlight ?? site.highlight,
    classA,
    classB,
    classARgb: hexToRgb(classA),
    classBRgb: hexToRgb(classB),
    dotFillA: mixHex(classA, site.paper, 0.3),
    dotFillB: mixHex(classB, site.paper, 0.3),
    dotEdgeA: mixHex(classA, site.ink, 0.38),
    dotEdgeB: mixHex(classB, site.ink, 0.38),
  };
}

const FIELD_RES = 96;

// Both views mark the input square the same way (the same grid lines at the
// same input coordinates, the same points, the same frame), so the 3D sheet
// reads as the 2D plot lifted off the page.
const GRID_STEP = 0.4;
const GRID_STROKE = "rgba(31, 28, 24, 0.2)";
const GRID_WIDTH = 1;
const FRAME_WIDTH = 2;
const POINT_RADIUS = 3.2;
const POINT_STROKE_WIDTH = 1.1;
// The decision line and the selected crease share the frame's weight, so no
// line inside a view looks heavier than the view's own border.
const BOUNDARY_WIDTH = FRAME_WIDTH;
const CREASE_WIDTH = FRAME_WIDTH;
// Axis labels are typeset the way LaTeX sets them, in KaTeX's fonts: an
// italic math x with a smaller upright subscript ($x_1$), and upright digits.
// The whole label (subscript included) is centered on its point, by its ink.
export const MATH_LABEL_SIZE = 15;
const MATH_SUB_SCALE = 0.7; // LaTeX's script size
const MATH_SUB_DROP = 0.15; // how far a subscript sits below the baseline, in em

// Ink metrics of the glyphs labels use, measured from KaTeX's fonts, as
// fractions of the font size: advance width, ink left and right of the
// origin, and ink above and below the baseline.
const MATH_GLYPHS = {
  x: { width: 0.572, left: 0.035, right: 0.522, ascent: 0.442, descent: 0.011 }, // KaTeX_Math italic
  0: { width: 0.5, left: 0.039, right: 0.46, ascent: 0.666, descent: 0.022 }, // KaTeX_Main
  1: { width: 0.5, left: 0.083, right: 0.427, ascent: 0.666, descent: 0 },
  2: { width: 0.5, left: 0.05, right: 0.449, ascent: 0.666, descent: 0 },
};

// Where to put a math label's base and subscript (their text origins on the
// baseline, relative to the point the label is centered on) so the label's
// ink, both pieces together, is centered on that point.
export function layoutMathLabel({ base, sub }, size = MATH_LABEL_SIZE) {
  const b = MATH_GLYPHS[base] ?? MATH_GLYPHS.x;
  let left = b.left;
  let right = b.right;
  let top = -b.ascent;
  let bottom = b.descent;
  const subX = b.width;
  const subY = MATH_SUB_DROP;
  if (sub) {
    const g = MATH_GLYPHS[sub] ?? MATH_GLYPHS[1];
    left = Math.min(left, subX + g.left * MATH_SUB_SCALE);
    right = Math.max(right, subX + g.right * MATH_SUB_SCALE);
    top = Math.min(top, subY - g.ascent * MATH_SUB_SCALE);
    bottom = Math.max(bottom, subY + g.descent * MATH_SUB_SCALE);
  }
  const dx = -(left + right) / 2;
  const dy = -(top + bottom) / 2;
  return {
    base: { x: dx * size, y: dy * size, size },
    sub: sub ? { x: (dx + subX) * size, y: (dy + subY) * size, size: size * MATH_SUB_SCALE } : null,
    halfWidth: ((right - left) / 2) * size,
    halfHeight: ((bottom - top) / 2) * size,
  };
}

// Draws a run of math the way LaTeX sets it: each piece upright (KaTeX_Main,
// for names like ReLU and brackets) or italic (KaTeX_Math, for variables like
// z), centered as a whole on (x, y) by its ink. Measured at draw time.
export function drawMathRuns(ctx, runs, x, y, size = MATH_LABEL_SIZE, halo = null) {
  const fontOf = (run) =>
    run.italic ? `italic ${size}px KaTeX_Math, serif` : `${size}px KaTeX_Main, serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  let advance = 0;
  let left = Infinity;
  let right = -Infinity;
  let ascent = 0;
  let descent = 0;
  const placed = runs.map((run) => {
    ctx.font = fontOf(run);
    const m = ctx.measureText(run.text);
    const at = advance;
    left = Math.min(left, at - m.actualBoundingBoxLeft);
    right = Math.max(right, at + m.actualBoundingBoxRight);
    ascent = Math.max(ascent, m.actualBoundingBoxAscent);
    descent = Math.max(descent, m.actualBoundingBoxDescent);
    advance += m.width;
    return { run, at };
  });
  const originX = x - (left + right) / 2;
  const baseline = y + (ascent - descent) / 2;
  placed.forEach(({ run, at }) => {
    ctx.font = fontOf(run);
    if (halo) strokeHalo(ctx, run.text, originX + at, baseline, halo);
    ctx.fillText(run.text, originX + at, baseline);
  });
  return { halfWidth: (right - left) / 2, halfHeight: (ascent + descent) / 2 };
}

// A paper-colored outline drawn under a label's text, so any line passing
// behind the label breaks around it instead of running through it.
function strokeHalo(ctx, text, x, y, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = LABEL_HALO_WIDTH;
  ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  ctx.restore();
}

export function drawMathLabel(ctx, label, x, y, size = MATH_LABEL_SIZE, halo = null) {
  const layout = layoutMathLabel(label, size);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = label.upright
    ? `${size}px KaTeX_Main, serif`
    : `italic ${size}px KaTeX_Math, serif`;
  if (halo) strokeHalo(ctx, label.base, x + layout.base.x, y + layout.base.y, halo);
  ctx.fillText(label.base, x + layout.base.x, y + layout.base.y);
  if (layout.sub) {
    ctx.font = `${layout.sub.size}px KaTeX_Main, serif`;
    if (halo) strokeHalo(ctx, label.sub, x + layout.sub.x, y + layout.sub.y, halo);
    ctx.fillText(label.sub, x + layout.sub.x, y + layout.sub.y);
  }
  return layout;
}

// Axis labels and arrows in the 3D view.
const AXIS_INK = "rgba(31, 28, 24, 0.7)";
const AXIS_WIDTH = 1.2;
const AXIS_HEAD = 5;
// The axes meet at the zero plane's corner between the x₁ edge (front) and the
// x₂ edge (left), like a 3D plot's origin corner: the height axis stands there.
const AXIS_CORNER = -1;
// How far (in radians of elevation) before straight-down the height axis
// starts fading out.
const HEIGHT_AXIS_FADE = 0.35;
const LABEL_HALO_WIDTH = 5;
// The input square's axis labels, in screen pixels (see .fold-sandbox-axis in
// FoldingSandbox.css), so both views' x₁ and x₂ look and sit the same: the
// gap from the edge, the gap between label and arrow, and the arrow's box
// (28 × 10, its line running from 1 to 26 with a head 4.5 back and 3.5 out).
const EDGE_LABEL_GAP = 9;
const EDGE_LABEL_ARROW_GAP = 4;
const EDGE_ARROW_BOX_LENGTH = 28;
const EDGE_ARROW_BOX_THICKNESS = 10;
const EDGE_ARROW_INSET = 1;
const EDGE_ARROW_TIP_INSET = 2;
const EDGE_ARROW_HEAD = Math.hypot(4.5, 3.5);
const EDGE_ARROW_HEAD_ANGLE = Math.atan2(3.5, 4.5);
// "corner" axis style: how far past the zero plane's edges the x₁ and x₂ axes
// run (in sheet units), and the gap between an arrow's tip and its label.
const CORNER_AXIS_TIP = 1.2;
const TIP_LABEL_GAP = 13;
const AXIS_TOP_ABOVE_SHEET = 0.3; // how far the height axis's tip rises past the sheet's highest possible point
const AXIS_OVERSHOOT = 0.08; // how far the height axis reaches past the sheet's lowest point
const ZERO_LABEL_GAP = 12; // layout pixels outside the zero plane's corner
const HEIGHT_LABEL_GAP = 13; // layout pixels above the height axis's tip
const HEIGHT_LABEL_HALF_WIDTH = 46; // room kept for the widest height label
// The height axis's label once the sheet is folded, per activation.
const activationOfZ = (name, italic = false) => [
  { text: name, italic },
  { text: "(" },
  { text: "z", italic: true },
  { text: ")" },
];
const HEIGHT_LABELS = {
  relu: activationOfZ("ReLU"),
  leaky: activationOfZ("LeakyReLU"),
  tanh: activationOfZ("tanh"),
  sigmoid: activationOfZ("σ", true),
};
// Other neurons' creases are thin and dashed; the selected one is solid cyan.
const OTHER_CREASE_DASH = [4, 3];
// Surface cells per grid square; the sheet's grid lines land on cell edges.
const SURFACE_CELLS_PER_GRID = 6;

function drawPoint(ctx, x, y, label, colors) {
  ctx.beginPath();
  ctx.arc(x, y, POINT_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = label ? colors.dotFillA : colors.dotFillB;
  ctx.fill();
  ctx.lineWidth = POINT_STROKE_WIDTH;
  ctx.strokeStyle = label ? colors.dotEdgeA : colors.dotEdgeB;
  ctx.stroke();
}

// Drawing happens in layout units (the canvas's size before the sandbox is
// scaled), so line widths and dots scale along with everything else. The
// backing store follows the on-screen size, so it stays sharp at any scale.
export function prepareCanvas(canvas) {
  const layoutWidth = Math.max(1, canvas.offsetWidth);
  const layoutHeight = Math.max(1, canvas.offsetHeight);
  const onScreenScale = canvas.getBoundingClientRect().width / layoutWidth || 1;
  const pixelRatio = onScreenScale * (window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(layoutWidth * pixelRatio));
  const height = Math.max(1, Math.round(layoutHeight * pixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(width / layoutWidth, 0, 0, height / layoutHeight, 0, 0);
  return { ctx, width: layoutWidth, height: layoutHeight };
}

// Joins contour segments that share an end into polylines ([[x, y], ...]),
// so a dash pattern runs along a whole line instead of restarting on each
// tiny segment (which makes dashes look solid).
function chainSegments(segments) {
  const count = segments.length / 4;
  const key = (x, y) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;
  const pointOf = (segment, end) => [segments[segment * 4 + end * 2], segments[segment * 4 + end * 2 + 1]];
  const ends = new Map();
  for (let segment = 0; segment < count; segment += 1) {
    for (let end = 0; end < 2; end += 1) {
      const k = key(...pointOf(segment, end));
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push(segment * 2 + end);
    }
  }
  const used = new Uint8Array(count);
  // Follows unused segments from a point, collecting the points it reaches.
  const follow = (point) => {
    const reached = [];
    let current = point;
    for (;;) {
      const next = (ends.get(key(...current)) || []).find((id) => !used[id >> 1]);
      if (next === undefined) return reached;
      used[next >> 1] = 1;
      current = pointOf(next >> 1, 1 - (next & 1));
      reached.push(current);
    }
  };
  const lines = [];
  for (let segment = 0; segment < count; segment += 1) {
    if (used[segment]) continue;
    used[segment] = 1;
    const start = pointOf(segment, 0);
    const end = pointOf(segment, 1);
    const backward = follow(start).reverse();
    lines.push([...backward, start, end, ...follow(end)]);
  }
  return lines;
}

// Strokes contour segments as continuous lines, mapped to the screen by toScreen.
function strokeContour(ctx, segments, toScreen) {
  ctx.beginPath();
  chainSegments(segments).forEach((line) => {
    line.forEach(([x, y], k) => {
      const [sx, sy] = toScreen(x, y);
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
  });
  ctx.stroke();
}

// Input space: class shading, every hidden neuron's crease, the selected
// neuron's crease, the decision boundary, and the data.
export function drawInputSpace(canvas, { model, points, extent, selected, fieldCanvas, palette }) {
  const colors = resolvePalette(palette);
  const { ctx, width, height } = prepareCanvas(canvas);
  const size = Math.min(width, height);
  const left = (width - size) / 2;
  const top = (height - size) / 2;
  const toScreen = (x, y) => [
    left + ((x + extent) / (2 * extent)) * size,
    top + ((extent - y) / (2 * extent)) * size,
  ];

  ctx.clearRect(0, 0, width, height);
  const grid = evaluateGrid(model, extent, FIELD_RES);
  const logits = grid.pre[grid.pre.length - 1];

  // Class shading: how confident the network is at each spot.
  fieldCanvas.width = FIELD_RES;
  fieldCanvas.height = FIELD_RES;
  const fieldCtx = fieldCanvas.getContext("2d");
  const image = fieldCtx.createImageData(FIELD_RES, FIELD_RES);
  for (let row = 0; row < FIELD_RES; row += 1) {
    for (let col = 0; col < FIELD_RES; col += 1) {
      const p = sigmoid(logits[row * FIELD_RES + col]);
      const rgb = p > 0.5 ? colors.classARgb : colors.classBRgb;
      const strength = 0.1 + 0.32 * Math.abs(2 * p - 1);
      const offset = ((FIELD_RES - 1 - row) * FIELD_RES + col) * 4;
      for (let c = 0; c < 3; c += 1) {
        image.data[offset + c] = PAPER_RGB[c] + (rgb[c] - PAPER_RGB[c]) * strength;
      }
      image.data[offset + 3] = 255;
    }
  }
  fieldCtx.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fieldCanvas, left, top, size, size);

  // Everything inside the plot is clipped to it so no line, cap or point
  // bleeds past the frame, which is drawn last.
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, size, size);
  ctx.clip();

  // The shared grid.
  ctx.lineWidth = GRID_WIDTH;
  ctx.strokeStyle = GRID_STROKE;
  ctx.beginPath();
  const gridLines = Math.round((2 * extent) / GRID_STEP);
  for (let k = 1; k < gridLines; k += 1) {
    const v = -extent + k * GRID_STEP;
    const [gx] = toScreen(v, 0);
    const [, gy] = toScreen(0, v);
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, top + size);
    ctx.moveTo(left, gy);
    ctx.lineTo(left + size, gy);
  }
  ctx.stroke();

  const activation = ACTIVATIONS[model.activation];
  const hiddenLayers = model.layers.slice(0, -1);

  // Every hidden neuron's crease: where its input crosses zero. Dashed, so
  // they never read as the grid's solid lines.
  if (!activation.isLinear) {
    ctx.strokeStyle = "rgba(31, 28, 24, 0.32)";
    ctx.lineWidth = 1;
    ctx.setLineDash(OTHER_CREASE_DASH);
    hiddenLayers.forEach((layer, l) => {
      for (let j = 0; j < layer.fanOut; j += 1) {
        strokeContour(ctx, zeroContour(grid.pre[l], FIELD_RES, extent, layer.fanOut, j), toScreen);
      }
    });
    ctx.setLineDash([]);
  }

  if (selected.layer < hiddenLayers.length && !activation.isLinear) {
    const layer = model.layers[selected.layer];
    ctx.strokeStyle = colors.highlight;
    ctx.lineWidth = CREASE_WIDTH;
    strokeContour(
      ctx,
      zeroContour(grid.pre[selected.layer], FIELD_RES, extent, layer.fanOut, selected.index),
      toScreen
    );
  }

  // Decision boundary.
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = BOUNDARY_WIDTH;
  ctx.lineCap = "round";
  strokeContour(ctx, zeroContour(logits, FIELD_RES, extent), toScreen);

  points.forEach((point) => {
    const [px, py] = toScreen(point.x, point.y);
    drawPoint(ctx, px, py, point.label, colors);
  });

  ctx.restore();

  ctx.lineWidth = FRAME_WIDTH;
  ctx.strokeStyle = colors.ink;
  ctx.strokeRect(left + FRAME_WIDTH / 2, top + FRAME_WIDTH / 2, size - FRAME_WIDTH, size - FRAME_WIDTH);

  return grid;
}

const SHEET_MAX_HEIGHT = 0.7;

// Camera: yaw spins around the vertical axis, elevation tilts toward a top-down
// view. The scale never changes with the angle, so turning the sheet never
// makes it grow or shrink. It's `unitScale` (layout pixels per unit) when
// given, which the sandbox sets so the sheet is exactly as big as the input
// square beside it; otherwise it's set so the box the sheet can occupy (the
// unit square with heights up to ±SHEET_MAX_HEIGHT) fits the canvas at every
// angle. Seen from any yaw the square spans at most ±√2 across, and from any
// elevation the box spans at most ±√(2 + SHEET_MAX_HEIGHT²) up and down.
export const SURFACE_HALF_ACROSS = Math.SQRT2;
export const SURFACE_HALF_UP = Math.hypot(Math.SQRT2, SHEET_MAX_HEIGHT);

function makeProjector(yaw, elevation, width, height, unitScale) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosElev = Math.cos(elevation);
  const sinElev = Math.sin(elevation);
  const view = (x, y, h) => {
    const rx = x * cosYaw - y * sinYaw;
    const ry = x * sinYaw + y * cosYaw;
    return { rx, up: ry * sinElev + h * cosElev, depth: ry * cosElev - h * sinElev };
  };

  const scale =
    unitScale ||
    Math.min((width * 0.98) / (2 * SURFACE_HALF_ACROSS), (height * 0.98) / (2 * SURFACE_HALF_UP));
  // The box is symmetric around its center, so its picture is centered too.
  const cx = width / 2;
  const cy = height / 2;

  const project = (x, y, h) => {
    const { rx, up, depth } = view(x, y, h);
    return [cx + rx * scale, cy - up * scale, depth];
  };
  project.scale = scale;
  return project;
}

function shade(rgb, brightness) {
  return `rgb(${rgb.map((c) => Math.round(Math.min(255, c * brightness))).join(",")})`;
}

// One neuron's value drawn as a sheet over the input square. For a hidden
// neuron, `foldT` blends its raw input (a flat or already-creased sheet) into
// its activation, so the part below zero visibly folds flat.
export function drawNeuronSurface(
  canvas,
  {
    model,
    points,
    extent,
    selected,
    foldT,
    yaw,
    elevation,
    palette,
    unitScale,
    zeroPlane = 0,
    // How the axis labels avoid running into each other: "edges-halo" (the
    // sandbox's: x₁ and x₂ beside their edges, with a paper halo behind every
    // label so lines behind it break around the text), "edges" (no halo),
    // "corner" (x₁ and x₂ axes run along the zero plane's edges from the
    // height axis's corner, labelled at their tips, like a classic 3D plot),
    // or "corner-halo". /dev/axis-labels compares them.
    axisStyle = "edges-halo",
  }
) {
  const colors = resolvePalette(palette);
  const { ctx, width, height } = prepareCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  const project = makeProjector(yaw, elevation, width, height, unitScale);
  // Looking straight down, the height axis would point right at you, so it
  // and its labels (the 0 and the height label) fade out as the view gets
  // there.
  const heightAxisAlpha = Math.min(1, Math.max(0, (Math.PI / 2 - elevation) / HEIGHT_AXIS_FADE));
  const isOutput = selected.layer === model.layers.length - 1;
  const layer = model.layers[selected.layer];
  const activation = ACTIVATIONS[model.activation];
  const n = Math.round((2 * extent) / GRID_STEP) * SURFACE_CELLS_PER_GRID + 1;
  const grid = evaluateGrid(model, extent, n);
  const raw = grid.pre[selected.layer];
  const t = isOutput ? 0 : foldT;
  const valueAt = (cell) => raw[cell * layer.fanOut + selected.index];
  const heightOf = (z) => (isOutput ? z : (1 - t) * z + t * activation.fn(z));

  let maxAbs = 1e-6;
  for (let cell = 0; cell < n * n; cell += 1) {
    const z = valueAt(cell);
    maxAbs = Math.max(maxAbs, Math.abs(z), Math.abs(isOutput ? z : activation.fn(z)));
  }
  const heightScale = SHEET_MAX_HEIGHT / maxAbs;
  const toUnit = (index) => -1 + (2 * index) / (n - 1);
  const items = [];

  // Each grid cell is drawn flat, but a cell the crease passes through is
  // split exactly along the crease (where the neuron's input is zero), so the
  // fold bends right at the crease and the colors meet along it smoothly
  // instead of stepping from cell to cell.
  const vertex = (x, y, z) => {
    const h = heightOf(z) * heightScale;
    const [sx, sy, depth] = project(x, y, h);
    return { x, y, z, h, sx, sy, depth };
  };
  const crossing = (a, b) => {
    const t = a.z / (a.z - b.z);
    return vertex(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0);
  };
  const isPositive = (v) => v.z > 0;
  // An edge as a polyline, with the crease crossing inserted when it has one.
  const edgePath = (a, b) => (isPositive(a) !== isPositive(b) ? [a, crossing(a, b), b] : [a, b]);
  // The part of a polygon on one side of the crease.
  const clipBySign = (polygon, positive) => {
    const out = [];
    polygon.forEach((a, k) => {
      const b = polygon[(k + 1) % polygon.length];
      const aIn = isPositive(a) === positive;
      const bIn = isPositive(b) === positive;
      if (aIn) out.push(a);
      if (aIn !== bIn) out.push(crossing(a, b));
    });
    return out.length >= 3 ? out : null;
  };
  const brightnessOf = (points) => {
    // Newell's method for the polygon's normal, then Lambert shading.
    let nx = 0;
    let ny = 0;
    let nh = 0;
    points.forEach((a, k) => {
      const b = points[(k + 1) % points.length];
      nx += (a.y - b.y) * (a.h + b.h);
      ny += (a.h - b.h) * (a.x + b.x);
      nh += (a.x - b.x) * (a.y + b.y);
    });
    const length = Math.hypot(nx, ny, nh) || 1;
    const sign = nh < 0 ? -1 : 1;
    const light = Math.max(0, (sign * (nx * -0.35 + ny * -0.45 + nh * 0.82)) / length);
    return 0.78 + 0.24 * light;
  };
  const baseFor = (positive) => {
    if (isOutput) return positive ? colors.classARgb : colors.classBRgb;
    return positive || activation.isLinear ? PAPER_RGB : FOLDED_RGB;
  };
  const tracePolyline = (points) => {
    points.forEach((v, k) => (k === 0 ? ctx.moveTo(v.sx, v.sy) : ctx.lineTo(v.sx, v.sy)));
  };

  const hitPath = new Path2D();
  const frameEdges = [];
  // The zero plane splits the drawing in two: everything below it is drawn
  // first, then the plane, then everything on or above it. (The camera always
  // looks from above, so that order is right.) Shown solid, the plane hides
  // what's under it; otherwise it's a faint outline.
  const isBelow = (v) => v.h < -1e-9;
  // The pieces of a polyline on one side of the zero plane.
  const traceSide = (points, below) => {
    for (let k = 0; k < points.length - 1; k += 1) {
      const a = points[k];
      const b = points[k + 1];
      if ((isBelow(a) || isBelow(b)) !== below) continue;
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
  };

  for (let row = 0; row < n - 1; row += 1) {
    for (let col = 0; col < n - 1; col += 1) {
      const corners = [
        [col, row],
        [col + 1, row],
        [col + 1, row + 1],
        [col, row + 1],
      ].map(([c, r]) => vertex(toUnit(c), toUnit(r), valueAt(r * n + c)));
      const uniform = corners.every((v) => isPositive(v) === isPositive(corners[0]));
      const pieces = (
        uniform
          ? [{ positive: isPositive(corners[0]), points: corners }]
          : [
              { positive: true, points: clipBySign(corners, true) },
              { positive: false, points: clipBySign(corners, false) },
            ]
      )
        .filter((piece) => piece.points)
        .map((piece) => ({ ...piece, fill: shade(baseFor(piece.positive), brightnessOf(piece.points)) }));
      const depth = corners.reduce((sum, v) => sum + v.depth, 0) / 4;

      pieces.forEach(({ points }) => {
        points.forEach((v, k) => (k === 0 ? hitPath.moveTo(v.sx, v.sy) : hitPath.lineTo(v.sx, v.sy)));
        hitPath.closePath();
      });
      if (col === 0) frameEdges.push(edgePath(corners[0], corners[3]));
      if (col === n - 2) frameEdges.push(edgePath(corners[1], corners[2]));
      if (row === 0) frameEdges.push(edgePath(corners[0], corners[1]));
      if (row === n - 2) frameEdges.push(edgePath(corners[3], corners[2]));

      items.push({
        depth,
        draw(below) {
          pieces.forEach(({ points, fill }) => {
            if (points.some(isBelow) !== below) return;
            ctx.beginPath();
            tracePolyline(points);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.strokeStyle = fill;
            ctx.lineWidth = 0.7;
            ctx.fill();
            ctx.stroke();
          });

          // The shared grid lines that fall on this cell's edges.
          ctx.strokeStyle = GRID_STROKE;
          ctx.lineWidth = GRID_WIDTH;
          ctx.beginPath();
          if (col > 0 && col % SURFACE_CELLS_PER_GRID === 0) traceSide(edgePath(corners[0], corners[3]), below);
          if (row > 0 && row % SURFACE_CELLS_PER_GRID === 0) traceSide(edgePath(corners[0], corners[1]), below);
          ctx.stroke();
        },
      });
    }
  }

  // Drop lines from the sheet's corners to the zero plane make heights readable.
  [
    [0, 0],
    [n - 1, 0],
    [n - 1, n - 1],
    [0, n - 1],
  ].forEach(([col, row]) => {
    const x = toUnit(col);
    const y = toUnit(row);
    const h = heightOf(valueAt(row * n + col)) * heightScale;
    const [fx, fy, depth] = project(x, y, 0);
    const [sx, sy] = project(x, y, h);
    items.push({
      depth: depth + 0.001,
      draw(below) {
        if (h < -1e-9 !== below) return;
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = "rgba(31, 28, 24, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.setLineDash([]);
      },
    });
  });
  // The height axis: a vertical line through the zero plane at the corner
  // where the x₁ and x₂ edges meet (where the 0 is), sorted in with the sheet
  // so the sheet can pass in front of it. It rises a little past the highest
  // the sheet can go, so its arrowhead stays clear, and below zero it only
  // reaches as far as the sheet does right now (just past zero when nothing is
  // below it), drawn under the plane.
  {
    let lowest = 0;
    for (let cell = 0; cell < n * n; cell += 1) {
      lowest = Math.min(lowest, heightOf(valueAt(cell)) * heightScale);
    }
    const [bx, by] = project(AXIS_CORNER, AXIS_CORNER, lowest - AXIS_OVERSHOOT);
    const [ox, oy, axisDepth] = project(AXIS_CORNER, AXIS_CORNER, 0);
    const [tx, ty] = project(AXIS_CORNER, AXIS_CORNER, SHEET_MAX_HEIGHT + AXIS_TOP_ABOVE_SHEET);
    items.push({
      depth: axisDepth,
      draw(below) {
        if (heightAxisAlpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = heightAxisAlpha;
        ctx.strokeStyle = AXIS_INK;
        ctx.lineWidth = AXIS_WIDTH;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        if (below) {
          ctx.moveTo(bx, by);
          ctx.lineTo(ox, oy);
        } else {
          ctx.moveTo(ox, oy);
          ctx.lineTo(tx, ty);
          const angle = Math.atan2(ty - oy, tx - ox);
          [-1, 1].forEach((side) => {
            ctx.moveTo(tx, ty);
            ctx.lineTo(
              tx - AXIS_HEAD * Math.cos(angle + side * 0.5),
              ty - AXIS_HEAD * Math.sin(angle + side * 0.5)
            );
          });
        }
        ctx.stroke();
        ctx.restore();
      },
    });
  }
  items.sort((a, b) => b.depth - a.depth);

  // The same data points as the input space, painted onto the sheet. Each dot
  // is a circle of one fixed size lying flat against the sheet at its point
  // (in the sheet's tangent plane there), so it tilts with the surface but
  // never stretches where the sheet is steep.
  const dotRadius = POINT_RADIUS / project.scale;
  const ringSteps = 16;
  const sheetHeight = (x, y) =>
    heightOf(getNeuronInput(model, x * extent, y * extent, selected.layer, selected.index)) *
    heightScale;
  const slopeStep = dotRadius * 0.5;
  const drawDots = (below) => points.forEach((point) => {
    const cx = point.x / extent;
    const cy = point.y / extent;
    const ch = sheetHeight(cx, cy);
    if (ch < -1e-9 !== below) return;
    const hx = (sheetHeight(cx + slopeStep, cy) - sheetHeight(cx - slopeStep, cy)) / (2 * slopeStep);
    const hy = (sheetHeight(cx, cy + slopeStep) - sheetHeight(cx, cy - slopeStep)) / (2 * slopeStep);
    // Two perpendicular unit vectors in the tangent plane: u follows the x
    // direction up the slope, v is the y direction with its u part removed.
    const uLength = Math.hypot(1, hx);
    const u = [1 / uLength, 0, hx / uLength];
    const along = (hx * hy) / uLength;
    const vRaw = [-along * u[0], 1, hy - along * u[2]];
    const vLength = Math.hypot(vRaw[0], vRaw[1], vRaw[2]);
    const v = vRaw.map((c) => c / vLength);
    ctx.beginPath();
    for (let k = 0; k < ringSteps; k += 1) {
      const angle = (k / ringSteps) * Math.PI * 2;
      const a = Math.cos(angle) * dotRadius;
      const b = Math.sin(angle) * dotRadius;
      const [sx, sy] = project(cx + a * u[0] + b * v[0], cy + b * v[1], ch + a * u[2] + b * v[2]);
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = point.label ? colors.dotFillA : colors.dotFillB;
    ctx.fill();
    ctx.lineWidth = POINT_STROKE_WIDTH * 0.8;
    ctx.strokeStyle = point.label ? colors.dotEdgeA : colors.dotEdgeB;
    ctx.stroke();
  });


  // The crease: where this neuron's input is exactly zero. With no activation
  // nothing folds there, so only the output's zero line (the boundary) is drawn.
  const creaseHeight = (isOutput ? 0 : heightOf(0)) * heightScale;
  const crease =
    isOutput || !activation.isLinear ? zeroContour(raw, n, 1, layer.fanOut, selected.index) : [];

  const drawSide = (below) => {
    items.forEach((item) => item.draw(below));
    // The sheet's outer edge (the plot's frame), on top of the cells so
    // neighbouring cells can't nibble at it.
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = FRAME_WIDTH;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    frameEdges.forEach((edge) => traceSide(edge, below));
    ctx.stroke();
    if (creaseHeight < -1e-9 === below) {
      ctx.strokeStyle = isOutput ? colors.ink : colors.highlight;
      ctx.lineWidth = isOutput ? BOUNDARY_WIDTH : CREASE_WIDTH;
      strokeContour(ctx, crease, (x, y) => project(x, y, creaseHeight));
    }
    drawDots(below);
  };

  drawSide(true);

  // The zero plane: a faint outline, or a solid gray plane when it's shown.
  const floor = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => project(x, y, 0));
  ctx.beginPath();
  floor.forEach(([sx, sy], k) => (k === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy)));
  ctx.closePath();
  ctx.fillStyle = `rgba(31, 28, 24, ${0.05 + 0.4 * zeroPlane})`;
  ctx.fill();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "rgba(31, 28, 24, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  // Axis labels, matching the input square's: x₁ along the front edge and x₂
  // along the left edge, each with an arrow pointing the way it grows. They lie
  // on the zero plane, so they turn with the sheet and hide behind any part of
  // it that's above them.
  ctx.fillStyle = AXIS_INK;
  ctx.strokeStyle = AXIS_INK;
  ctx.lineWidth = AXIS_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const halo = axisStyle.endsWith("halo") ? colors.paper : null;
  if (axisStyle.startsWith("corner")) {
    // Like a classic 3D plot: the x₁ and x₂ axes run from the height axis's
    // corner along the zero plane's front and left edges, a little past them,
    // each labelled just beyond its arrowhead, so the three labels sit at the
    // three far ends.
    const drawCornerAxis = (label, tip) => {
      const [ax, ay] = project(AXIS_CORNER, AXIS_CORNER, 0);
      const [bx, by] = project(tip[0], tip[1], 0);
      const angle = Math.atan2(by - ay, bx - ax);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      [-1, 1].forEach((side) => {
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx - AXIS_HEAD * Math.cos(angle + side * 0.5),
          by - AXIS_HEAD * Math.sin(angle + side * 0.5)
        );
      });
      ctx.stroke();
      // Kept inside the canvas so it's never cut off.
      const size = layoutMathLabel(label);
      const keepIn = (value, half, limit) => Math.min(limit - half - 2, Math.max(half + 2, value));
      drawMathLabel(
        ctx,
        label,
        keepIn(bx + Math.cos(angle) * TIP_LABEL_GAP, size.halfWidth, width),
        keepIn(by + Math.sin(angle) * TIP_LABEL_GAP, size.halfHeight, height),
        MATH_LABEL_SIZE,
        halo
      );
    };
    drawCornerAxis({ base: "x", sub: "1" }, [CORNER_AXIS_TIP, AXIS_CORNER]);
    drawCornerAxis({ base: "x", sub: "2" }, [AXIS_CORNER, CORNER_AXIS_TIP]);
  } else {
    // Laid out exactly like the input square's labels, on screen: each
    // label-and-arrow group is centered on its edge's middle, the same
    // distance outside it, label first and then the same arrow pointing the
    // way that input grows along the edge. Seen from straight above, the two
    // views' labels line up one-to-one.
    const [centerX, centerY] = project(0, 0, 0);
    const boxWidth = (MATH_GLYPHS.x.width + MATH_GLYPHS[1].width * MATH_SUB_SCALE) * MATH_LABEL_SIZE;
    const boxHeight = MATH_LABEL_SIZE;
    const drawEdgeAxis = (label, edgeStart, edgeEnd) => {
      const [ax, ay] = project(edgeStart[0], edgeStart[1], 0);
      const [bx, by] = project(edgeEnd[0], edgeEnd[1], 0);
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const dx = (bx - ax) / length;
      const dy = (by - ay) / length;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      // Outward: across the edge, away from the square's center.
      let nx = -dy;
      let ny = dx;
      if (nx * (mx - centerX) + ny * (my - centerY) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const labelAlong = Math.abs(dx) * boxWidth + Math.abs(dy) * boxHeight;
      const labelAcross = Math.abs(nx) * boxWidth + Math.abs(ny) * boxHeight;
      const across = EDGE_LABEL_GAP + Math.max(labelAcross, EDGE_ARROW_BOX_THICKNESS) / 2;
      const groupLength = labelAlong + EDGE_LABEL_ARROW_GAP + EDGE_ARROW_BOX_LENGTH;
      const gx = mx + nx * across;
      const gy = my + ny * across;
      const along = (offset) => [gx + dx * offset, gy + dy * offset];
      const groupStart = -groupLength / 2;
      const arrowBox = groupStart + labelAlong + EDGE_LABEL_ARROW_GAP;
      const [fx, fy] = along(arrowBox + EDGE_ARROW_INSET);
      const [tx, ty] = along(arrowBox + EDGE_ARROW_BOX_LENGTH - EDGE_ARROW_TIP_INSET);
      const angle = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(tx, ty);
      [-1, 1].forEach((side) => {
        ctx.moveTo(tx, ty);
        ctx.lineTo(
          tx - EDGE_ARROW_HEAD * Math.cos(angle + side * EDGE_ARROW_HEAD_ANGLE),
          ty - EDGE_ARROW_HEAD * Math.sin(angle + side * EDGE_ARROW_HEAD_ANGLE)
        );
      });
      ctx.stroke();
      const [lx, ly] = along(groupStart + labelAlong / 2);
      drawMathLabel(ctx, label, lx, ly, MATH_LABEL_SIZE, halo);
    };
    drawEdgeAxis({ base: "x", sub: "1" }, [-1, -1], [1, -1]);
    drawEdgeAxis({ base: "x", sub: "2" }, [-1, -1], [-1, 1]);
  }

  // The 0 is drawn with the zero plane, so the sheet hides it wherever the
  // sheet is in front of it.
  // 0 marks the zero plane's height, just outside the corner where the
  // height axis stands.
  const [ccx, ccy] = project(0, 0, 0);
  const [zx, zy] = project(AXIS_CORNER, AXIS_CORNER, 0);
  const zLength = Math.hypot(zx - ccx, zy - ccy) || 1;
  // Kept inside the canvas so it's never cut off.
  const zeroSize = layoutMathLabel({ base: "0" });
  const clampTo = (value, half, limit) => Math.min(limit - half - 2, Math.max(half + 2, value));
  const zeroX = clampTo(zx + ((zx - ccx) / zLength) * ZERO_LABEL_GAP, zeroSize.halfWidth, width);
  const zeroY = clampTo(zy + ((zy - ccy) / zLength) * ZERO_LABEL_GAP, zeroSize.halfHeight, height);
  ctx.fillStyle = AXIS_INK;
  ctx.save();
  ctx.globalAlpha = heightAxisAlpha;
  const zeroLayout = drawMathLabel(ctx, { base: "0", upright: true }, zeroX, zeroY, MATH_LABEL_SIZE, halo);
  ctx.restore();
  const zeroHalfWidth = zeroLayout.halfWidth + 6;
  const zeroHalfHeight = zeroLayout.halfHeight + 6;

  drawSide(false);


  // What the height is, above the height axis: z (everything feeding into the
  // neuron, added up) unfolded, fading into ReLU(z) (or the activation's own
  // name) as the sheet folds. The output's height is the network's output.
  const [topX, topY] = project(AXIS_CORNER, AXIS_CORNER, SHEET_MAX_HEIGHT + AXIS_TOP_ABOVE_SHEET);
  const unfolded = isOutput ? [{ text: "output" }] : [{ text: "z", italic: true }];
  const folded = isOutput || activation.isLinear ? null : HEIGHT_LABELS[model.activation];
  const heightLabelX = clampTo(topX, HEIGHT_LABEL_HALF_WIDTH, width);
  const heightLabelY = clampTo(topY - HEIGHT_LABEL_GAP, 10, height);
  ctx.fillStyle = AXIS_INK;
  ctx.save();
  ctx.globalAlpha = (folded ? 1 - t : 1) * heightAxisAlpha;
  let heightLabel = drawMathRuns(ctx, unfolded, heightLabelX, heightLabelY, MATH_LABEL_SIZE, halo);
  if (folded) {
    ctx.globalAlpha = t * heightAxisAlpha;
    const foldedLabel = drawMathRuns(ctx, folded, heightLabelX, heightLabelY, MATH_LABEL_SIZE, halo);
    if (t > 0.5) heightLabel = foldedLabel;
  }
  ctx.restore();

  // Lets the caller tell whether a point (in layout pixels within the canvas)
  // is over the drawn sheet itself rather than the empty space around it.
  const scaleX = canvas.width / width;
  const scaleY = canvas.height / height;
  const isOverSheetAt = (x, y) => {
    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    const inside = ctx.isPointInPath(hitPath, x * scaleX, y * scaleY);
    ctx.restore();
    return inside;
  };
  return {
    // Whether a point is over the height axis's label.
    isOverHeightLabel: (x, y) =>
      heightAxisAlpha > 0.5 &&
      Math.abs(x - heightLabelX) <= heightLabel.halfWidth + 6 &&
      Math.abs(y - heightLabelY) <= heightLabel.halfHeight + 6,
    // Over the "0" label (with a little room around it), where the sheet
    // isn't in front of it.
    isOverZeroLabel: (x, y) =>
      heightAxisAlpha > 0.5 &&
      Math.abs(x - zeroX) <= zeroHalfWidth &&
      Math.abs(y - zeroY) <= zeroHalfHeight &&
      !isOverSheetAt(x, y),
    isOverSheet: isOverSheetAt,
  };
}
