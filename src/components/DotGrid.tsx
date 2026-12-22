'use client';
import React, { useRef, useEffect, useCallback, useMemo } from 'react';

import './DotGrid.css';

interface DotGridProps {
  dotSize?: number;
  gap?: number;
  proximity?: number;
  speedTrigger?: number;
  shockRadius?: number;
  shockStrength?: number;
  maxSpeed?: number;
  resistance?: number;
  returnDuration?: number;
  className?: string;
  style?: React.CSSProperties;
  colorScheme?: 'default' | 'deep-blue' | 'white';
  dotColor?: { r: number; g: number; b: number };
}

interface Dot {
  cx: number;
  cy: number;
  xOffset: number;
  yOffset: number;
  isLeft: boolean;
}

const TOUCH_MOUSE_GUARD_MS = 700;
const BASE_ALPHA = 0.15;
const DESKTOP_MAX_ALPHA = 0.8;
const TOUCH_MAX_ALPHA = 0.7;
const DESKTOP_MAX_PUSH = 12;
const TOUCH_MAX_PUSH = 9;
const TOUCH_PROXIMITY_SCALE = 1.15;

const smoothstep = (t: number) => t * t * (3 - 2 * t);

const DotGrid: React.FC<DotGridProps> = ({
  dotSize = 16,
  gap = 32,
  proximity = 150,
  className = '',
  style,
  colorScheme = 'default',
  dotColor,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dotsRef = useRef<Dot[]>([]);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const requestDrawRef = useRef<() => void>(() => {});
  const pointerRef = useRef({
    x: -9999,
    y: -9999,
    targetX: -9999,
    targetY: -9999,
    strength: 0,
    strengthTarget: 0,
    isTouch: false,
    lastTouchTime: 0,
  });

  const circlePath = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const p = new Path2D();
    p.arc(0, 0, dotSize / 2, 0, Math.PI * 2);
    return p;
  }, [dotSize]);

  const buildGrid = useCallback(() => {
    const wrap = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const { width, height } = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    sizeRef.current = { width, height, dpr };
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const cols = Math.floor((width + gap) / (dotSize + gap));
    const rows = Math.floor((height + gap) / (dotSize + gap));
    const cell = dotSize + gap;

    const gridW = cell * cols - gap;
    const gridH = cell * rows - gap;

    const extraX = width - gridW;
    const extraY = height - gridH;

    const startX = extraX / 2 + dotSize / 2;
    const startY = extraY / 2 + dotSize / 2;
    const midX = width / 2;

    const dots: Dot[] = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cx = startX + x * cell;
        const cy = startY + y * cell;
        dots.push({ cx, cy, xOffset: 0, yOffset: 0, isLeft: cx < midX });
      }
    }
    dotsRef.current = dots;
    requestDrawRef.current();
  }, [dotSize, gap]);

  useEffect(() => {
    if (!circlePath) return;

    const fixedRgb = dotColor
      ? dotColor
      : colorScheme === 'white'
        ? { r: 255, g: 255, b: 255 }
        : colorScheme === 'deep-blue'
          ? { r: 35, g: 95, b: 215 }
          : null;
    const leftRgb = { r: 34, g: 195, b: 94 };
    const rightRgb = { r: 240, g: 66, b: 66 };

    const step = (now: number) => {
      rafRef.current = null;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dt = lastFrameTimeRef.current
        ? Math.min((now - lastFrameTimeRef.current) / 1000, 0.05)
        : 1 / 60;
      lastFrameTimeRef.current = now;

      const { width, height, dpr } = sizeRef.current;
      if (width === 0 || height === 0) return;

      const pr = pointerRef.current;

      // Smoothly interpolate pointer strength (faster in, softer out on touch lift / window leave)
      const strengthRate = pr.strengthTarget > pr.strength
        ? (pr.isTouch ? 15 : 18)
        : (pr.isTouch ? 4.2 : 6);
      const strengthLerp = 1 - Math.exp(-strengthRate * dt);
      pr.strength += (pr.strengthTarget - pr.strength) * strengthLerp;
      if (Math.abs(pr.strengthTarget - pr.strength) < 0.002) {
        pr.strength = pr.strengthTarget;
      }

      // Smoothly track finger/cursor position so motion feels silky
      if (pr.isTouch && pr.strength > 0.001) {
        const posLerp = 1 - Math.exp(-22 * dt);
        pr.x += (pr.targetX - pr.x) * posLerp;
        pr.y += (pr.targetY - pr.y) * posLerp;
      } else {
        pr.x = pr.targetX;
        pr.y = pr.targetY;
      }

      const activeStrength = pr.strength;
      const effectiveProximity = pr.isTouch ? proximity * TOUCH_PROXIMITY_SCALE : proximity;
      const proxSq = effectiveProximity * effectiveProximity;
      const maxPush = pr.isTouch ? TOUCH_MAX_PUSH : DESKTOP_MAX_PUSH;
      const maxAlpha = pr.isTouch ? TOUCH_MAX_ALPHA : DESKTOP_MAX_ALPHA;

      // Frame-rate independent damping toward target offset (no elastic snap-back)
      const offsetLerp = 1 - Math.exp(-11 * dt);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let needsMoreFrames =
        Math.abs(pr.strengthTarget - pr.strength) > 0.002 ||
        (pr.isTouch &&
          pr.strength > 0.001 &&
          (Math.abs(pr.targetX - pr.x) > 0.1 || Math.abs(pr.targetY - pr.y) > 0.1));

      const dots = dotsRef.current;
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        let targetX = 0;
        let targetY = 0;
        let alpha = BASE_ALPHA;

        if (activeStrength > 0.001) {
          const dx = dot.cx - pr.x;
          const dy = dot.cy - pr.y;
          const dsq = dx * dx + dy * dy;

          if (dsq < proxSq) {
            const dist = Math.sqrt(dsq);
            const t = 1 - dist / effectiveProximity;
            const eased = smoothstep(t);
            const weight = eased * activeStrength;

            alpha = BASE_ALPHA + (maxAlpha - BASE_ALPHA) * weight;

            if (dist > 0.1) {
              const push = maxPush * weight;
              targetX = (dx / dist) * push;
              targetY = (dy / dist) * push;
            }
          }
        }

        const diffX = targetX - dot.xOffset;
        const diffY = targetY - dot.yOffset;
        if (Math.abs(diffX) > 0.02 || Math.abs(diffY) > 0.02) {
          dot.xOffset += diffX * offsetLerp;
          dot.yOffset += diffY * offsetLerp;
          needsMoreFrames = true;
        } else {
          dot.xOffset = targetX;
          dot.yOffset = targetY;
        }

        const rgb = fixedRgb ?? (dot.isLeft ? leftRgb : rightRgb);
        ctx.setTransform(
          dpr,
          0,
          0,
          dpr,
          (dot.cx + dot.xOffset) * dpr,
          (dot.cy + dot.yOffset) * dpr
        );
        ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
        ctx.fill(circlePath);
      }

      if (needsMoreFrames) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        lastFrameTimeRef.current = 0;
      }
    };

    const scheduleFrame = () => {
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    requestDrawRef.current = scheduleFrame;
    scheduleFrame();

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTimeRef.current = 0;
    };
  }, [proximity, circlePath, colorScheme, dotColor]);

  useEffect(() => {
    buildGrid();
    let ro: ResizeObserver | null = null;
    if (typeof window !== 'undefined' && 'ResizeObserver' in window) {
      ro = new ResizeObserver(buildGrid);
      if (wrapperRef.current) {
        ro.observe(wrapperRef.current);
      }
    } else {
      window.addEventListener('resize', buildGrid);
    }
    return () => {
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', buildGrid);
    };
  }, [buildGrid]);

  useEffect(() => {
    const getLocalPos = (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const onMouseMove = (e: MouseEvent) => {
      const pr = pointerRef.current;
      // Ignore synthetic mouse events emitted by mobile browsers after touch
      if (performance.now() - pr.lastTouchTime < TOUCH_MOUSE_GUARD_MS) return;

      const pos = getLocalPos(e.clientX, e.clientY);
      if (!pos) return;

      pr.isTouch = false;
      pr.targetX = pos.x;
      pr.targetY = pos.y;
      pr.x = pos.x;
      pr.y = pos.y;
      pr.strengthTarget = 1;
      requestDrawRef.current();
    };

    const onMouseLeave = () => {
      const pr = pointerRef.current;
      if (pr.isTouch) return;
      pr.strengthTarget = 0;
      requestDrawRef.current();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const touch = e.touches[0];
      const pos = getLocalPos(touch.clientX, touch.clientY);
      if (!pos) return;

      const pr = pointerRef.current;
      pr.lastTouchTime = performance.now();
      pr.isTouch = true;
      pr.targetX = pos.x;
      pr.targetY = pos.y;
      // Snap on fresh touch so the highlight doesn't streak from the previous tap
      if (pr.strength < 0.08) {
        pr.x = pos.x;
        pr.y = pos.y;
      }
      pr.strengthTarget = 1;
      requestDrawRef.current();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const touch = e.touches[0];
      const pos = getLocalPos(touch.clientX, touch.clientY);
      if (!pos) return;

      const pr = pointerRef.current;
      pr.lastTouchTime = performance.now();
      pr.isTouch = true;
      pr.targetX = pos.x;
      pr.targetY = pos.y;
      pr.strengthTarget = 1;
      requestDrawRef.current();
    };

    const onTouchEnd = (e: TouchEvent) => {
      const pr = pointerRef.current;
      pr.lastTouchTime = performance.now();
      if (e.touches.length === 0) {
        pr.strengthTarget = 0;
        requestDrawRef.current();
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      document.documentElement.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  return (
    <section className={`dot-grid ${className}`} style={style} aria-hidden="true">
      <div ref={wrapperRef} className="dot-grid__wrap">
        <canvas ref={canvasRef} className="dot-grid__canvas" />
      </div>
    </section>
  );
};

export default DotGrid;
