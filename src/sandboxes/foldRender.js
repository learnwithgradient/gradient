import { ACTIVATIONS, evaluateGrid, getLogit, sigmoid, zeroContour } from "./foldNet";

export const FOLD_COLORS = {
  ink: "#1f1c18",
  paper: "#f7f3ea",
  folded: "#cdbfa6",
  classA: "#e3a72f",
  classB: "#2f8c99",
  highlight: "#d1495b",
};

const CLASS_A_RGB = [227, 167, 47];
const CLASS_B_RGB = [47, 140, 153];
const PAPER_RGB = [247, 243, 234];
const FOLDED_RGB = [196, 181, 155];

const FIELD_RES = 96;
const SURFACE_RES = 37;

export function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width: rect.width, height: rect.height };
}

function strokeSegments(ctx, segments, toScreen) {
  ctx.beginPath();
  for (let k = 0; k < segments.length; k += 4) {
    const [x1, y1] = toScreen(segments[k], segments[k + 1]);
    const [x2, y2] = toScreen(segments[k + 2], segments[k + 3]);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
}

// Input space: class shading, every hidden neuron's crease, the selected
// neuron's crease, the decision boundary, and the data.
export function drawInputSpace(canvas, { model, points, extent, selected, fieldCanvas }) {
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
      const rgb = p > 0.5 ? CLASS_A_RGB : CLASS_B_RGB;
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

  // Light paper grid and axes.
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(31, 28, 24, 0.08)";
  ctx.beginPath();
  for (let v = -1; v <= 1.001; v += 0.5) {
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

  // Every hidden neuron's crease: where its input crosses zero.
  if (!activation.isLinear) {
    ctx.strokeStyle = "rgba(31, 28, 24, 0.32)";
    ctx.lineWidth = 1;
    ctx.setLineDash(activation.creases ? [] : [2, 3]);
    hiddenLayers.forEach((layer, l) => {
      for (let j = 0; j < layer.fanOut; j += 1) {
        strokeSegments(ctx, zeroContour(grid.pre[l], FIELD_RES, extent, layer.fanOut, j), toScreen);
      }
    });
    ctx.setLineDash([]);
  }

  if (selected.layer < hiddenLayers.length && !activation.isLinear) {
    const layer = model.layers[selected.layer];
    ctx.strokeStyle = FOLD_COLORS.highlight;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 4]);
    strokeSegments(
      ctx,
      zeroContour(grid.pre[selected.layer], FIELD_RES, extent, layer.fanOut, selected.index),
      toScreen
    );
    ctx.setLineDash([]);
  }

  // Decision boundary.
  ctx.strokeStyle = FOLD_COLORS.ink;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  strokeSegments(ctx, zeroContour(logits, FIELD_RES, extent), toScreen);

  points.forEach((point) => {
    const [px, py] = toScreen(point.x, point.y);
    ctx.beginPath();
    ctx.arc(px, py, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = point.label ? FOLD_COLORS.classA : FOLD_COLORS.classB;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = FOLD_COLORS.ink;
    ctx.stroke();
  });

  ctx.restore();

  ctx.lineWidth = 2;
  ctx.strokeStyle = FOLD_COLORS.ink;
  ctx.strokeRect(left + 1, top + 1, size - 2, size - 2);

  return grid;
}

// Camera: yaw spins around the vertical axis, elevation tilts toward a top-down view.
function makeProjector(yaw, elevation, width, height) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosElev = Math.cos(elevation);
  const sinElev = Math.sin(elevation);
  // Fits the unit square (diagonal √2) and sheet heights up to ±0.7 at any angle.
  const scale = Math.min(width / 2.9, height / 2.8);
  const cx = width / 2;
  const cy = height * 0.52;

  return (x, y, h) => {
    const rx = x * cosYaw - y * sinYaw;
    const ry = x * sinYaw + y * cosYaw;
    const up = ry * sinElev + h * cosElev;
    const depth = ry * cosElev - h * sinElev;
    return [cx + rx * scale, cy - up * scale, depth];
  };
}

function shade(rgb, brightness) {
  return `rgb(${rgb.map((c) => Math.round(Math.min(255, c * brightness))).join(",")})`;
}

