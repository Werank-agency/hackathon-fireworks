"use client";

import { memo, useEffect, useRef } from "react";
import {
  clamp01,
  sceneLocalProgress,
  sceneWeights,
  smoothstep,
} from "@/lib/story-timeline";

type StoryCanvasProps = {
  progress: number;
  reducedMotion: boolean;
};

const INK = "11,22,28";
const ORANGE = "11,126,108";
const INK_MID = "51,69,77";
const TERRA_LIGHT = "111,221,196";

const COS = Math.cos(Math.PI / 6);

function rgba(rgb: string, a: number) {
  return `rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function fontStack() {
  if (typeof window === "undefined") return "sans-serif";
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-sora")
    .trim();
  return value || "sans-serif";
}

function setTracking(ctx: CanvasRenderingContext2D, value: string) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in c) c.letterSpacing = value;
}

type Point = [number, number];

type Iso = {
  s: number;
  ox: number;
  oy: number;
  p: (x: number, y: number, z?: number) => Point;
};

function makeIso(ox: number, oy: number, s: number): Iso {
  return {
    s,
    ox,
    oy,
    p(x, y, z = 0) {
      return [ox + (x - y) * COS * s, oy + (x + y) * 0.5 * s - z * s];
    },
  };
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: Point[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

type BoxStyle = {
  stroke?: string;
  strokeAlpha?: number;
  lineWidth?: number;
  topFill?: string;
  topAlpha?: number;
  leftFill?: string;
  leftAlpha?: number;
  rightFill?: string;
  rightAlpha?: number;
};

function isoBox(
  ctx: CanvasRenderingContext2D,
  iso: Iso,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  style: BoxStyle = {},
) {
  const stroke = style.stroke ?? INK;
  const strokeAlpha = style.strokeAlpha ?? 0.8;
  const lineWidth = style.lineWidth ?? 1.2;

  const top: Point[] = [
    iso.p(x, y, z + h),
    iso.p(x + w, y, z + h),
    iso.p(x + w, y + d, z + h),
    iso.p(x, y + d, z + h),
  ];
  const left: Point[] = [
    iso.p(x, y + d, z),
    iso.p(x + w, y + d, z),
    iso.p(x + w, y + d, z + h),
    iso.p(x, y + d, z + h),
  ];
  const right: Point[] = [
    iso.p(x + w, y, z),
    iso.p(x + w, y + d, z),
    iso.p(x + w, y + d, z + h),
    iso.p(x + w, y, z + h),
  ];

  const faces: Array<{ pts: Point[]; fill: string; alpha: number }> = [
    {
      pts: left,
      fill: style.leftFill ?? INK,
      alpha: style.leftAlpha ?? 0.05,
    },
    {
      pts: right,
      fill: style.rightFill ?? INK,
      alpha: style.rightAlpha ?? 0.03,
    },
    {
      pts: top,
      fill: style.topFill ?? INK,
      alpha: style.topAlpha ?? 0.015,
    },
  ];

  ctx.lineJoin = "round";
  for (const face of faces) {
    tracePoly(ctx, face.pts);
    if (face.alpha > 0) {
      ctx.fillStyle = rgba(face.fill, face.alpha);
      ctx.fill();
    }
    ctx.strokeStyle = rgba(stroke, strokeAlpha);
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function isoRect(
  ctx: CanvasRenderingContext2D,
  iso: Iso,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
) {
  tracePoly(ctx, [
    iso.p(x, y, z),
    iso.p(x + w, y, z),
    iso.p(x + w, y + d, z),
    iso.p(x, y + d, z),
  ]);
}

function caption(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  alpha: number,
  color: string = INK,
  align: CanvasTextAlign = "center",
) {
  ctx.save();
  ctx.font = `700 ${size}px ${fontStack()}`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(color, alpha);
  setTracking(ctx, `${(size * 0.15).toFixed(2)}px`);
  ctx.fillText(text, x, y);
  setTracking(ctx, "0px");
  ctx.restore();
}

function checkMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  stroke: string,
  width: number,
) {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.44, cy + r * 0.04);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.38);
  ctx.lineTo(cx + r * 0.48, cy - r * 0.34);
  ctx.stroke();
  ctx.restore();
}

type Shift = { x: number; y: number };

/* ------------------------------ Scene 1 — set your budget ------------------------------ */

function drawBudgetScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lp: number,
  time: number,
  reduce: boolean,
  shift: Shift,
) {
  const s = Math.min(w / 13.4, h / 11.2);
  const iso = makeIso(w / 2 + shift.x, h * 0.6 + shift.y, s);
  const reveal = reduce ? 1 : smoothstep(lp / 0.5);

  // Platform
  isoBox(ctx, iso, -2.7, -2.7, 0, 5.4, 5.4, 0.16, {
    strokeAlpha: 0.7,
    lineWidth: 1.25,
    topAlpha: 0.018,
    leftAlpha: 0.035,
    rightAlpha: 0.025,
  });

  // Allocation strips inlaid on the platform top
  const stripY = -0.32;
  const stripD = 0.64;
  const startX = -2.25;
  const totalW = 4.5;
  const segments = [
    { share: 0.36, rgb: ORANGE },
    { share: 0.08, rgb: TERRA_LIGHT },
    { share: 0.38, rgb: INK_MID },
    { share: 0.06, rgb: ORANGE },
  ];
  const gap = 0.06;
  const revealW = totalW * (0.14 + 0.86 * reveal);
  let cursor = 0;
  for (const seg of segments) {
    const segStart = cursor;
    const segEnd = cursor + totalW * seg.share;
    cursor = segEnd;
    const visEnd = Math.min(segEnd, revealW);
    if (visEnd <= segStart + 0.02) continue;
    const width = Math.max(0.02, visEnd - segStart - gap);
    isoRect(ctx, iso, startX + segStart, stripY, 0.16, width, stripD);
    ctx.fillStyle = rgba(seg.rgb, 0.92);
    ctx.fill();
  }

  // Orange knob at the budget-used mark
  const knobX = startX + revealW;
  isoBox(
    ctx,
    iso,
    knobX - 0.08,
    stripY - 0.07,
    0.16,
    0.16,
    stripD + 0.14,
    0.8,
    {
      stroke: ORANGE,
      strokeAlpha: 0.95,
      lineWidth: 1.35,
      topFill: ORANGE,
      topAlpha: 0.95,
      leftFill: ORANGE,
      leftAlpha: 0.55,
      rightFill: ORANGE,
      rightAlpha: 0.36,
    },
  );

  // Dashed slider rail in front
  ctx.save();
  ctx.setLineDash([2.4, 4]);
  ctx.lineDashOffset = reduce ? 0 : -time * 10;
  const [r1x, r1y] = iso.p(-2.25, 1.65, 0.16);
  const [r2x, r2y] = iso.p(2.25, 1.65, 0.16);
  ctx.beginPath();
  ctx.moveTo(r1x, r1y);
  ctx.lineTo(r2x, r2y);
  ctx.strokeStyle = rgba(INK, 0.26);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // End ticks on the rail
  ctx.strokeStyle = rgba(INK, 0.4);
  ctx.lineWidth = 1;
  for (const tx of [-2.25, 2.25]) {
    const [ax, ay] = iso.p(tx, 1.5, 0.16);
    const [bx, by] = iso.p(tx, 1.8, 0.16);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // Caption
  const capSize = Math.max(8.5, Math.min(11, w * 0.02));
  caption(ctx, "WHOLE TRIP · 5 NIGHTS", w / 2, h * 0.075, capSize, 0.55);

  // Big amount — orange currency mark, ink digits
  const amountSize = Math.min(w * 0.2, h * 0.23);
  const stack = fontStack();
  ctx.save();
  ctx.font = `800 ${amountSize}px ${stack}`;
  const dollar = "$";
  const digits = "750";
  const wDollar = ctx.measureText(dollar).width;
  const wDigits = ctx.measureText(digits).width;
  const gapAmount = amountSize * 0.03;
  const totalAmountW = wDollar + gapAmount + wDigits;
  const amountX = w / 2 - totalAmountW / 2;
  const amountY =
    h * 0.28 + (reduce ? 0 : Math.sin(time * 1.1) * 2.5);
  ctx.textAlign = "left";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgba(ORANGE, 1);
  ctx.fillText(dollar, amountX, amountY);
  ctx.fillStyle = rgba(INK, 0.94);
  ctx.fillText(digits, amountX + wDollar + gapAmount, amountY);
  ctx.restore();

  // Legend dots under the platform
  const legendY = h * 0.93;
  const dotR = Math.max(2.4, w * 0.006);
  const barW = Math.max(18, w * 0.045);
  const barH = Math.max(2, w * 0.0045);
  const itemGap = Math.max(14, w * 0.03);
  const items = [ORANGE, INK_MID, TERRA_LIGHT];
  const itemW = dotR * 2 + barW + 6;
  const groupW = items.length * itemW + (items.length - 1) * itemGap;
  let lx = w / 2 - groupW / 2;
  for (const color of items) {
    ctx.fillStyle = rgba(color, 0.95);
    ctx.beginPath();
    ctx.arc(lx + dotR, legendY, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(lx + dotR * 2 + 6, legendY - barH / 2, barW, barH, barH / 2);
    ctx.fill();
    lx += itemW + itemGap;
  }
}

/* --------------------------- Scene 2 — AI picks what fits --------------------------- */

const GRID_COLS = 4;
const GRID_ROWS = 3;
const FIT_TILES = new Set(["0-1", "1-2", "2-0", "3-1"]);

function drawPickScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lp: number,
  time: number,
  reduce: boolean,
  shift: Shift,
) {
  const s = Math.min(w / 14.6, h / 11.4);
  const iso = makeIso(w / 2 + shift.x, h * 0.56 + shift.y, s);

  const tile = 0.78;
  const gap = 0.26;
  const gridW = GRID_COLS * tile + (GRID_COLS - 1) * gap;
  const gridD = GRID_ROWS * tile + (GRID_ROWS - 1) * gap;
  const x0 = -gridW / 2;
  const y0 = -gridD / 2;

  // Faint ground outline
  isoRect(ctx, iso, x0 - 0.45, y0 - 0.45, 0, gridW + 0.9, gridD + 0.9);
  ctx.strokeStyle = rgba(INK, 0.14);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Scan line position along y
  const scanStart = y0 - 0.4;
  const scanEnd = y0 + gridD + 0.4;
  const scanY = reduce
    ? scanEnd + 1
    : scanStart +
      (scanEnd - scanStart) * smoothstep(clamp01(lp / 0.9));

  // Orange trail behind the scan line
  const [t1x, t1y] = iso.p(x0 - 0.45, scanStart, 0.04);
  const [t2x, t2y] = iso.p(x0 + gridW + 0.45, scanStart, 0.04);
  const [t3x, t3y] = iso.p(x0 + gridW + 0.45, scanY, 0.04);
  const [t4x, t4y] = iso.p(x0 - 0.45, scanY, 0.04);
  tracePoly(ctx, [
    [t1x, t1y],
    [t2x, t2y],
    [t3x, t3y],
    [t4x, t4y],
  ]);
  ctx.fillStyle = rgba(ORANGE, 0.035);
  ctx.fill();

  // Tiles, back to front
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tx = x0 + col * (tile + gap);
      const ty = y0 + row * (tile + gap);
      const centerY = ty + tile / 2;
      const isFit = FIT_TILES.has(`${col}-${row}`);
      const scanned = clamp01((scanY - centerY + 0.45) / 0.7);
      const highlight = isFit ? smoothstep(scanned) : 0;

      if (isFit) {
        const lift = 0.2 * highlight;
        isoBox(ctx, iso, tx, ty, 0.04, tile, tile, 0.14 + lift, {
          stroke: ORANGE,
          strokeAlpha: 0.32 + 0.62 * highlight,
          lineWidth: 1 + 0.25 * highlight,
          topFill: ORANGE,
          topAlpha: 0.05 + 0.16 * highlight,
          leftFill: ORANGE,
          leftAlpha: 0.03 + 0.12 * highlight,
          rightFill: ORANGE,
          rightAlpha: 0.02 + 0.08 * highlight,
        });

        if (highlight > 0.05) {
          // Floating check badge
          const bob = reduce
            ? 0
            : Math.sin(time * 1.7 + col * 0.9 + row) * 0.05;
          const [bx, by] = iso.p(
            tx + tile / 2,
            ty + tile / 2,
            0.52 + lift + bob,
          );
          const r = s * 0.24 * highlight;
          ctx.fillStyle = rgba(ORANGE, 0.95 * highlight);
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
          checkMark(ctx, bx, by, r, rgba(INK, highlight), Math.max(1.3, r * 0.34));
        }
      } else {
        const dim = 1 - 0.4 * smoothstep(scanned);
        isoBox(ctx, iso, tx, ty, 0.04, tile, tile, 0.12, {
          strokeAlpha: 0.32 * dim,
          lineWidth: 1,
          topAlpha: 0.015,
          leftAlpha: 0.025 * dim,
          rightAlpha: 0.018 * dim,
        });
      }
    }
  }

  // Scan line with soft glow
  if (!reduce) {
    const [s1x, s1y] = iso.p(x0 - 0.5, scanY, 0.08);
    const [s2x, s2y] = iso.p(x0 + gridW + 0.5, scanY, 0.08);
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = rgba(ORANGE, 0.14);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s1x, s1y);
    ctx.lineTo(s2x, s2y);
    ctx.stroke();
    ctx.strokeStyle = rgba(ORANGE, 0.9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s1x, s1y);
    ctx.lineTo(s2x, s2y);
    ctx.stroke();
    ctx.restore();

    // Small diamond markers at the scan line ends
    for (const [mx, my] of [
      [s1x, s1y],
      [s2x, s2y],
    ] as Point[]) {
      ctx.fillStyle = rgba(ORANGE, 0.95);
      ctx.beginPath();
      ctx.moveTo(mx, my - 3.2);
      ctx.lineTo(mx + 3.2, my);
      ctx.lineTo(mx, my + 3.2);
      ctx.lineTo(mx - 3.2, my);
      ctx.closePath();
      ctx.fill();
    }
  }

  const capSize = Math.max(8.5, Math.min(11, w * 0.02));
  caption(ctx, "AI PICKING WHAT FITS", w / 2, h * 0.075, capSize, 0.55);
  caption(
    ctx,
    "12 CHECKED · 4 FIT YOUR $750 BUDGET",
    w / 2,
    h * 0.945,
    capSize * 0.9,
    0.45,
  );
}

/* --------------------------- Scene 3 — one clear total (ink + orange) --------------------------- */

function drawTotalScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lp: number,
  time: number,
  reduce: boolean,
  shift: Shift,
) {
  const s = Math.min(w / 14, h / 10.6);
  const ox = w * 0.4 + shift.x;
  const oy = h * 0.74 + shift.y;
  const iso = makeIso(ox, oy, s);

  const plates = [
    { label: "FLIGHT", price: "$270" },
    { label: "TRANSPORT", price: "$60" },
    { label: "STAY", price: "$345" },
    { label: "EXPERIENCE", price: "$75" },
  ];
  const plateW = 2.1;
  const plateH = 0.15;
  const gapZ = 0.82;
  const startX = -plateW / 2;
  const startY = -plateW / 2;
  const labelX = w * 0.6;
  const priceX = w * 0.95;
  const stack = fontStack();

  plates.forEach((plate, i) => {
    const rise = reduce ? 1 : smoothstep((lp - i * 0.07) / 0.42);
    const z = i * gapZ + (1 - rise) * 0.4;
    ctx.save();
    ctx.globalAlpha = 0.2 + 0.8 * rise;

    isoBox(ctx, iso, startX, startY, z, plateW, plateW, plateH, {
      stroke: INK,
      strokeAlpha: 0.85,
      lineWidth: 1.2,
      topFill: INK,
      topAlpha: 0.015,
      leftFill: INK,
      leftAlpha: 0.05,
      rightFill: INK,
      rightAlpha: 0.03,
    });

    // Orange dot on the top face
    const [dx, dy] = iso.p(
      startX + plateW - 0.22,
      startY + plateW - 0.22,
      z + plateH,
    );
    ctx.fillStyle = rgba(ORANGE, 0.95);
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(2, s * 0.075), 0, Math.PI * 2);
    ctx.fill();

    // Leader line from the right corner of the plate
    const [cx, cy] = iso.p(startX + plateW, startY, z + plateH);
    const rowY = cy;
    ctx.strokeStyle = rgba(INK, 0.28);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 6, rowY);
    ctx.lineTo(labelX - 8, rowY);
    ctx.stroke();

    const rowFont = Math.max(8.5, Math.min(11.5, w * 0.021));
    ctx.font = `700 ${rowFont}px ${stack}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = rgba(INK, 0.78);
    setTracking(ctx, `${(rowFont * 0.12).toFixed(2)}px`);
    ctx.fillText(plate.label, labelX, rowY);
    setTracking(ctx, "0px");
    ctx.textAlign = "right";
    ctx.font = `700 ${rowFont * 1.15}px ${stack}`;
    ctx.fillStyle = rgba(ORANGE, 0.98);
    ctx.fillText(plate.price, priceX, rowY);
    ctx.restore();
  });

  // Dashed orange connector from the total down to the stack
  const topZ = (plates.length - 1) * gapZ + plateH;
  const [stackTopX, stackTopY] = iso.p(0, 0, topZ);
  const totalCenterY = h * 0.21;
  const bigFont = Math.min(w * 0.125, h * 0.16);
  const appear = reduce ? 1 : smoothstep((lp - 0.35) / 0.35);

  ctx.save();
  ctx.globalAlpha = appear;
  ctx.setLineDash([2.6, 4]);
  ctx.lineDashOffset = reduce ? 0 : -time * 9;
  ctx.strokeStyle = rgba(ORANGE, 0.55);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(stackTopX, totalCenterY + bigFont * 0.75);
  ctx.lineTo(stackTopX, stackTopY - 10);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = rgba(ORANGE, 0.95);
  ctx.beginPath();
  ctx.arc(stackTopX, stackTopY - 10, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Total block
  ctx.save();
  ctx.globalAlpha = appear;
  const scale = reduce ? 1 : 0.94 + 0.06 * appear;
  ctx.translate(stackTopX, totalCenterY);
  ctx.scale(scale, scale);

  ctx.font = `800 ${bigFont}px ${stack}`;
  const amount = "$750";
  const amountW = ctx.measureText(amount).width;
  const badgeR = Math.max(8, bigFont * 0.2);
  const gapBadge = badgeR * 0.55;
  const blockW = badgeR * 2 + gapBadge + amountW;
  const blockLeft = -blockW / 2;

  // Orange check badge
  ctx.fillStyle = rgba(ORANGE, 1);
  ctx.beginPath();
  ctx.arc(blockLeft + badgeR, 0, badgeR, 0, Math.PI * 2);
  ctx.fill();
  checkMark(
    ctx,
    blockLeft + badgeR,
    0,
    badgeR,
    rgba(INK, 1),
    Math.max(1.4, badgeR * 0.32),
  );

  // Big orange total
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 ${bigFont}px ${stack}`;
  ctx.fillStyle = rgba(ORANGE, 1);
  ctx.fillText(amount, blockLeft + badgeR * 2 + gapBadge, bigFont * 0.34);

  // Labels above and below
  const small = Math.max(8, Math.min(10.5, w * 0.019));
  caption(ctx, "TOTAL", 0, -bigFont * 0.52, small, 0.6, INK);
  caption(ctx, "FITS YOUR BUDGET", 0, bigFont * 0.72, small, 0.85, ORANGE);
  ctx.restore();
}

/* ---------------------------------- Canvas component ---------------------------------- */

export const StoryCanvas = memo(function StoryCanvas({
  progress,
  reducedMotion,
}: StoryCanvasProps) {
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let disposed = false;
    let running = false;
    let raf = 0;
    let intro = 0;
    let lastTime = performance.now();
    const pointer = { x: 0, y: 0, active: 0, target: 0 };

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const renderFrame = (now: number) => {
      if (width <= 0 || height <= 0) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const time = now / 1000;

      if (!reducedMotion) {
        intro = Math.min(1, intro + dt * 1.6);
        pointer.active +=
          (pointer.target - pointer.active) * Math.min(1, dt * 7);
      } else {
        intro = 1;
      }
      const easeIntro = 1 - Math.pow(1 - intro, 3);

      const p = reducedMotion ? 1 : clamp01(progressRef.current);

      const shift: Shift = {
        x: ((pointer.x - width / 2) / Math.max(1, width)) * 16 * pointer.active,
        y: ((pointer.y - height / 2) / Math.max(1, height)) * 10 * pointer.active,
      };

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalAlpha = easeIntro;

      if (reducedMotion) {
        drawTotalScene(ctx, width, height, 1, 0, true, { x: 0, y: 0 });
      } else {
        const [w1, w2, w3] = sceneWeights(p);
        const [lp1, lp2, lp3] = sceneLocalProgress(p);

        if (w1 > 0.01) {
          ctx.save();
          ctx.globalAlpha = easeIntro * w1;
          drawBudgetScene(ctx, width, height, lp1, time, false, shift);
          ctx.restore();
        }
        if (w2 > 0.01) {
          ctx.save();
          ctx.globalAlpha = easeIntro * w2;
          drawPickScene(ctx, width, height, lp2, time, false, shift);
          ctx.restore();
        }
        if (w3 > 0.01) {
          ctx.save();
          ctx.globalAlpha = easeIntro * w3;
          drawTotalScene(ctx, width, height, lp3, time, false, shift);
          ctx.restore();
        }
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      renderFrame(now);
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (running || reducedMotion) return;
      running = true;
      lastTime = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.target = 1;
    };
    const onPointerLeave = () => {
      pointer.target = 0;
    };

    resize();
    if (reducedMotion) renderFrame(performance.now());

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (reducedMotion) renderFrame(performance.now());
          else start();
        } else {
          stop();
        }
      },
      { rootMargin: "10% 0px" },
    );
    io.observe(wrap);

    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion || !running) renderFrame(performance.now());
    });
    ro.observe(wrap);

    wrap.addEventListener("pointermove", onPointerMove);
    wrap.addEventListener("pointerleave", onPointerLeave);

    const onFonts = () => {
      if (!disposed && (reducedMotion || !running)) renderFrame(performance.now());
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(onFonts);
    }

    return () => {
      disposed = true;
      stop();
      io.disconnect();
      ro.disconnect();
      wrap.removeEventListener("pointermove", onPointerMove);
      wrap.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [reducedMotion]);

  return (
    <div ref={wrapRef} className="relative block h-full w-full">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </div>
  );
});
