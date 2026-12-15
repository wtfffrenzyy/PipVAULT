import React, { useEffect, useRef } from 'react';

interface EngravedCandlestickCanvasProps {
  theme?: 'dark' | 'light';
  className?: string;
}

interface CandleSpec {
  high: number;
  low: number;
  open: number;
  close: number;
  emphasis?: boolean;
}

// Curated rhythmic market swing engraved in fine horizontal line-art
const ENGRAVED_CANDLES: CandleSpec[] = [
  { open: 0.34, close: 0.44, high: 0.51, low: 0.27 },
  { open: 0.44, close: 0.39, high: 0.49, low: 0.32 },
  { open: 0.39, close: 0.55, high: 0.62, low: 0.34, emphasis: true },
  { open: 0.55, close: 0.49, high: 0.60, low: 0.44 },
  { open: 0.49, close: 0.41, high: 0.54, low: 0.33 },
  { open: 0.41, close: 0.58, high: 0.67, low: 0.38 },
  { open: 0.58, close: 0.72, high: 0.81, low: 0.52, emphasis: true },
  { open: 0.72, close: 0.64, high: 0.77, low: 0.57 },
  { open: 0.64, close: 0.70, high: 0.78, low: 0.59 },
  { open: 0.70, close: 0.58, high: 0.75, low: 0.49 },
  { open: 0.58, close: 0.76, high: 0.88, low: 0.55, emphasis: true },
  { open: 0.76, close: 0.84, high: 0.93, low: 0.71 },
  { open: 0.84, close: 0.78, high: 0.90, low: 0.70 },
  { open: 0.78, close: 0.89, high: 0.96, low: 0.74, emphasis: true },
];

function detectIsLightTheme(themeProp?: 'dark' | 'light'): boolean {
  if (typeof document !== 'undefined') {
    const html = document.documentElement;
    if (html.getAttribute('data-theme-mode') === 'light' || html.classList.contains('light')) {
      return true;
    }
    if (html.getAttribute('data-theme-mode') === 'dark' || html.classList.contains('dark')) {
      return false;
    }
  }
  return themeProp === 'light';
}

export const EngravedCandlestickCanvas: React.FC<EngravedCandlestickCanvasProps> = ({
  theme,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const draw = () => {
      const rect = parent.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      const height = Math.max(120, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const isLight = detectIsLightTheme(theme);
      const inkRgb = isLight ? '11, 19, 16' : '238, 245, 240';
      const emeraldRgb = isLight ? '5, 150, 105' : '46, 230, 166';

      const padX = Math.max(14, width * 0.06);
      const padTop = Math.max(12, height * 0.1);
      const padBottom = Math.max(14, height * 0.12);
      const plotW = Math.max(60, width - padX * 2);
      const plotH = Math.max(60, height - padTop - padBottom);

      // Subtle architectural baseline guide lines
      ctx.lineWidth = 0.75;
      for (let i = 1; i <= 4; i += 1) {
        const y = Math.round(padTop + (plotH * i) / 5) + 0.5;
        ctx.strokeStyle = `rgba(${inkRgb}, ${isLight ? 0.055 : 0.045})`;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(width - padX, y);
        ctx.stroke();
      }

      // Fine engraved equilibrium curve flowing behind candles
      ctx.beginPath();
      ENGRAVED_CANDLES.forEach((candle, idx) => {
        const x = padX + ((idx + 0.5) / ENGRAVED_CANDLES.length) * plotW;
        const mid = (candle.open + candle.close) * 0.5;
        const y = padTop + (1 - mid) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = `rgba(${emeraldRgb}, ${isLight ? 0.2 : 0.18})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const slotW = plotW / ENGRAVED_CANDLES.length;
      const bodyW = Math.max(8, Math.min(22, slotW * 0.56));
      const hatchStep = 3.2;

      ENGRAVED_CANDLES.forEach((candle, idx) => {
        const cx = padX + (idx + 0.5) * slotW;
        const yHigh = padTop + (1 - candle.high) * plotH;
        const yLow = padTop + (1 - candle.low) * plotH;
        const yOpen = padTop + (1 - candle.open) * plotH;
        const yClose = padTop + (1 - candle.close) * plotH;

        const bodyTop = Math.min(yOpen, yClose);
        const bodyBottom = Math.max(yOpen, yClose);
        const bodyH = Math.max(6, bodyBottom - bodyTop);
        const bullish = candle.close >= candle.open;
        const left = cx - bodyW / 2;
        const right = cx + bodyW / 2;

        // Horizontal progress fade so left edge gently breathes into hero typography
        const progressFade = 0.36 + (idx / Math.max(1, ENGRAVED_CANDLES.length - 1)) * 0.64;

        // Upper & lower engraved wicks
        ctx.strokeStyle = candle.emphasis
          ? `rgba(${emeraldRgb}, ${(isLight ? 0.42 : 0.45) * progressFade})`
          : `rgba(${inkRgb}, ${(isLight ? 0.24 : 0.22) * progressFade})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(cx) + 0.5, yHigh);
        ctx.lineTo(Math.round(cx) + 0.5, bodyTop);
        ctx.moveTo(Math.round(cx) + 0.5, bodyBottom);
        ctx.lineTo(Math.round(cx) + 0.5, yLow);
        ctx.stroke();

        // Horizontal line-engraved candlestick body
        const lineAlpha = bullish
          ? (isLight ? 0.34 : 0.32) * progressFade
          : (isLight ? 0.19 : 0.17) * progressFade;
        const strokeColor = candle.emphasis
          ? `rgba(${emeraldRgb}, ${(isLight ? 0.46 : 0.48) * progressFade})`
          : `rgba(${inkRgb}, ${lineAlpha})`;

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = bullish ? 1 : 0.85;

        const step = bullish ? hatchStep : hatchStep * 1.45;
        for (let y = bodyTop + 1.5; y <= bodyBottom - 1; y += step) {
          const inset = bullish ? 0.5 : 1.5;
          ctx.beginPath();
          ctx.moveTo(left + inset, Math.round(y) + 0.5);
          ctx.lineTo(right - inset, Math.round(y) + 0.5);
          ctx.stroke();
        }

        // Crisp engraved border frame
        ctx.strokeStyle = candle.emphasis
          ? `rgba(${emeraldRgb}, ${(isLight ? 0.48 : 0.52) * progressFade})`
          : `rgba(${inkRgb}, ${(isLight ? 0.28 : 0.26) * progressFade})`;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(
          Math.round(left) + 0.5,
          Math.round(bodyTop) + 0.5,
          Math.round(bodyW),
          Math.round(bodyH)
        );
      });

      ctx.restore();
    };

    draw();

    const resizeObserver = new ResizeObserver(() => {
      draw();
    });
    resizeObserver.observe(parent);

    const mutationObserver = new MutationObserver(() => {
      draw();
    });
    mutationObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme-mode'],
    });

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full h-full pointer-events-none select-none ${className}`}
    />
  );
};