// One neuron's value drawn as a sheet over the input square. For a hidden
// neuron, `foldT` blends its raw input (a flat or already-creased sheet) into
// its activation, so the part below zero visibly folds flat.
export function drawNeuronSurface(
  canvas,
  { model, points, extent, selected, foldT, yaw, elevation }
) {
  const { ctx, width, height } = prepareCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  const project = makeProjector(yaw, elevation, width, height);
  const isOutput = selected.layer === model.layers.length - 1;
  const layer = model.layers[selected.layer];
  const activation = ACTIVATIONS[model.activation];
  const grid = evaluateGrid(model, extent, SURFACE_RES);
  const raw = grid.pre[selected.layer];
  const n = SURFACE_RES;
  const t = isOutput ? 0 : foldT;
  const valueAt = (cell) => raw[cell * layer.fanOut + selected.index];
  const heightOf = (z) => (isOutput ? z : (1 - t) * z + t * activation.fn(z));

  let maxAbs = 1e-6;
  for (let cell = 0; cell < n * n; cell += 1) {
    const z = valueAt(cell);
    maxAbs = Math.max(maxAbs, Math.abs(z), Math.abs(isOutput ? z : activation.fn(z)));
  }
  const heightScale = 0.7 / maxAbs;
  const toUnit = (index) => -1 + (2 * index) / (n - 1);
  const items = [];

  for (let row = 0; row < n - 1; row += 1) {
    for (let col = 0; col < n - 1; col += 1) {
      const cells = [
        row * n + col,
        row * n + col + 1,
        (row + 1) * n + col + 1,
        (row + 1) * n + col,
      ];
      const coords = [
        [col, row],
        [col + 1, row],
        [col + 1, row + 1],
        [col, row + 1],
      ];
      const corners = cells.map((cell, k) => {
        const x = toUnit(coords[k][0]);
        const y = toUnit(coords[k][1]);
        const h = heightOf(valueAt(cell)) * heightScale;
        return { x, y, h, screen: project(x, y, h) };
      });
      const meanRaw = cells.reduce((sum, cell) => sum + valueAt(cell), 0) / 4;
      const depth = corners.reduce((sum, c) => sum + c.screen[2], 0) / 4;

      // Lambert shading from the quad's normal.
      const ax = corners[2].x - corners[0].x;
      const ay = corners[2].y - corners[0].y;
      const ah = corners[2].h - corners[0].h;
      const bx = corners[3].x - corners[1].x;
      const by = corners[3].y - corners[1].y;
      const bh = corners[3].h - corners[1].h;
      let nx = ay * bh - ah * by;
      let ny = ah * bx - ax * bh;
      let nh = ax * by - ay * bx;
      const length = Math.hypot(nx, ny, nh) || 1;
      nx /= length;
      ny /= length;
      nh /= length;
      if (nh < 0) {
        nx = -nx;
        ny = -ny;
        nh = -nh;
      }
      const light = Math.max(0, nx * -0.35 + ny * -0.45 + nh * 0.82);
      const brightness = 0.78 + 0.24 * light;

      let base;
      if (isOutput) {
        base = meanRaw > 0 ? CLASS_A_RGB : CLASS_B_RGB;
      } else {
        base = meanRaw > 0 || activation.isLinear ? PAPER_RGB : FOLDED_RGB;
      }

      items.push({
        depth,
        draw() {
          ctx.beginPath();
          corners.forEach((corner, k) => {
            const [sx, sy] = corner.screen;
            if (k === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
          const fill = shade(base, brightness);
          ctx.fillStyle = fill;
          ctx.strokeStyle = fill;
          ctx.lineWidth = 0.7;
          ctx.fill();
          ctx.stroke();

          // Paper grid lines every few cells, plus the sheet's outer edge.
          ctx.strokeStyle = "rgba(31, 28, 24, 0.3)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          if (col % 6 === 0) {
            ctx.moveTo(...corners[0].screen.slice(0, 2));
            ctx.lineTo(...corners[3].screen.slice(0, 2));
          }
          if (row % 6 === 0) {
            ctx.moveTo(...corners[0].screen.slice(0, 2));
            ctx.lineTo(...corners[1].screen.slice(0, 2));
          }
          ctx.stroke();

          ctx.strokeStyle = FOLD_COLORS.ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (col === 0) {
            ctx.moveTo(...corners[0].screen.slice(0, 2));
            ctx.lineTo(...corners[3].screen.slice(0, 2));
          }
          if (col === n - 2) {
            ctx.moveTo(...corners[1].screen.slice(0, 2));
            ctx.lineTo(...corners[2].screen.slice(0, 2));
          }
          if (row === 0) {
            ctx.moveTo(...corners[0].screen.slice(0, 2));
            ctx.lineTo(...corners[1].screen.slice(0, 2));
          }
          if (row === n - 2) {
            ctx.moveTo(...corners[3].screen.slice(0, 2));
            ctx.lineTo(...corners[2].screen.slice(0, 2));
          }
          ctx.stroke();
        },
      });
    }
  }

  if (isOutput) {
    points.forEach((point) => {
      const x = point.x / extent;
      const y = point.y / extent;
      const h = getLogit(model, point.x, point.y) * heightScale;
      const [sx, sy, depth] = project(x, y, h);
      items.push({
        depth: depth - 0.02,
        draw() {
          ctx.beginPath();
          ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
          ctx.fillStyle = point.label ? FOLD_COLORS.classA : FOLD_COLORS.classB;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = FOLD_COLORS.ink;
          ctx.stroke();
        },
      });
    });
  }

  // The zero plane, drawn under the sheet.
  const floor = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => project(x, y, 0));
  ctx.beginPath();
  floor.forEach(([sx, sy], k) => (k === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy)));
  ctx.closePath();
  ctx.fillStyle = "rgba(31, 28, 24, 0.05)";
  ctx.fill();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "rgba(31, 28, 24, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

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
      draw() {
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

  items.sort((a, b) => b.depth - a.depth);
  items.forEach((item) => item.draw());

  // The crease: where this neuron's input is exactly zero. With no activation
  // nothing folds there, so only the output's zero line (the boundary) is drawn.
  const creaseHeight = (isOutput ? 0 : heightOf(0)) * heightScale;
  const crease =
    isOutput || !activation.isLinear ? zeroContour(raw, n, 1, layer.fanOut, selected.index) : [];
  ctx.strokeStyle = isOutput ? FOLD_COLORS.ink : FOLD_COLORS.highlight;
  ctx.lineWidth = 2.4;
  ctx.setLineDash(isOutput ? [] : [7, 4]);
  ctx.beginPath();
  for (let k = 0; k < crease.length; k += 4) {
    const [x1, y1] = project(crease[k], crease[k + 1], creaseHeight);
    const [x2, y2] = project(crease[k + 2], crease[k + 3], creaseHeight);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Axis labels on the floor.
  ctx.fillStyle = "rgba(31, 28, 24, 0.7)";
  ctx.font = "600 11px 'Instrument Sans', sans-serif";
  const [lx1, ly1] = project(1.18, -1, 0);
  const [lx2, ly2] = project(-1, 1.18, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("x₁", lx1, ly1);
  ctx.fillText("x₂", lx2, ly2);
}
