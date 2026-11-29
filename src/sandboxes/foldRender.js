import {
  ACTIVATIONS,
  evaluateGrid,
  evaluateLine,
  getNeuronInput,
  sigmoid,
  zeroContour,
  zeroCrossings,
} from "./foldNet";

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
  // Every piece's halo first, then every piece's ink, so the label has one
  // halo around the whole thing and no piece's halo cuts into another's ink.
  if (halo) {
    placed.forEach(({ run, at }) => {
      ctx.font = fontOf(run);
      strokeHalo(ctx, run.text, originX + at, baseline, halo);
    });
  }
  placed.forEach(({ run, at }) => {
    ctx.font = fontOf(run);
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

// How big a run of math would be, without drawing it.
export function measureMathRuns(ctx, runs, size = MATH_LABEL_SIZE) {
  let advance = 0;
  let left = Infinity;
  let right = -Infinity;
  let ascent = 0;
  let descent = 0;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  runs.forEach((run) => {
    ctx.font = run.italic ? `italic ${size}px KaTeX_Math, serif` : `${size}px KaTeX_Main, serif`;
    const m = ctx.measureText(run.text);
    left = Math.min(left, advance - m.actualBoundingBoxLeft);
    right = Math.max(right, advance + m.actualBoundingBoxRight);
    ascent = Math.max(ascent, m.actualBoundingBoxAscent);
    descent = Math.max(descent, m.actualBoundingBoxDescent);
    advance += m.width;
  });
  ctx.restore();
  return { halfWidth: (right - left) / 2, halfHeight: (ascent + descent) / 2 };
}

export function drawMathLabel(ctx, label, x, y, size = MATH_LABEL_SIZE, halo = null) {
  const layout = layoutMathLabel(label, size);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const baseFont = label.upright ? `${size}px KaTeX_Main, serif` : `italic ${size}px KaTeX_Math, serif`;
  const subFont = layout.sub ? `${layout.sub.size}px KaTeX_Main, serif` : null;
  // Both halos first, then both glyphs: one halo around the whole label, so
  // the subscript's halo never cuts into the letter beside it.
  if (halo) {
    ctx.font = baseFont;
    strokeHalo(ctx, label.base, x + layout.base.x, y + layout.base.y, halo);
    if (layout.sub) {
      ctx.font = subFont;
      strokeHalo(ctx, label.sub, x + layout.sub.x, y + layout.sub.y, halo);
    }
  }
  ctx.font = baseFont;
  ctx.fillText(label.base, x + layout.base.x, y + layout.base.y);
  if (layout.sub) {
    ctx.font = subFont;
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
// Fixed bounds an activation never goes past, marked on the height axis (and
// given a plane you can show) once the sheet is folded.
const LEVEL_BOUNDS = { sigmoid: [1], tanh: [-1, 1] };
// How far (in radians of elevation) before straight-down the height axis
// starts fading out.
const HEIGHT_AXIS_FADE = 0.35;
const LABEL_HALO_WIDTH = 5;
// The input square's axis labels, in screen pixels (see .fold-sandbox-axis in
// FoldingSandbox.css), so both views' x₁ and x₂ look and sit the same: the
// gap from the edge, the gap between label and arrow, and the arrow's box
// (28 × 10, its line running from 1 to 26 with a head 4.5 back and 3.5 out).
const EDGE_LABEL_GAP = 9;
// How much room x₁ and x₂ keep from the level labels (0, 1, −1), and how far
// along their edge they may slide to get it.
const LABEL_CLEARANCE = 3;
const MAX_LABEL_SLIDE = 140;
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
const HEIGHT_LABEL_GAP = 13;
const KEEP_CLEAR_GAP = 6; // layout pixels between a label and the network map // layout pixels above the height axis's tip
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
  gelu: activationOfZ("GELU"),
  silu: activationOfZ("SiLU"),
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
    // How solid each level's plane is, by value: 0 always; 1 for sigmoid; −1
    // and 1 for tanh. 0 shows as a faint outline when not solid.
    planes = {},
    // How the axis labels avoid running into each other: "edges-halo" (the
    // sandbox's: x₁ and x₂ beside their edges, with a paper halo behind every
    // label so lines behind it break around the text), "edges" (no halo),
    // "corner" (x₁ and x₂ axes run along the zero plane's edges from the
    // height axis's corner, labelled at their tips, like a classic 3D plot),
    // or "corner-halo". /dev/axis-labels compares them.
    axisStyle = "edges-halo",
    // A box (in the canvas's layout pixels) that labels keep clear of, like
    // the network map where it sits over this view.
    keepClear = null,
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

  // The height scale fits what the sheet is showing: z when unfolded, the
  // activation's output when folded, easing between them as it folds, so a
  // folded sigmoid or tanh sheet isn't squashed flat by z's much bigger range.
  let maxAbsZ = 1e-6;
  let maxAbsF = 1e-6;
  for (let cell = 0; cell < n * n; cell += 1) {
    const z = valueAt(cell);
    maxAbsZ = Math.max(maxAbsZ, Math.abs(z));
    maxAbsF = Math.max(maxAbsF, Math.abs(isOutput ? z : activation.fn(z)));
  }
  const heightScale = SHEET_MAX_HEIGHT / ((1 - t) * maxAbsZ + t * maxAbsF);
  const toUnit = (index) => -1 + (2 * index) / (n - 1);
  const items = [];

  // Each grid cell is drawn flat, but a cell the crease passes through is
  // split exactly along the crease (where the neuron's input is zero), so the
  // fold bends right at the crease and the colors meet along it smoothly
  // instead of stepping from cell to cell.
  //
  // With a creasing activation (ReLU, Leaky ReLU), the sheet is also made of
  // flat facets meeting along the creases of the neurons before this one.
  // Cells are cut along those too, an earlier layer's creases before a later
  // one's (so each cut lands exactly where the crease is), and every new
  // corner is worked out exactly by the network. That way each facet is drawn
  // flat in one even shade, rather than in cell-sized patches that step
  // across the creases.
  const creaseNeurons = activation.creases
    ? model.layers
        .slice(0, selected.layer)
        .flatMap((earlier, l) => Array.from({ length: earlier.fanOut }, (_, j) => ({ l, j })))
    : [];
  const vertex = (x, y, z, creaseValues = null) => {
    const h = heightOf(z) * heightScale;
    const [sx, sy, depth] = project(x, y, h);
    return { x, y, z, h, sx, sy, depth, creaseValues };
  };
  const gridVertex = (col, row) => {
    const cell = row * n + col;
    return vertex(
      toUnit(col),
      toUnit(row),
      valueAt(cell),
      creaseNeurons.map(({ l, j }) => grid.pre[l][cell * model.layers[l].fanOut + j])
    );
  };
  // Where an earlier neuron's crease (number k) crosses a segment.
  const creaseCrossing = (a, b, k) => {
    const s = a.creaseValues[k] / (a.creaseValues[k] - b.creaseValues[k]);
    const x = a.x + (b.x - a.x) * s;
    const y = a.y + (b.y - a.y) * s;
    const z = getNeuronInput(model, x * extent, y * extent, selected.layer, selected.index);
    const creaseValues = creaseNeurons.map(({ l, j }) => model.layers[l].z[j]);
    creaseValues[k] = 0;
    return vertex(x, y, z, creaseValues);
  };
  const crossing = (a, b) => {
    const t = a.z / (a.z - b.z);
    return vertex(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0);
  };
  const isPositive = (v) => v.z > 0;
  // A polyline with a vertex added wherever a value changes sign along it.
  const cutPolyline = (polyline, valueOf, cut) =>
    polyline.flatMap((a, k) => {
      const b = polyline[k + 1];
      return b && valueOf(a) > 0 !== valueOf(b) > 0 ? [a, cut(a, b)] : [a];
    });
  // An edge as a polyline, with every crease crossing inserted.
  const edgePath = (a, b) =>
    cutPolyline(
      creaseNeurons.reduce(
        (path, _, k) => cutPolyline(path, (v) => v.creaseValues[k], (p, q) => creaseCrossing(p, q, k)),
        [a, b]
      ),
      (v) => v.z,
      crossing
    );
  // A polygon split where a value changes sign: its positive and negative
  // parts (either may be null).
  const splitPolygon = (polygon, valueOf, cut) => {
    const positive = [];
    const negative = [];
    polygon.forEach((a, k) => {
      const b = polygon[(k + 1) % polygon.length];
      const aPositive = valueOf(a) > 0;
      (aPositive ? positive : negative).push(a);
      if (aPositive !== valueOf(b) > 0) {
        const point = cut(a, b);
        positive.push(point);
        negative.push(point);
      }
    });
    return {
      positive: positive.length >= 3 ? positive : null,
      negative: negative.length >= 3 ? negative : null,
    };
  };
  // A cell cut along every earlier crease that crosses it, as flat facets.
  const facetsOf = (polygon) =>
    creaseNeurons.reduce(
      (parts, _, k) =>
        parts.flatMap((part) => {
          const valueOf = (v) => v.creaseValues[k];
          if (part.every((v) => valueOf(v) > 0 === valueOf(part[0]) > 0)) return [part];
          const { positive, negative } = splitPolygon(part, valueOf, (a, b) => creaseCrossing(a, b, k));
          return [positive, negative].filter(Boolean);
        }),
      [polygon]
    );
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
  // Level planes split the drawing into bands: the zero plane always, and
  // for activations that stay within fixed bounds (sigmoid's 1, tanh's −1
  // and 1) those levels too while the sheet is folded. Bands are drawn bottom
  // to top, each followed by its plane (the camera always looks from above,
  // so that order is right), so a solid plane hides what's under it.
  const boundValues = isOutput || t <= 0 ? [] : LEVEL_BOUNDS[model.activation] ?? [];
  const levels = [0, ...boundValues]
    .map((value) => ({ value, h: value * heightScale }))
    .sort((a, b) => a.h - b.h);
  const EPS = 1e-9;
  // Which band a height is in; a height right on a level counts as above it.
  const bandOf = (h) => levels.reduce((count, level) => count + (h >= level.h - EPS ? 1 : 0), 0);
  // The point on a segment at a given height.
  const atHeight = (a, b, h) => {
    const k = (h - a.h) / (b.h - a.h);
    const x = a.x + (b.x - a.x) * k;
    const y = a.y + (b.y - a.y) * k;
    const [sx, sy, depth] = project(x, y, h);
    return { x, y, h, sx, sy, depth };
  };
  // A segment cut at every level it crosses, as pieces each within one band.
  const segmentPieces = (a, b) => {
    const cuts = levels
      .filter((level) => (a.h - level.h) * (b.h - level.h) < 0)
      .map((level) => atHeight(a, b, level.h))
      .sort((p, q) => Math.abs(p.h - a.h) - Math.abs(q.h - a.h));
    const stops = [a, ...cuts, b];
    return stops.slice(1).map((end, k) => ({
      a: stops[k],
      b: end,
      band: bandOf((stops[k].h + end.h) / 2),
    }));
  };
  // The parts of a polyline within one band.
  const traceBand = (polyline, band) => {
    for (let k = 0; k < polyline.length - 1; k += 1) {
      segmentPieces(polyline[k], polyline[k + 1]).forEach((piece) => {
        if (piece.band !== band) return;
        ctx.moveTo(piece.a.sx, piece.a.sy);
        ctx.lineTo(piece.b.sx, piece.b.sy);
      });
    }
  };
  // A flat polygon cut at every level, as parts each within one band.
  const polygonParts = (polygon) => {
    let parts = [polygon];
    levels.forEach((level) => {
      parts = parts.flatMap((part) => {
        const below = [];
        const above = [];
        part.forEach((a, k) => {
          const b = part[(k + 1) % part.length];
          const aAbove = a.h >= level.h - EPS;
          const bAbove = b.h >= level.h - EPS;
          (aAbove ? above : below).push(a);
          if (aAbove !== bAbove) {
            const cut = atHeight(a, b, level.h);
            below.push(cut);
            above.push(cut);
          }
        });
        return [below, above].filter((side) => side.length >= 3);
      });
    });
    return parts.map((points) => ({
      points,
      band: bandOf(points.reduce((sum, v) => sum + v.h, 0) / points.length),
    }));
  };

  for (let row = 0; row < n - 1; row += 1) {
    for (let col = 0; col < n - 1; col += 1) {
      const corners = [
        [col, row],
        [col + 1, row],
        [col + 1, row + 1],
        [col, row + 1],
      ].map(([c, r]) => gridVertex(c, r));
      const pieces = facetsOf(corners)
        .flatMap((facet) => {
          if (facet.every((v) => isPositive(v) === isPositive(facet[0]))) {
            return [{ positive: isPositive(facet[0]), points: facet }];
          }
          const { positive, negative } = splitPolygon(facet, (v) => v.z, crossing);
          return [
            { positive: true, points: positive },
            { positive: false, points: negative },
          ];
        })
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

      // The shared grid lines that fall on this cell's edges.
      const gridEdges = [];
      if (col > 0 && col % SURFACE_CELLS_PER_GRID === 0) gridEdges.push(edgePath(corners[0], corners[3]));
      if (row > 0 && row % SURFACE_CELLS_PER_GRID === 0) gridEdges.push(edgePath(corners[0], corners[1]));

      const parts = pieces.flatMap(({ points, fill }) =>
        polygonParts(points).map((part) => ({ ...part, fill }))
      );
      items.push({
        depth,
        draw(band) {
          parts.forEach(({ points, fill, band: partBand }) => {
            if (partBand !== band) return;
            ctx.beginPath();
            tracePolyline(points);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.strokeStyle = fill;
            ctx.lineWidth = 0.7;
            ctx.fill();
            ctx.stroke();
          });

          ctx.strokeStyle = GRID_STROKE;
          ctx.lineWidth = GRID_WIDTH;
          ctx.beginPath();
          gridEdges.forEach((edge) => traceBand(edge, band));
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
    const drop = [
      { x, y, h: 0, sx: fx, sy: fy },
      { x, y, h, sx, sy },
    ];
    items.push({
      depth: depth + 0.001,
      draw(band) {
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = "rgba(31, 28, 24, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        traceBand(drop, band);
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
    const bottomH = lowest - AXIS_OVERSHOOT;
    const topH = SHEET_MAX_HEIGHT + AXIS_TOP_ABOVE_SHEET;
    const [bx, by] = project(AXIS_CORNER, AXIS_CORNER, bottomH);
    const [ox, oy, axisDepth] = project(AXIS_CORNER, AXIS_CORNER, 0);
    const [tx, ty] = project(AXIS_CORNER, AXIS_CORNER, topH);
    const axisLine = [
      { x: AXIS_CORNER, y: AXIS_CORNER, h: bottomH, sx: bx, sy: by },
      { x: AXIS_CORNER, y: AXIS_CORNER, h: topH, sx: tx, sy: ty },
    ];
    items.push({
      depth: axisDepth,
      draw(band) {
        if (heightAxisAlpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = heightAxisAlpha;
        ctx.strokeStyle = AXIS_INK;
        ctx.lineWidth = AXIS_WIDTH;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        traceBand(axisLine, band);
        if (bandOf(topH) === band) {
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
  const drawDots = (band) => points.forEach((point) => {
    const cx = point.x / extent;
    const cy = point.y / extent;
    const ch = sheetHeight(cx, cy);
    if (bandOf(ch) !== band) return;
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

  const drawBand = (band) => {
    items.forEach((item) => item.draw(band));
    // The sheet's outer edge (the plot's frame), on top of the cells so
    // neighbouring cells can't nibble at it.
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = FRAME_WIDTH;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    frameEdges.forEach((edge) => traceBand(edge, band));
    ctx.stroke();
    if (bandOf(creaseHeight) === band) {
      ctx.strokeStyle = isOutput ? colors.ink : colors.highlight;
      ctx.lineWidth = isOutput ? BOUNDARY_WIDTH : CREASE_WIDTH;
      strokeContour(ctx, crease, (x, y) => project(x, y, creaseHeight));
    }
    drawDots(band);
  };

  // A level's plane over the whole square: filled when shown, with a dashed
  // outline.
  const drawPlane = (h, fillAlpha, outlineAlpha) => {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => project(x, y, h));
    ctx.beginPath();
    corners.forEach(([sx, sy], k) => (k === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy)));
    ctx.closePath();
    if (fillAlpha > 0) {
      ctx.fillStyle = `rgba(31, 28, 24, ${fillAlpha})`;
      ctx.fill();
    }
    if (outlineAlpha > 0) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = `rgba(31, 28, 24, ${0.35 * outlineAlpha})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  const halo = axisStyle.endsWith("halo") ? colors.paper : null;
  const clampTo = (value, half, limit) => Math.min(limit - half - 2, Math.max(half + 2, value));

  // Each level's value (0, and 1 or −1 where they apply) labels its height on
  // the height axis, just outside the corner where the axis stands, in a
  // column. A label is drawn with its plane, so the sheet hides it wherever
  // the sheet is in front of it. The bounds only mean something folded, so
  // they fade in as the sheet folds.
  const [centerX0, centerY0] = project(0, 0, 0);
  const [cornerX0, cornerY0] = project(AXIS_CORNER, AXIS_CORNER, 0);
  const cornerLength = Math.hypot(cornerX0 - centerX0, cornerY0 - centerY0) || 1;
  const outX = (cornerX0 - centerX0) / cornerLength;
  const outY = (cornerY0 - centerY0) / cornerLength;
  const levelSpots = levels.map((level) => {
    const [px, py] = project(AXIS_CORNER, AXIS_CORNER, level.h);
    const text = level.value < 0 ? `−${-level.value}` : String(level.value);
    const halfWidth = (text.length * 0.5 * MATH_LABEL_SIZE) / 2;
    const halfHeight = (0.7 * MATH_LABEL_SIZE) / 2;
    return {
      value: level.value,
      text,
      x: clampTo(px + outX * ZERO_LABEL_GAP, halfWidth, width),
      y: clampTo(py + outY * ZERO_LABEL_GAP, halfHeight, height),
      halfWidth,
      halfHeight,
      alpha: heightAxisAlpha * (level.value === 0 ? 1 : t),
    };
  });
  // The height label's spot (see below), which x₁ and x₂ keep clear of too.
  const [topX, topY] = project(AXIS_CORNER, AXIS_CORNER, SHEET_MAX_HEIGHT + AXIS_TOP_ABOVE_SHEET);
  // The output sheet shows z too (its score, before sigmoid turns it into ŷ).
  const unfolded = [{ text: "z", italic: true }];
  const folded = isOutput || activation.isLinear ? null : HEIGHT_LABELS[model.activation];
  const heightLabelX = clampTo(topX, HEIGHT_LABEL_HALF_WIDTH, width);
  const heightLabelSize = measureMathRuns(ctx, folded && t > 0.5 ? folded : unfolded);
  // Above the axis's tip, unless that's under the network map: then just
  // below the map instead.
  let heightLabelY = clampTo(topY - HEIGHT_LABEL_GAP, 10, height);
  if (
    keepClear &&
    heightLabelX + HEIGHT_LABEL_HALF_WIDTH > keepClear.left &&
    heightLabelX - HEIGHT_LABEL_HALF_WIDTH < keepClear.right &&
    heightLabelY - heightLabelSize.halfHeight < keepClear.bottom + KEEP_CLEAR_GAP &&
    heightLabelY + heightLabelSize.halfHeight > keepClear.top
  ) {
    heightLabelY = keepClear.bottom + KEEP_CLEAR_GAP + heightLabelSize.halfHeight;
  }
  const avoidSpots = [
    ...levelSpots,
    {
      x: heightLabelX,
      y: heightLabelY,
      halfWidth: heightLabelSize.halfWidth,
      halfHeight: heightLabelSize.halfHeight,
      alpha: heightAxisAlpha,
    },
  ];
  const levelLabels = [];
  // Where x₁ and x₂ were drawn, for their tooltips.
  const inputLabels = [];
  const drawLevelLabel = (level) => {
    const spot = levelSpots.find((candidate) => candidate.value === level.value);
    ctx.save();
    ctx.globalAlpha = spot.alpha;
    ctx.fillStyle = AXIS_INK;
    const box = drawMathRuns(ctx, [{ text: spot.text }], spot.x, spot.y, MATH_LABEL_SIZE, halo);
    ctx.restore();
    levelLabels.push({
      value: spot.value,
      x: spot.x,
      y: spot.y,
      halfWidth: box.halfWidth + 6,
      halfHeight: box.halfHeight + 6,
      alpha: spot.alpha,
    });
  };

  // Axis labels, matching the input square's: x₁ along the front edge and x₂
  // along the left edge, each with an arrow pointing the way it grows. They lie
  // on the zero plane, so they turn with the sheet and hide behind any part of
  // it that's above them.
  const drawInputAxes = () => {
    ctx.fillStyle = AXIS_INK;
    ctx.strokeStyle = AXIS_INK;
    ctx.lineWidth = AXIS_WIDTH;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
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
        // Slides along the edge, away from the height axis's corner, just far
        // enough to clear the level labels there (it moves smoothly as they do).
        const thickness = Math.max(labelAcross, EDGE_ARROW_BOX_THICKNESS);
        const halfX = (Math.abs(dx) * groupLength + Math.abs(nx) * thickness) / 2;
        const halfY = (Math.abs(dy) * groupLength + Math.abs(ny) * thickness) / 2;
        const baseX = mx + nx * across;
        const baseY = my + ny * across;
        const blocked = (shift) =>
          avoidSpots.some(
            (spot) =>
              spot.alpha > 0.05 &&
              Math.abs(baseX + dx * shift - spot.x) < halfX + spot.halfWidth + LABEL_CLEARANCE &&
              Math.abs(baseY + dy * shift - spot.y) < halfY + spot.halfHeight + LABEL_CLEARANCE
          );
        let shift = 0;
        while (shift < MAX_LABEL_SLIDE && blocked(shift)) shift += 1;
        const gx = baseX + dx * shift;
        const gy = baseY + dy * shift;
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
        inputLabels.push({ index: Number(label.sub) - 1, x: lx, y: ly });
      };
      drawEdgeAxis({ base: "x", sub: "1" }, [-1, -1], [1, -1]);
      drawEdgeAxis({ base: "x", sub: "2" }, [-1, -1], [-1, 1]);
    }
  };

  levels.forEach((level, k) => {
    drawBand(k);
    if (level.value === 0) {
      drawPlane(0, 0.05 + 0.4 * (planes[0] ?? 0), 1);
      drawInputAxes();
    } else {
      const shown = (planes[level.value] ?? 0) * t;
      drawPlane(level.h, 0.4 * shown, shown);
    }
    drawLevelLabel(level);
  });
  drawBand(levels.length);

  // What the height is, above the height axis: z (everything feeding into the
  // neuron, added up) unfolded, fading into ReLU(z) (or the activation's own
  // name) as the sheet folds. The output's height is the network's output.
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
    // The value of the level label (0, 1 or −1) at a point, with a little room
    // around it, or null. Hidden labels and ones the sheet covers don't count.
    // Which input's label (0 for x₁, 1 for x₂) is at a point, with a little
    // room around it, or null. One the sheet covers doesn't count.
    inputLabelAt: (x, y) => {
      const halfWidth = (MATH_GLYPHS.x.width + MATH_GLYPHS[1].width * MATH_SUB_SCALE) * MATH_LABEL_SIZE * 0.5 + 6;
      const halfHeight = MATH_LABEL_SIZE * 0.5 + 4;
      const hit = inputLabels.find(
        (label) => Math.abs(x - label.x) <= halfWidth && Math.abs(y - label.y) <= halfHeight
      );
      return hit && !isOverSheetAt(x, y) ? hit.index : null;
    },
    levelLabelAt: (x, y) => {
      const hit = levelLabels.find(
        (label) =>
          label.alpha > 0.5 &&
          Math.abs(x - label.x) <= label.halfWidth &&
          Math.abs(y - label.y) <= label.halfHeight
      );
      return hit && !isOverSheetAt(x, y) ? hit.value : null;
    },
    isOverSheet: isOverSheetAt,
    // Whether the neuron's crease falls on the sheet, and if not, whether the
    // sheet is all above zero (1) or all below (-1).
    hasCrease: crease.length > 0,
    side: valueAt(0) > 0 ? 1 : -1,
  };
}

// ── The line: one input ──
//
// The one-input sandbox is the plane's sandbox with a dimension taken away.
// A neuron's value over the number line is a graph (a line ReLU bends, where
// the plane's sandbox has a sheet it folds), and the input space is the
// number line itself (where the plane's has the grid). The two views share
// their width, their grid lines and their points, so the graph reads as the
// number line with each spot lifted to its height.

// Spots sampled across the line: enough that a bend lands within a fraction
// of a pixel of where it really is.
const LINE_SAMPLES = 481;
// Room kept inside the graph's frame above its highest point and below its
// lowest, in layout pixels.
const GRAPH_HEIGHT_PAD = 14;
// The height axis carries on up from the graph's top-left corner, with its
// label above the arrow's tip.
const GRAPH_AXIS_RISE = 22;
const GRAPH_AXIS_LABEL_GAP = 11;
// A hidden neuron's line, where its input is above zero (ink) and where it's
// below, the part ReLU flattens (the folded tan, darkened to read as a line).
const GRAPH_LINE_WIDTH = 2;
const FOLDED_LINE = "rgb(138, 127, 109)";
// In the build-it-yourself sandbox: how close (in layout pixels) the pointer
// must be to grab a bend's dashed line or the picked bend's dot, and the dot.
const GRAB_TOLERANCE = 7;
const TIP_DOT_RADIUS = 5;

// One neuron's value over the number line, as a graph. For a hidden neuron,
// `foldT` blends its raw input (a straight line, or one already bent by the
// layers before) into its activation, so the part below zero visibly flattens.
// `plotSize` is the graph's width (the number line's), centered in the canvas.
//
// For a network built by hand (the output selected): `range` fixes the height
// shown above and below zero, so the graph doesn't rescale under the pointer;
// `activePiece` is the first-layer neuron (one bend) to pick out in cyan, with
// its own part of the graph and a dot at `tips[activePiece]` to grab.
export function drawNeuronGraph(
  canvas,
  { model, points, extent, selected, foldT, plotSize, palette, range = null, activePiece = null, tips = null }
) {
  const colors = resolvePalette(palette);
  const { ctx, width, height } = prepareCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const halo = colors.paper;

  const size = plotSize || Math.min(width, height);
  const left = (width - size) / 2;
  const top = (height - size) / 2;
  const isOutput = selected.layer === model.layers.length - 1;
  const layer = model.layers[selected.layer];
  const activation = ACTIVATIONS[model.activation];
  const t = isOutput ? 0 : foldT;
  const heightOf = (z) => (isOutput ? z : (1 - t) * z + t * activation.fn(z));

  const line = evaluateLine(model, extent, LINE_SAMPLES);
  const raw = line.pre[selected.layer];
  const valueAt = (col) => raw[col * layer.fanOut + selected.index];

  // The height scale fits what the graph is showing, easing from z's range to
  // the activation's as it folds (like the sheet's).
  let maxAbsZ = 1e-6;
  let maxAbsF = 1e-6;
  for (let col = 0; col < LINE_SAMPLES; col += 1) {
    const z = valueAt(col);
    maxAbsZ = Math.max(maxAbsZ, Math.abs(z));
    maxAbsF = Math.max(maxAbsF, Math.abs(isOutput ? z : activation.fn(z)));
  }
  const heightScale = (size / 2 - GRAPH_HEIGHT_PAD) / (range ?? (1 - t) * maxAbsZ + t * maxAbsF);
  const zeroY = top + size / 2;
  const toX = (x) => left + ((x + extent) / (2 * extent)) * size;
  const toY = (h) => zeroY - h * heightScale;

  // Everything inside the frame is clipped to it, and the frame goes on last.
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, size, size);
  ctx.clip();

  // The number line's grid lines, at the same spots.
  ctx.lineWidth = GRID_WIDTH;
  ctx.strokeStyle = GRID_STROKE;
  ctx.beginPath();
  const gridLines = Math.round((2 * extent) / GRID_STEP);
  for (let k = 1; k < gridLines; k += 1) {
    const gx = toX(-extent + k * GRID_STEP);
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, top + size);
  }
  ctx.stroke();

  // The zero level, and once folded, any bound the activation never passes.
  ctx.strokeStyle = AXIS_INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, zeroY);
  ctx.lineTo(left + size, zeroY);
  ctx.stroke();
  const bounds = isOutput ? [] : LEVEL_BOUNDS[model.activation] ?? [];
  if (bounds.length && t > 0) {
    ctx.save();
    ctx.globalAlpha = t;
    ctx.strokeStyle = GRID_STROKE;
    ctx.beginPath();
    bounds.forEach((value) => {
      ctx.moveTo(left, toY(value));
      ctx.lineTo(left + size, toY(value));
    });
    ctx.stroke();
    ctx.restore();
  }

  // Every hidden neuron's bend (dashed), then the selected neuron's (cyan),
  // or the output's switches between classes (ink): straight up and down, at
  // the same spots as on the number line.
  const verticalAt = (x) => {
    ctx.moveTo(toX(x), top);
    ctx.lineTo(toX(x), top + size);
  };
  if (!activation.isLinear) {
    ctx.strokeStyle = "rgba(31, 28, 24, 0.32)";
    ctx.lineWidth = 1;
    ctx.setLineDash(OTHER_CREASE_DASH);
    ctx.beginPath();
    model.layers.slice(0, -1).forEach((hidden, l) => {
      for (let j = 0; j < hidden.fanOut; j += 1) {
        if (l === selected.layer && j === selected.index) continue;
        if (l === 0 && j === activePiece) continue;
        zeroCrossings(line.pre[l], LINE_SAMPLES, extent, hidden.fanOut, j).forEach(verticalAt);
      }
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The picked bend: its line in cyan, and its own part of the graph (what
  // its neuron adds), thin and cyan, under the whole.
  const first = model.layers[0];
  const pickedOut = isOutput && activePiece !== null && activePiece < first.fanOut;
  if (pickedOut) {
    ctx.strokeStyle = colors.highlight;
    ctx.lineWidth = CREASE_WIDTH;
    ctx.beginPath();
    zeroCrossings(line.pre[0], LINE_SAMPLES, extent, first.fanOut, activePiece).forEach(verticalAt);
    ctx.stroke();
    const v = layer.W[activePiece];
    const rest = activation.fn(0);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let col = 0; col < LINE_SAMPLES; col += 1) {
      const own = v * (activation.fn(line.pre[0][col * first.fanOut + activePiece]) - rest);
      const px = toX(-extent + (col * 2 * extent) / (LINE_SAMPLES - 1));
      if (col === 0) ctx.moveTo(px, toY(own));
      else ctx.lineTo(px, toY(own));
    }
    ctx.stroke();
    ctx.restore();
  }
  const crossings = zeroCrossings(raw, LINE_SAMPLES, extent, layer.fanOut, selected.index);
  if (isOutput || !activation.isLinear) {
    ctx.strokeStyle = isOutput ? colors.ink : colors.highlight;
    ctx.lineWidth = isOutput ? BOUNDARY_WIDTH : CREASE_WIDTH;
    ctx.beginPath();
    crossings.forEach(verticalAt);
    ctx.stroke();
  }

  // The graph itself, split where the neuron's input crosses zero: for a
  // hidden neuron, ink above zero and folded tan below (the part its
  // activation flattens); for the output, each class's color on its side.
  const colorFor = (positive) => {
    if (isOutput) return positive ? colors.classA : colors.classB;
    return positive || activation.isLinear ? colors.ink : FOLDED_LINE;
  };
  const step = (2 * extent) / (LINE_SAMPLES - 1);
  ctx.lineWidth = GRAPH_LINE_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  let runPositive = valueAt(0) > 0;
  ctx.beginPath();
  ctx.moveTo(toX(-extent), toY(heightOf(valueAt(0))));
  for (let col = 1; col < LINE_SAMPLES; col += 1) {
    const a = valueAt(col - 1);
    const b = valueAt(col);
    const x = -extent + col * step;
    if (a > 0 !== b > 0) {
      // Finish the run exactly where it crosses zero, and start the next there.
      const crossX = x - step + (a / (a - b)) * step;
      ctx.lineTo(toX(crossX), toY(heightOf(0)));
      ctx.strokeStyle = colorFor(runPositive);
      ctx.stroke();
      runPositive = b > 0;
      ctx.beginPath();
      ctx.moveTo(toX(crossX), toY(heightOf(0)));
    }
    ctx.lineTo(toX(x), toY(heightOf(b)));
  }
  ctx.strokeStyle = colorFor(runPositive);
  ctx.stroke();

  // The points, sitting on the graph above their spots on the number line.
  points.forEach((point) => {
    const z = getNeuronInput(model, point.x, 0, selected.layer, selected.index);
    drawPoint(ctx, toX(point.x), toY(heightOf(z)), point.label, colors);
  });

  // The picked bend's dot, on the graph where its drag ended.
  let tipDot = null;
  if (pickedOut && tips && tips[activePiece] !== undefined) {
    const tipX = tips[activePiece];
    tipDot = { x: toX(tipX), y: toY(getNeuronInput(model, tipX, 0, selected.layer, selected.index)) };
    ctx.beginPath();
    ctx.arc(tipDot.x, tipDot.y, TIP_DOT_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = colors.highlight;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = colors.paper;
    ctx.stroke();
  }

  ctx.restore();

  ctx.lineWidth = FRAME_WIDTH;
  ctx.strokeStyle = colors.ink;
  ctx.strokeRect(left + FRAME_WIDTH / 2, top + FRAME_WIDTH / 2, size - FRAME_WIDTH, size - FRAME_WIDTH);

  // ── Labels outside the frame, in LaTeX, matching the number line's ──
  ctx.fillStyle = AXIS_INK;
  ctx.strokeStyle = AXIS_INK;
  ctx.lineWidth = AXIS_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // The height axis: up from the top-left corner, with what the height is
  // above its tip (z unfolded, fading into ReLU(z) and the like as it folds).
  const tipY = top - GRAPH_AXIS_RISE;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, tipY);
  [-1, 1].forEach((side) => {
    ctx.moveTo(left, tipY);
    ctx.lineTo(
      left + side * EDGE_ARROW_HEAD * Math.sin(EDGE_ARROW_HEAD_ANGLE),
      tipY + EDGE_ARROW_HEAD * Math.cos(EDGE_ARROW_HEAD_ANGLE)
    );
  });
  ctx.stroke();
  const unfolded = [{ text: "z", italic: true }];
  const folded = isOutput || activation.isLinear ? null : HEIGHT_LABELS[model.activation];
  const heightLabelY = tipY - GRAPH_AXIS_LABEL_GAP;
  ctx.save();
  ctx.globalAlpha = folded ? 1 - t : 1;
  const unfoldedBox = drawMathRuns(ctx, unfolded, left, heightLabelY, MATH_LABEL_SIZE, halo);
  let heightBox = unfoldedBox;
  if (folded) {
    ctx.globalAlpha = t;
    const foldedBox = drawMathRuns(ctx, folded, left, heightLabelY, MATH_LABEL_SIZE, halo);
    if (t > 0.5) heightBox = foldedBox;
  }
  ctx.restore();

  // The levels on the left: 0 always, and once folded, 1 (and −1) where the
  // activation stops.
  const levelLabels = [{ value: 0, alpha: 1 }, ...bounds.map((value) => ({ value, alpha: t }))]
    .filter((level) => level.alpha > 0.01)
    .map((level) => {
      const text = level.value < 0 ? "−1" : String(level.value);
      const { halfWidth, halfHeight } = measureMathRuns(ctx, [{ text }]);
      const x = left - ZERO_LABEL_GAP - halfWidth;
      const y = toY(level.value);
      ctx.save();
      ctx.globalAlpha = level.alpha;
      drawMathRuns(ctx, [{ text }], x, y, MATH_LABEL_SIZE, halo);
      ctx.restore();
      return { value: level.value, x, y, halfWidth: halfWidth + 6, halfHeight: halfHeight + 6 };
    });

  // x₁ under the graph with an arrow pointing the way it grows, the same as
  // under the number line.
  const labelLayout = layoutMathLabel({ base: "x", sub: "1" });
  const labelWidth = labelLayout.halfWidth * 2;
  const groupWidth = labelWidth + EDGE_LABEL_ARROW_GAP + EDGE_ARROW_BOX_LENGTH;
  const groupLeft = left + size / 2 - groupWidth / 2;
  const axisY = top + size + EDGE_LABEL_GAP + EDGE_ARROW_BOX_THICKNESS / 2;
  const labelX = groupLeft + labelLayout.halfWidth;
  drawMathLabel(ctx, { base: "x", sub: "1" }, labelX, axisY, MATH_LABEL_SIZE, halo);
  const arrowFrom = groupLeft + labelWidth + EDGE_LABEL_ARROW_GAP + EDGE_ARROW_INSET;
  const arrowTo = groupLeft + labelWidth + EDGE_LABEL_ARROW_GAP + EDGE_ARROW_BOX_LENGTH - EDGE_ARROW_TIP_INSET;
  ctx.beginPath();
  ctx.moveTo(arrowFrom, axisY);
  ctx.lineTo(arrowTo, axisY);
  [-1, 1].forEach((side) => {
    ctx.moveTo(arrowTo, axisY);
    ctx.lineTo(
      arrowTo - EDGE_ARROW_HEAD * Math.cos(EDGE_ARROW_HEAD_ANGLE),
      axisY + side * EDGE_ARROW_HEAD * Math.sin(EDGE_ARROW_HEAD_ANGLE)
    );
  });
  ctx.stroke();

  const within = (x, y, box, cx, cy) =>
    Math.abs(x - cx) <= box.halfWidth + 4 && Math.abs(y - cy) <= box.halfHeight + 4;
  const isOverPlot = (x, y) => x >= left && x <= left + size && y >= top && y <= top + size;
  return {
    isOverSheet: isOverPlot,
    levelLabelAt(x, y) {
      const hit = levelLabels.find(
        (label) => Math.abs(x - label.x) <= label.halfWidth && Math.abs(y - label.y) <= label.halfHeight
      );
      return hit ? hit.value : null;
    },
    isOverHeightLabel: (x, y) => within(x, y, heightBox, left, heightLabelY),
    inputLabelAt: (x, y) => (within(x, y, labelLayout, labelX, axisY) ? 0 : null),
    // Whether the neuron's bend falls on the number line, and if not, whether
    // the line is all above zero (1) or all below (-1).
    hasCrease: crossings.length > 0,
    side: valueAt(0) > 0 ? 1 : -1,
    // For building by hand: a point on the canvas as [x₁, height], the
    // first-layer neuron whose bend line is under the pointer, and whether the
    // pointer is on the picked bend's dot.
    toValue: (x, y) => [
      Math.min(extent, Math.max(-extent, ((x - left) / size) * 2 * extent - extent)),
      (zeroY - y) / heightScale,
    ],
    bendAt(x, y) {
      if (!isOverPlot(x, y)) return null;
      let best = null;
      for (let j = 0; j < first.fanOut; j += 1) {
        zeroCrossings(line.pre[0], LINE_SAMPLES, extent, first.fanOut, j).forEach((at) => {
          const distance = Math.abs(toX(at) - x);
          if (distance <= GRAB_TOLERANCE && (!best || distance < best.distance)) best = { index: j, distance };
        });
      }
      return best ? best.index : null;
    },
    isOverTip: (x, y) => Boolean(tipDot) && Math.hypot(x - tipDot.x, y - tipDot.y) <= TIP_DOT_RADIUS + 3,
  };
}

// The number line: the class the network would guess at each spot (shaded
// by how sure it is), every hidden neuron's bend (dashed), the selected one's
// (cyan), where the answer switches (ink), and the points. Returns the
// network evaluated along the line.
export function drawNumberLine(canvas, { model, points, extent, selected, fieldCanvas, palette }) {
  const colors = resolvePalette(palette);
  const { ctx, width, height } = prepareCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const toX = (x) => ((x + extent) / (2 * extent)) * width;

  const line = evaluateLine(model, extent, LINE_SAMPLES);
  const logits = line.pre[line.pre.length - 1];

  fieldCanvas.width = LINE_SAMPLES;
  fieldCanvas.height = 1;
  const fieldCtx = fieldCanvas.getContext("2d");
  const image = fieldCtx.createImageData(LINE_SAMPLES, 1);
  for (let col = 0; col < LINE_SAMPLES; col += 1) {
    const p = sigmoid(logits[col]);
    const rgb = p > 0.5 ? colors.classARgb : colors.classBRgb;
    const strength = 0.1 + 0.32 * Math.abs(2 * p - 1);
    for (let c = 0; c < 3; c += 1) {
      image.data[col * 4 + c] = PAPER_RGB[c] + (rgb[c] - PAPER_RGB[c]) * strength;
    }
    image.data[col * 4 + 3] = 255;
  }
  fieldCtx.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fieldCanvas, 0, 0, width, height);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  ctx.lineWidth = GRID_WIDTH;
  ctx.strokeStyle = GRID_STROKE;
  ctx.beginPath();
  const gridLines = Math.round((2 * extent) / GRID_STEP);
  for (let k = 1; k < gridLines; k += 1) {
    const gx = toX(-extent + k * GRID_STEP);
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
  }
  ctx.stroke();

  const verticalAt = (x) => {
    ctx.moveTo(toX(x), 0);
    ctx.lineTo(toX(x), height);
  };
  const activation = ACTIVATIONS[model.activation];
  const hiddenLayers = model.layers.slice(0, -1);
  if (!activation.isLinear) {
    ctx.strokeStyle = "rgba(31, 28, 24, 0.32)";
    ctx.lineWidth = 1;
    ctx.setLineDash(OTHER_CREASE_DASH);
    ctx.beginPath();
    hiddenLayers.forEach((layer, l) => {
      for (let j = 0; j < layer.fanOut; j += 1) {
        if (l === selected.layer && j === selected.index) continue;
        zeroCrossings(line.pre[l], LINE_SAMPLES, extent, layer.fanOut, j).forEach(verticalAt);
      }
    });
    ctx.stroke();
    ctx.setLineDash([]);

    if (selected.layer < hiddenLayers.length) {
      const layer = model.layers[selected.layer];
      ctx.strokeStyle = colors.highlight;
      ctx.lineWidth = CREASE_WIDTH;
      ctx.beginPath();
      zeroCrossings(line.pre[selected.layer], LINE_SAMPLES, extent, layer.fanOut, selected.index).forEach(
        verticalAt
      );
      ctx.stroke();
    }
  }

  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = BOUNDARY_WIDTH;
  ctx.beginPath();
  zeroCrossings(logits, LINE_SAMPLES, extent).forEach(verticalAt);
  ctx.stroke();

  points.forEach((point) => drawPoint(ctx, toX(point.x), height / 2, point.label, colors));

  ctx.restore();

  ctx.lineWidth = FRAME_WIDTH;
  ctx.strokeStyle = colors.ink;
  ctx.strokeRect(FRAME_WIDTH / 2, FRAME_WIDTH / 2, width - FRAME_WIDTH, height - FRAME_WIDTH);

  return line;
}
