import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  ArrowUpRight,
  Type,
  Square,
  Tag,
  Trash2,
  Undo2,
  Check,
  Crop,
  RotateCcw,
  Maximize,
  Sparkles,
  Move,
  X,
  Highlighter,
} from 'lucide-react';

export interface Annotation {
  id: string;
  type: 'arrow' | 'line' | 'rect' | 'rect_fill' | 'text' | 'badge';
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  color: string;
  text?: string;
  fontSize?: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ScreenshotAnnotatorProps {
  imageUrl: string;
  onSaveAnnotatedImage: (annotatedBase64: string) => void;
  onCancel: () => void;
  initialMode?: 'draw' | 'crop';
}

const QUICK_TEXT_PRESETS = [
  'Entry Point',
  'Stop Loss',
  'Take Profit',
  'Breakout',
  'Support',
  'Resistance',
  'Liquidity Grab',
  'Fair Value Gap',
  'CHoCH / MSS',
];

const PRESET_COLORS = [
  '#22c55e', // Emerald
  '#ef4444', // Red
  '#3b82f6', // Blue
  '#f59e0b', // Amber
  '#a855f7', // Purple
  '#ffffff', // White
  '#06b6d4', // Cyan
];

export const ScreenshotAnnotator: React.FC<ScreenshotAnnotatorProps> = ({
  imageUrl,
  onSaveAnnotatedImage,
  onCancel,
  initialMode = 'draw',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [originalImageUrl] = useState<string>(imageUrl);
  const [currentImageSrc, setCurrentImageSrc] = useState<string>(imageUrl);
  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);

  const [tool, setTool] = useState<'arrow' | 'rect' | 'rect_fill' | 'text' | 'badge' | 'crop'>(
    initialMode === 'crop' ? 'crop' : 'arrow'
  );
  const [color, setColor] = useState('#22c55e');
  const [customText, setCustomText] = useState('Entry Zone');
  const [badgeText, setBadgeText] = useState<'ENTRY' | 'SL' | 'TP' | 'BUY' | 'SELL'>('ENTRY');
  
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [cropHistory, setCropHistory] = useState<string[]>([]);
  
  // Real-time Drawing / Dragging tracking in refs & state
  const [isPointerActive, setIsPointerActive] = useState(false);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerCurrentRef = useRef<{ x: number; y: number } | null>(null);

  // Cropping State
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const cropDragModeRef = useRef<'create' | 'move' | 'handle' | null>(null);
  const cropActiveHandleRef = useRef<string | null>(null);
  const cropDragStartRef = useRef<{ x: number; y: number; initialRect: CropRect | null } | null>(null);
  const [cropFeedback, setCropFeedback] = useState<string | null>(null);

  // Load image object whenever currentImageSrc changes
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = currentImageSrc;
    img.onload = () => {
      setImageObj(img);

      // Default crop box: centered 90% of image
      if (tool === 'crop' || !cropRect) {
        const marginX = img.width * 0.05;
        const marginY = img.height * 0.05;
        setCropRect({
          x: Math.round(marginX),
          y: Math.round(marginY),
          width: Math.round(img.width - marginX * 2),
          height: Math.round(img.height - marginY * 2),
        });
      }
    };
  }, [currentImageSrc]);

  // When switching to crop tool, ensure crop box exists
  useEffect(() => {
    if (tool === 'crop' && imageObj && (!cropRect || cropRect.width <= 0)) {
      const marginX = imageObj.width * 0.05;
      const marginY = imageObj.height * 0.05;
      setCropRect({
        x: Math.round(marginX),
        y: Math.round(marginY),
        width: Math.round(imageObj.width - marginX * 2),
        height: Math.round(imageObj.height - marginY * 2),
      });
    }
  }, [tool, imageObj, cropRect]);

  // Master Canvas Drawing Function
  const renderCanvas = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      img: HTMLImageElement,
      list: Annotation[],
      activeCrop: CropRect | null,
      tempItem?: Annotation | null
    ) => {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(img, 0, 0);

      // Calculate dynamic scale factor based on image resolution
      const scale = Math.max(1, img.width / 950);
      const strokeWidth = Math.max(3, Math.round(3.5 * scale));
      const arrowHeadLen = Math.max(16, Math.round(20 * scale));
      const fontSize = Math.max(16, Math.round(22 * scale));
      const badgeFontSize = Math.max(13, Math.round(16 * scale));
      const badgePad = Math.max(6, Math.round(10 * scale));

      const allItems = tempItem ? [...list, tempItem] : list;

      // Draw all annotations
      allItems.forEach((ann) => {
        ctx.strokeStyle = ann.color;
        ctx.fillStyle = ann.color;
        ctx.lineWidth = strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (ann.type === 'arrow') {
          // Draw Main Line
          ctx.beginPath();
          ctx.moveTo(ann.startX, ann.startY);
          ctx.lineTo(ann.endX, ann.endY);
          ctx.stroke();

          // Calculate angle for arrowhead
          const dx = ann.endX - ann.startX;
          const dy = ann.endY - ann.startY;
          const distance = Math.hypot(dx, dy);

          if (distance > 5) {
            const angle = Math.atan2(dy, dx);
            const headlen = Math.min(arrowHeadLen, distance * 0.4);

            ctx.beginPath();
            ctx.moveTo(ann.endX, ann.endY);
            ctx.lineTo(
              ann.endX - headlen * Math.cos(angle - Math.PI / 6),
              ann.endY - headlen * Math.sin(angle - Math.PI / 6)
            );
            ctx.lineTo(
              ann.endX - headlen * Math.cos(angle + Math.PI / 6),
              ann.endY - headlen * Math.sin(angle + Math.PI / 6)
            );
            ctx.closePath();
            ctx.fill();
          }
        } else if (ann.type === 'rect') {
          const rx = Math.min(ann.startX, ann.endX);
          const ry = Math.min(ann.startY, ann.endY);
          const rw = Math.abs(ann.endX - ann.startX);
          const rh = Math.abs(ann.endY - ann.startY);

          if (rw > 0 && rh > 0) {
            ctx.strokeRect(rx, ry, rw, rh);
          }
        } else if (ann.type === 'rect_fill') {
          const rx = Math.min(ann.startX, ann.endX);
          const ry = Math.min(ann.startY, ann.endY);
          const rw = Math.abs(ann.endX - ann.startX);
          const rh = Math.abs(ann.endY - ann.startY);

          if (rw > 0 && rh > 0) {
            // Fill translucent
            ctx.save();
            ctx.globalAlpha = 0.22;
            ctx.fillRect(rx, ry, rw, rh);
            ctx.restore();
            ctx.strokeRect(rx, ry, rw, rh);
          }
        } else if (ann.type === 'text' && ann.text) {
          ctx.font = `bold ${fontSize}px sans-serif`;
          ctx.textBaseline = 'middle';

          // Background chip for maximum legibility
          const textWidth = ctx.measureText(ann.text).width;
          const pad = badgePad;
          const boxHeight = fontSize * 1.5;

          ctx.fillStyle = 'rgba(10, 10, 11, 0.9)';
          ctx.strokeStyle = ann.color;
          ctx.lineWidth = Math.max(1.5, Math.round(2 * scale));

          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(ann.startX - pad, ann.startY - boxHeight / 2, textWidth + pad * 2, boxHeight, 6 * scale);
          } else {
            ctx.rect(ann.startX - pad, ann.startY - boxHeight / 2, textWidth + pad * 2, boxHeight);
          }
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.fillText(ann.text, ann.startX, ann.startY);
        } else if (ann.type === 'badge' && ann.text) {
          ctx.font = `900 ${badgeFontSize}px monospace`;
          ctx.textBaseline = 'middle';

          const textWidth = ctx.measureText(ann.text).width;
          const pad = badgePad;
          const boxHeight = badgeFontSize * 1.6;

          ctx.fillStyle = ann.color;
          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(ann.startX - pad, ann.startY - boxHeight / 2, textWidth + pad * 2, boxHeight, 6 * scale);
          } else {
            ctx.rect(ann.startX - pad, ann.startY - boxHeight / 2, textWidth + pad * 2, boxHeight);
          }
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.fillText(ann.text, ann.startX, ann.startY);
        }
      });

      // Render Crop Mask Overlay (Only when Crop tool is active)
      if (tool === 'crop' && activeCrop && activeCrop.width > 5 && activeCrop.height > 5) {
        const { x, y, width: w, height: h } = activeCrop;

        // Dark dim backdrop outside the crop window
        ctx.fillStyle = 'rgba(10, 10, 11, 0.75)';
        // Top
        ctx.fillRect(0, 0, img.width, y);
        // Bottom
        ctx.fillRect(0, y + h, img.width, img.height - (y + h));
        // Left
        ctx.fillRect(0, y, x, h);
        // Right
        ctx.fillRect(x + w, y, img.width - (x + w), h);

        // Crop bounding box
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, Math.round(2 * scale));
        ctx.strokeRect(x, y, w, h);

        // Rule of thirds grid lines inside crop box
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = Math.max(1, Math.round(1 * scale));
        ctx.setLineDash([6 * scale, 6 * scale]);

        ctx.beginPath();
        // Verticals
        ctx.moveTo(x + w / 3, y);
        ctx.lineTo(x + w / 3, y + h);
        ctx.moveTo(x + (2 * w) / 3, y);
        ctx.lineTo(x + (2 * w) / 3, y + h);
        // Horizontals
        ctx.moveTo(x, y + h / 3);
        ctx.lineTo(x + w, y + h / 3);
        ctx.moveTo(x, y + (2 * h) / 3);
        ctx.lineTo(x + w, y + (2 * h) / 3);
        ctx.stroke();
        ctx.setLineDash([]); // Reset line dash

        // Draw 4 Corner Handles
        const cornerLen = Math.max(20, Math.round(26 * scale));
        const cornerThick = Math.max(3.5, Math.round(4.5 * scale));
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = cornerThick;

        // Top Left
        ctx.beginPath();
        ctx.moveTo(x, y + cornerLen);
        ctx.lineTo(x, y);
        ctx.lineTo(x + cornerLen, y);
        ctx.stroke();

        // Top Right
        ctx.beginPath();
        ctx.moveTo(x + w - cornerLen, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + cornerLen);
        ctx.stroke();

        // Bottom Left
        ctx.beginPath();
        ctx.moveTo(x, y + h - cornerLen);
        ctx.lineTo(x, y + h);
        ctx.lineTo(x + cornerLen, y + h);
        ctx.stroke();

        // Bottom Right
        ctx.beginPath();
        ctx.moveTo(x + w - cornerLen, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x + w, y + h - cornerLen);
        ctx.stroke();

        // Pixel Dimension Tag
        const sizeText = `${Math.round(w)} × ${Math.round(h)} px`;
        ctx.font = `bold ${Math.max(12, Math.round(14 * scale))}px monospace`;
        ctx.textBaseline = 'top';
        const tagW = ctx.measureText(sizeText).width + 16 * scale;
        const tagH = Math.max(22, Math.round(24 * scale));

        ctx.fillStyle = 'rgba(10, 10, 11, 0.9)';
        ctx.fillRect(x + 8 * scale, y + 8 * scale, tagW, tagH);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(sizeText, x + 16 * scale, y + 12 * scale);
      }
    },
    [tool]
  );

  // Redraw canvas whenever state changes
  useEffect(() => {
    if (!canvasRef.current || !imageObj) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (canvas.width !== imageObj.width || canvas.height !== imageObj.height) {
      canvas.width = imageObj.width;
      canvas.height = imageObj.height;
    }

    renderCanvas(ctx, imageObj, annotations, cropRect);
  }, [imageObj, annotations, cropRect, tool, renderCanvas]);

  // Convert PointerEvent to Canvas Coordinates
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    const rawX = (e.clientX - rect.left) * scaleX;
    const rawY = (e.clientY - rect.top) * scaleY;
    return {
      x: Math.max(0, Math.min(canvasRef.current.width, Math.round(rawX))),
      y: Math.max(0, Math.min(canvasRef.current.height, Math.round(rawY))),
    };
  };

  // Check if click hits a corner/edge handle or the center of cropRect
  const getCropHitTest = (x: number, y: number, rect: CropRect) => {
    const scale = imageObj ? Math.max(1, imageObj.width / 950) : 1;
    const handleSize = Math.max(35, Math.round(40 * scale));

    // 4 Corners
    if (Math.abs(x - rect.x) < handleSize && Math.abs(y - rect.y) < handleSize) return 'tl';
    if (Math.abs(x - (rect.x + rect.width)) < handleSize && Math.abs(y - rect.y) < handleSize) return 'tr';
    if (Math.abs(x - rect.x) < handleSize && Math.abs(y - (rect.y + rect.height)) < handleSize) return 'bl';
    if (Math.abs(x - (rect.x + rect.width)) < handleSize && Math.abs(y - (rect.y + rect.height)) < handleSize) return 'br';

    // Edges
    if (Math.abs(y - rect.y) < handleSize && x >= rect.x && x <= rect.x + rect.width) return 't';
    if (Math.abs(y - (rect.y + rect.height)) < handleSize && x >= rect.x && x <= rect.x + rect.width) return 'b';
    if (Math.abs(x - rect.x) < handleSize && y >= rect.y && y <= rect.y + rect.height) return 'l';
    if (Math.abs(x - (rect.x + rect.width)) < handleSize && y >= rect.y && y <= rect.y + rect.height) return 'r';

    // Inside box -> move
    if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
      return 'move';
    }

    return null;
  };

  // Pointer Down Handler
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getCanvasCoords(e);

    if (tool === 'crop') {
      if (cropRect) {
        const hit = getCropHitTest(x, y, cropRect);
        if (hit) {
          setIsPointerActive(true);
          cropDragModeRef.current = hit === 'move' ? 'move' : 'handle';
          cropActiveHandleRef.current = hit;
          cropDragStartRef.current = { x, y, initialRect: { ...cropRect } };
          return;
        }
      }

      // Start new crop box creation
      setIsPointerActive(true);
      cropDragModeRef.current = 'create';
      cropDragStartRef.current = { x, y, initialRect: null };
      setCropRect({ x, y, width: 0, height: 0 });
      return;
    }

    if (tool === 'text') {
      // Immediate text placement at clicked point
      const newAnn: Annotation = {
        id: `ann_${Date.now()}`,
        type: 'text',
        startX: x,
        startY: y,
        endX: x,
        endY: y,
        color,
        text: customText || 'Note',
      };
      setAnnotations((prev) => [...prev, newAnn]);
      return;
    }

    if (tool === 'badge') {
      const badgeColors: Record<string, string> = {
        ENTRY: '#3b82f6',
        SL: '#ef4444',
        TP: '#22c55e',
        BUY: '#22c55e',
        SELL: '#ef4444',
      };
      const newAnn: Annotation = {
        id: `ann_${Date.now()}`,
        type: 'badge',
        startX: x,
        startY: y,
        endX: x,
        endY: y,
        color: badgeColors[badgeText] || color,
        text: badgeText,
      };
      setAnnotations((prev) => [...prev, newAnn]);
      return;
    }

    // Arrow, Rect, or Rect Fill
    setIsPointerActive(true);
    pointerStartRef.current = { x, y };
    pointerCurrentRef.current = { x, y };
  };

  // Pointer Move Handler
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPointerActive || !imageObj || !canvasRef.current) return;
    const { x, y } = getCanvasCoords(e);
    pointerCurrentRef.current = { x, y };

    if (tool === 'crop') {
      const dragStart = cropDragStartRef.current;
      if (!dragStart) return;

      const dx = x - dragStart.x;
      const dy = y - dragStart.y;
      const mode = cropDragModeRef.current;

      if (mode === 'create') {
        let width = Math.abs(x - dragStart.x);
        let height = Math.abs(y - dragStart.y);
        let startX = Math.min(x, dragStart.x);
        let startY = Math.min(y, dragStart.y);

        startX = Math.max(0, Math.min(startX, imageObj.width - width));
        startY = Math.max(0, Math.min(startY, imageObj.height - height));
        width = Math.min(width, imageObj.width - startX);
        height = Math.min(height, imageObj.height - startY);

        setCropRect({
          x: Math.round(startX),
          y: Math.round(startY),
          width: Math.round(width),
          height: Math.round(height),
        });
      } else if (mode === 'move' && dragStart.initialRect) {
        const init = dragStart.initialRect;
        let newX = init.x + dx;
        let newY = init.y + dy;

        newX = Math.max(0, Math.min(newX, imageObj.width - init.width));
        newY = Math.max(0, Math.min(newY, imageObj.height - init.height));

        setCropRect({
          x: Math.round(newX),
          y: Math.round(newY),
          width: init.width,
          height: init.height,
        });
      } else if (mode === 'handle' && dragStart.initialRect) {
        const init = dragStart.initialRect;
        const handle = cropActiveHandleRef.current;
        let newX = init.x;
        let newY = init.y;
        let newW = init.width;
        let newH = init.height;

        if (handle === 'br') {
          newW = Math.max(30, init.width + dx);
          newH = Math.max(30, init.height + dy);
        } else if (handle === 'bl') {
          newW = Math.max(30, init.width - dx);
          newX = init.x + (init.width - newW);
          newH = Math.max(30, init.height + dy);
        } else if (handle === 'tr') {
          newW = Math.max(30, init.width + dx);
          newH = Math.max(30, init.height - dy);
          newY = init.y + (init.height - newH);
        } else if (handle === 'tl') {
          newW = Math.max(30, init.width - dx);
          newH = Math.max(30, init.height - dy);
          newX = init.x + (init.width - newW);
          newY = init.y + (init.height - newH);
        } else if (handle === 'r') {
          newW = Math.max(30, init.width + dx);
        } else if (handle === 'l') {
          newW = Math.max(30, init.width - dx);
          newX = init.x + (init.width - newW);
        } else if (handle === 'b') {
          newH = Math.max(30, init.height + dy);
        } else if (handle === 't') {
          newH = Math.max(30, init.height - dy);
          newY = init.y + (init.height - newH);
        }

        newX = Math.max(0, Math.min(newX, imageObj.width - newW));
        newY = Math.max(0, Math.min(newY, imageObj.height - newH));

        setCropRect({
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH),
        });
      }
      return;
    }

    // Real-time Annotation Drawing Preview
    const start = pointerStartRef.current;
    if (!start) return;

    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const tempAnn: Annotation = {
      id: 'temp_preview',
      type: tool as any,
      startX: start.x,
      startY: start.y,
      endX: x,
      endY: y,
      color,
    };

    renderCanvas(ctx, imageObj, annotations, null, tempAnn);
  };

  // Pointer Up Handler
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (tool === 'crop') {
      setIsPointerActive(false);
      cropDragModeRef.current = null;
      cropActiveHandleRef.current = null;
      cropDragStartRef.current = null;
      return;
    }

    if (!isPointerActive || !pointerStartRef.current) return;
    const { x, y } = getCanvasCoords(e);
    const start = pointerStartRef.current;

    // Minimum distance check to avoid accidental dots
    const dist = Math.hypot(x - start.x, y - start.y);
    if (dist > 3) {
      setAnnotations((prev) => [
        ...prev,
        {
          id: `ann_${Date.now()}`,
          type: tool as any,
          startX: start.x,
          startY: start.y,
          endX: x,
          endY: y,
          color,
        },
      ]);
    }

    setIsPointerActive(false);
    pointerStartRef.current = null;
    pointerCurrentRef.current = null;
  };

  // Apply Crop Action
  const handleApplyCrop = () => {
    if (!cropRect || !imageObj || cropRect.width <= 10 || cropRect.height <= 10) return;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = cropRect.width;
    offCanvas.height = cropRect.height;
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;

    offCtx.drawImage(
      imageObj,
      cropRect.x,
      cropRect.y,
      cropRect.width,
      cropRect.height,
      0,
      0,
      cropRect.width,
      cropRect.height
    );

    const croppedBase64 = offCanvas.toDataURL('image/png');

    // Save to history for undo
    setCropHistory((prev) => [...prev, currentImageSrc]);

    // Shift any annotations inside the crop box
    const shifted = annotations
      .map((ann) => ({
        ...ann,
        startX: ann.startX - cropRect.x,
        startY: ann.startY - cropRect.y,
        endX: ann.endX - cropRect.x,
        endY: ann.endY - cropRect.y,
      }))
      .filter(
        (ann) =>
          ann.startX >= 0 &&
          ann.startX <= cropRect.width &&
          ann.startY >= 0 &&
          ann.startY <= cropRect.height
      );

    setAnnotations(shifted);
    setCurrentImageSrc(croppedBase64);
    setCropRect(null);
    setTool('arrow'); // Switch back to arrow tool after cropping

    setCropFeedback('Screenshot cropped successfully!');
    setTimeout(() => setCropFeedback(null), 2400);
  };

  // Undo Last Crop
  const handleUndoCrop = () => {
    if (cropHistory.length === 0) return;
    const prevImage = cropHistory[cropHistory.length - 1];
    setCropHistory((prev) => prev.slice(0, -1));
    setCurrentImageSrc(prevImage);
    setCropRect(null);
  };

  // Reset to original image
  const handleResetToOriginal = () => {
    setCropHistory([]);
    setCurrentImageSrc(originalImageUrl);
    setAnnotations([]);
    setCropRect(null);
    setCropFeedback('Reset to original screenshot.');
    setTimeout(() => setCropFeedback(null), 2400);
  };

  // Export Final Result (Clean image + annotations without UI overlay)
  const handleSave = () => {
    if (!imageObj) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = imageObj.width;
    exportCanvas.height = imageObj.height;
    const expCtx = exportCanvas.getContext('2d');
    if (!expCtx) return;

    renderCanvas(expCtx, imageObj, annotations, null);
    const base64 = exportCanvas.toDataURL('image/png');
    onSaveAnnotatedImage(base64);
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex flex-col items-center justify-between p-2 sm:p-4 font-sans text-white select-none">
      {/* Top Primary Toolbar */}
      <div className="w-full max-w-5xl bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xl">
        {/* Tool Selection Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Crop Tool Button */}
          <button
            onClick={() => setTool('crop')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
              tool === 'crop'
                ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.15)] shadow-sm'
                : 'bg-[#131315] hover:bg-[#1f1f23] text-[#9ca3af]'
            }`}
          >
            <Crop className="w-4 h-4 text-white" />
            <span>Crop Tool</span>
          </button>

          <div className="h-5 w-[1px] bg-[rgba(255,255,255,0.08)] mx-1" />

          {/* Arrow Tool */}
          <button
            onClick={() => setTool('arrow')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 font-semibold transition-all cursor-pointer ${
              tool === 'arrow'
                ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.15)] shadow-sm'
                : 'bg-[#131315] hover:bg-[#1f1f23] text-[#9ca3af]'
            }`}
          >
            <ArrowUpRight className="w-4 h-4 text-[#22c55e]" />
            <span>Arrow</span>
          </button>

          {/* Rectangle Outlined */}
          <button
            onClick={() => setTool('rect')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 font-semibold transition-all cursor-pointer ${
              tool === 'rect'
                ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.15)] shadow-sm'
                : 'bg-[#131315] hover:bg-[#1f1f23] text-[#9ca3af]'
            }`}
          >
            <Square className="w-4 h-4 text-[#3b82f6]" />
            <span>Rectangle</span>
          </button>

          {/* Rectangle Highlight (Translucent Fill) */}
          <button
            onClick={() => setTool('rect_fill')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 font-semibold transition-all cursor-pointer ${
              tool === 'rect_fill'
                ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.15)] shadow-sm'
                : 'bg-[#131315] hover:bg-[#1f1f23] text-[#9ca3af]'
            }`}
            title="Highlighted Zone"
          >
            <Highlighter className="w-4 h-4 text-[#f59e0b]" />
            <span>Zone Fill</span>
          </button>

          {/* Text Tool */}
          <button
            onClick={() => setTool('text')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 font-semibold transition-all cursor-pointer ${
              tool === 'text'
                ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.15)] shadow-sm'
                : 'bg-[#131315] hover:bg-[#1f1f23] text-[#9ca3af]'
            }`}
          >
            <Type className="w-4 h-4 text-white" />
            <span>Text Note</span>
          </button>

          {/* Badge Stamp */}
          <button
            onClick={() => setTool('badge')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 font-semibold transition-all cursor-pointer ${
              tool === 'badge'
                ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.15)] shadow-sm'
                : 'bg-[#131315] hover:bg-[#1f1f23] text-[#9ca3af]'
            }`}
          >
            <Tag className="w-4 h-4 text-[#a855f7]" />
            <span>Badge ({badgeText})</span>
          </button>
        </div>

        {/* Color Palette (When in Drawing Mode) */}
        {tool !== 'crop' && (
          <div className="flex items-center gap-2">
            <span className="text-[#9ca3af] text-[11px] font-semibold">Color:</span>
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                  color === c ? 'scale-125 border-white shadow-lg' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        )}

        {/* Undo & Reset Actions */}
        <div className="flex items-center gap-2">
          {cropHistory.length > 0 && (
            <button
              onClick={handleUndoCrop}
              title="Undo Last Crop"
              className="px-2.5 py-1.5 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] text-[#f5f5f5] flex items-center gap-1 text-[11px] font-semibold cursor-pointer border border-[rgba(255,255,255,0.08)]"
            >
              <Undo2 className="w-3.5 h-3.5" /> Undo Crop
            </button>
          )}

          <button
            onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
            disabled={annotations.length === 0}
            className="p-2 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] disabled:opacity-30 text-[#f5f5f5] flex items-center gap-1 transition-colors cursor-pointer border border-[rgba(255,255,255,0.08)]"
            title="Undo Annotation"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleResetToOriginal}
            title="Reset All Crops & Annotations"
            className="p-2 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] text-[#f5f5f5] flex items-center gap-1 transition-colors cursor-pointer border border-[rgba(255,255,255,0.08)]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setAnnotations([])}
            disabled={annotations.length === 0}
            className="p-2 rounded-lg bg-[#1f1f23] hover:bg-[#ef4444]/20 disabled:opacity-30 text-[#ef4444] flex items-center gap-1 transition-colors cursor-pointer border border-[rgba(255,255,255,0.08)]"
            title="Clear Annotations"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-Toolbar 1: Crop Sub-Toolbar */}
      {tool === 'crop' && (
        <div className="w-full max-w-2xl bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 mt-2 flex flex-wrap items-center justify-between gap-3 text-xs backdrop-blur-md shadow-xl">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-white font-semibold text-[11px] flex items-center gap-1.5">
              <Crop className="w-3.5 h-3.5" /> Freeform Crop
            </span>
            <span className="text-[#9ca3af] text-[11px] hidden sm:inline">
              Drag corners or edges to frame any section
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (imageObj) {
                  setCropRect({ x: 0, y: 0, width: imageObj.width, height: imageObj.height });
                }
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] text-[#f5f5f5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer border border-[rgba(255,255,255,0.08)]"
            >
              <Maximize className="w-3.5 h-3.5" /> Full Image
            </button>

            <button
              onClick={handleApplyCrop}
              disabled={!cropRect || cropRect.width <= 10}
              className="px-4 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Apply Crop
            </button>
          </div>
        </div>
      )}

      {/* Sub-Toolbar 2: Text Sub-Toolbar */}
      {tool === 'text' && (
        <div className="w-full max-w-3xl bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 mt-2 flex flex-wrap items-center justify-between gap-3 text-xs backdrop-blur-md shadow-xl">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <span className="text-[#9ca3af] font-semibold text-[11px]">Note Text:</span>
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Type note (then click chart to place)..."
              className="flex-1 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-1.5 text-xs text-white placeholder-[#9ca3af] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {QUICK_TEXT_PRESETS.slice(0, 4).map((p) => (
              <button
                key={p}
                onClick={() => setCustomText(p)}
                className={`px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  customText === p
                    ? 'bg-[#e5e5e5] text-[#0a0a0b]'
                    : 'bg-[#1f1f23] hover:bg-[#26262b] text-[#9ca3af]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Toolbar 3: Badge Sub-Toolbar */}
      {tool === 'badge' && (
        <div className="w-full max-w-xl bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 mt-2 flex items-center justify-between gap-3 text-xs backdrop-blur-md shadow-xl">
          <span className="text-[#9ca3af] font-semibold text-[11px]">Select Badge to Stamp:</span>
          <div className="flex items-center gap-1.5">
            {(['ENTRY', 'SL', 'TP', 'BUY', 'SELL'] as const).map((b) => (
              <button
                key={b}
                onClick={() => setBadgeText(b)}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                  badgeText === b
                    ? b === 'SL' || b === 'SELL'
                      ? 'bg-[#ef4444] text-white shadow-sm'
                      : b === 'TP' || b === 'BUY'
                      ? 'bg-[#22c55e] text-white shadow-sm'
                      : 'bg-[#3b82f6] text-white shadow-sm'
                    : 'bg-[#1f1f23] hover:bg-[#26262b] text-[#9ca3af]'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Floating feedback toast */}
      {cropFeedback && (
        <div className="fixed top-20 bg-[#22c55e] text-white text-xs font-bold px-4 py-2 rounded-full shadow-2xl flex items-center gap-2 animate-bounce z-50">
          <Sparkles className="w-4 h-4" />
          <span>{cropFeedback}</span>
        </div>
      )}

      {/* Main Interactive Canvas Workspace */}
      <div
        ref={containerRef}
        className="flex-1 w-full flex items-center justify-center overflow-auto my-3 p-2 relative"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`max-w-full max-h-[72vh] border border-[rgba(255,255,255,0.08)] rounded-xl shadow-2xl object-contain bg-[#0a0a0b] touch-none ${
            tool === 'crop' ? 'cursor-move' : tool === 'text' || tool === 'badge' ? 'cursor-pointer' : 'cursor-crosshair'
          }`}
        />
      </div>

      {/* Bottom Save & Cancel Bar */}
      <div className="w-full max-w-4xl flex items-center justify-between bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl px-5 py-3 shadow-2xl">
        <div className="text-xs text-[#9ca3af]">
          {tool === 'crop' ? (
            <span className="flex items-center gap-1.5 text-white font-medium">
              <Move className="w-3.5 h-3.5 text-[#9ca3af]" /> Drag crop box or corners. Click &ldquo;Apply Crop&rdquo; to crop image.
            </span>
          ) : tool === 'text' ? (
            <span className="text-white font-medium">
              Click anywhere on the screenshot to place &ldquo;{customText || 'Note'}&rdquo;.
            </span>
          ) : tool === 'badge' ? (
            <span className="text-white font-medium">
              Click anywhere on the screenshot to stamp the &ldquo;{badgeText}&rdquo; tag.
            </span>
          ) : (
            <span>Drag on the chart to draw {tool === 'arrow' ? 'an arrow' : 'a rectangle'}.</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] text-[#9ca3af] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-[rgba(255,255,255,0.08)]"
          >
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-6 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Check className="w-4 h-4 text-[#0a0a0b]" /> Save Screenshot
          </button>
        </div>
      </div>
    </div>
  );
};
