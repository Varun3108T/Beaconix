"use client";

import { useEffect, useRef } from "react";

const CHAR_SET = " .:-=+*#%@";
const CELL_SIZE = 8;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

export default function AsciiForest() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const srcCanvas = document.createElement("canvas");
    const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
    const workCanvas = document.createElement("canvas");
    const workCtx = workCanvas.getContext("2d");

    if (!srcCtx || !workCtx) return;

    const img = new Image();
    img.src = "/images/auth-forest.jpg";

    let loaded = false;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let cellLum = new Float32Array(0);
    let cellR = new Uint8Array(0);
    let cellG = new Uint8Array(0);
    let cellB = new Uint8Array(0);
    let cellSeed = new Float32Array(0);

    const dustSpecs = Array.from({ length: 34 }, (_, i) => ({
      x: hash(i * 3 + 1),
      y: hash(i * 3 + 2),
      r: 0.6 + hash(i * 3 + 3) * 1.2,
      phase: hash(i * 7 + 5) * Math.PI * 2,
    }));

    const sampleImage = () => {
      const parent = canvas.parentElement;
      if (!parent || !loaded) return;

      width = Math.max(1, parent.clientWidth);
      height = Math.max(1, parent.clientHeight);
      canvas.width = width;
      canvas.height = height;
      srcCanvas.width = width;
      srcCanvas.height = height;
      workCanvas.width = width;
      workCanvas.height = height;

      // Draw photo with object-cover framing
      const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = (width - dw) * 0.5;
      const dy = (height - dh) * 0.5;

      srcCtx.clearRect(0, 0, width, height);
      srcCtx.drawImage(img, dx, dy, dw, dh);

      cols = Math.ceil(width / CELL_SIZE);
      rows = Math.ceil(height / CELL_SIZE);
      const total = cols * rows;
      cellLum = new Float32Array(total);
      cellR = new Uint8Array(total);
      cellG = new Uint8Array(total);
      cellB = new Uint8Array(total);
      cellSeed = new Float32Array(total);

      const data = srcCtx.getImageData(0, 0, width, height).data;

      for (let r = 0; r < rows; r++) {
        const y0 = r * CELL_SIZE;
        const y1 = Math.min(height, y0 + CELL_SIZE);
        for (let c = 0; c < cols; c++) {
          const x0 = c * CELL_SIZE;
          const x1 = Math.min(width, x0 + CELL_SIZE);
          let sr = 0;
          let sg = 0;
          let sb = 0;
          let count = 0;

          for (let y = y0; y < y1; y += 2) {
            for (let x = x0; x < x1; x += 2) {
              const i = (y * width + x) * 4;
              sr += data[i];
              sg += data[i + 1];
              sb += data[i + 2];
              count++;
            }
          }

          const avgR = count ? sr / count : 0;
          const avgG = count ? sg / count : 0;
          const avgB = count ? sb / count : 0;
          const lum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;

          const ci = r * cols + c;
          cellR[ci] = avgR;
          cellG[ci] = avgG;
          cellB[ci] = avgB;
          cellLum[ci] = lum;
          cellSeed[ci] = hash(c * 17.3 + r * 43.1);
        }
      }
    };

    const render = (nowMs: number) => {
      if (!loaded || width <= 1 || height <= 1) return;
      const t = reduceMotion ? 0 : nowMs * 0.0018;

      // 1. Softly blurred full-color forest photo underneath (bgBlur: 2, bgOpacity: 0.92)
      workCtx.clearRect(0, 0, width, height);
      workCtx.save();
      workCtx.globalAlpha = 0.94;
      workCtx.filter = "blur(1.5px) contrast(108%)";
      workCtx.drawImage(srcCanvas, 0, 0);
      workCtx.restore();

      // 2. Crisp ASCII character + halftone dot grid over every cell
      workCtx.font = `600 ${CELL_SIZE - 1}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      workCtx.textAlign = "center";
      workCtx.textBaseline = "middle";

      for (let r = 0; r < rows; r++) {
        const cy = r * CELL_SIZE + CELL_SIZE * 0.5;
        for (let c = 0; c < cols; c++) {
          const ci = r * cols + c;
          const lum = cellLum[ci];
          const seed = cellSeed[ci];

          // Gentle shimmer modulation
          const shimmer =
            Math.sin(t + seed * Math.PI * 2 + c * 0.14 + r * 0.1) * 0.5 + 0.5;

          // Darker areas (mountains & pine forest) get dense dark ASCII glyphs;
          // bright sky gets ultra-fine subtle blue-gray dots just like the reference
          const darkness = 1 - lum;
          const modulated = Math.max(
            0,
            Math.min(1, darkness + (shimmer - 0.5) * 0.14)
          );

          const charIdx = Math.min(
            CHAR_SET.length - 1,
            Math.max(1, Math.floor(modulated * (CHAR_SET.length - 1)))
          );

          const cx = c * CELL_SIZE + CELL_SIZE * 0.5;

          if (lum > 0.72) {
            // Subtle sky dot-matrix texture (fades cleanly near bright horizon)
            const skyAlpha = Math.max(0.06, (1 - lum) * 0.95 + shimmer * 0.08);
            workCtx.fillStyle = `rgba(38, 52, 68, ${skyAlpha.toFixed(3)})`;
            workCtx.fillRect(cx - 0.75, cy - 0.75, 1.5, 1.5);
          } else {
            // Rich dark-tinted ASCII glyph preserving mountain & forest color underneath
            const cr = Math.max(0, Math.round(cellR[ci] * 0.28));
            const cg = Math.max(0, Math.round(cellG[ci] * 0.28));
            const cb = Math.max(0, Math.round(cellB[ci] * 0.28));
            const alpha = Math.min(0.82, 0.34 + darkness * 0.48);
            workCtx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(2)})`;
            workCtx.fillText(CHAR_SET[charIdx], cx, cy);

            // Subtle light glint on sunlit ridges and foliage highlights
            if (shimmer > 0.88 && lum > 0.22 && lum < 0.65) {
              workCtx.fillStyle = `rgba(255,255,255,${((shimmer - 0.88) * 1.4).toFixed(2)})`;
              workCtx.fillText("·", cx, cy);
            }
          }
        }
      }

      // Copy composite to main canvas
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(workCanvas, 0, 0);

      // Subtle film dust specks (pfx.filmDust: 20)
      ctx.save();
      for (const speck of dustSpecs) {
        const f = Math.sin(t * 0.8 + speck.phase);
        if (f < 0.35) continue;
        ctx.fillStyle = `rgba(255,255,255,${((f - 0.35) * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(speck.x * width, speck.y * height, speck.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    let raf = 0;
    let lastDraw = 0;

    const start = () => {
      loaded = true;
      sampleImage();
      if (reduceMotion) {
        render(0);
      } else {
        const tick = (now: number) => {
          if (now - lastDraw >= 50) {
            lastDraw = now;
            render(now);
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }
    };

    img.onload = start;
    if (img.complete && img.naturalWidth > 0) {
      start();
    }

    const ro = new ResizeObserver(() => {
      if (!loaded) return;
      sampleImage();
      render(performance.now());
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
