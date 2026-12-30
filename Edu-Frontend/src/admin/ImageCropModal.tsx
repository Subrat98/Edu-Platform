import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './image-crop.css';

export type AspectPreset = 'slot' | 'banner' | 'landscape' | 'card' | 'square' | 'wide21' | 'custom' | 'original';

export interface ImageCropModalProps {
  file: File;
  defaultAspect?: AspectPreset;
  targetWidth?: number;
  targetHeight?: number;
  slotLabel?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

export default function ImageCropModal({
  file,
  defaultAspect,
  targetWidth,
  targetHeight,
  slotLabel,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const hasSlot = Boolean(targetWidth && targetHeight);
  const initialAspect: AspectPreset = defaultAspect || (hasSlot ? 'slot' : 'landscape');

  const [srcUrl, setSrcUrl] = useState('');
  const [natural, setNatural] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [aspect, setAspect] = useState<AspectPreset>(initialAspect);
  const [customW, setCustomW] = useState<number>(targetWidth || 1600);
  const [customH, setCustomH] = useState<number>(targetHeight || 600);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrcUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const presets: { id: AspectPreset; label: string; ratio: number | null }[] = [
    ...(hasSlot ? [{ id: 'slot' as AspectPreset, label: `${slotLabel || 'Recommended'} (${targetWidth}×${targetHeight})`, ratio: targetWidth! / targetHeight! }] : []),
    { id: 'banner', label: 'Banner (16:6)', ratio: 16 / 6 },
    { id: 'landscape', label: 'Landscape (16:9)', ratio: 16 / 9 },
    { id: 'wide21', label: 'Wide (2:1)', ratio: 2 / 1 },
    { id: 'card', label: 'Card (4:3)', ratio: 4 / 3 },
    { id: 'square', label: 'Square (1:1)', ratio: 1 },
    { id: 'custom', label: 'Custom W×H', ratio: Math.max(100, customW) / Math.max(50, customH) },
    { id: 'original', label: 'Original', ratio: null },
  ];

  const activePreset = presets.find((p) => p.id === aspect) || presets[0];
  const targetRatio = activePreset.ratio ?? natural.w / Math.max(1, natural.h);

  const stageW = 640;
  const stageH = 320;
  let frameW = stageW;
  let frameH = stageW / targetRatio;
  if (frameH > stageH) {
    frameH = stageH;
    frameW = frameH * targetRatio;
  }

  const imgRatio = natural.w / Math.max(1, natural.h);
  const coverScale = imgRatio > targetRatio ? frameH / natural.h : frameW / natural.w;
  const dispW = natural.w * coverScale * zoom;
  const dispH = natural.h * coverScale * zoom;
  const clampOffset = (nx: number, ny: number, z = zoom) => {
    const dw = natural.w * coverScale * z;
    const dh = natural.h * coverScale * z;
    const keepVisible = 40;
    const mx = Math.max(0, (frameW + dw) / 2 - keepVisible);
    const my = Math.max(0, (frameH + dh) / 2 - keepVisible);
    return {
      x: Math.max(-mx, Math.min(mx, nx)),
      y: Math.max(-my, Math.min(my, ny)),
    };
  };

  function alignHorizontal(mode: 'left' | 'center' | 'right') {
    if (mode === 'center') {
      setOffset((o) => ({ ...o, x: 0 }));
      return;
    }
    const edge = (dispW - frameW) / 2;
    setOffset((o) => clampOffset(mode === 'left' ? edge : -edge, o.y));
  }

  function handlePointerDown(e: React.PointerEvent) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setOffset(clampOffset(dragRef.current.ox + dx, dragRef.current.oy + dy));
  }

  function handlePointerUp() {
    dragRef.current = null;
  }

  async function applyCrop() {
    if (!srcUrl) return;
    setBusy(true);
    try {
      const img = new Image();
      img.src = srcUrl;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Failed to load image'));
      });

      const scaleFactor = coverScale * zoom;
      const sx = Math.max(0, (dispW / 2 - frameW / 2 - offset.x) / scaleFactor);
      const sy = Math.max(0, (dispH / 2 - frameH / 2 - offset.y) / scaleFactor);
      const sw = Math.min(natural.w - sx, frameW / scaleFactor);
      const sh = Math.min(natural.h - sy, frameH / scaleFactor);

      let outW: number;
      let outH: number;
      if (aspect === 'slot' && targetWidth && targetHeight) {
        outW = targetWidth;
        outH = targetHeight;
      } else if (aspect === 'custom') {
        outW = Math.max(50, Math.min(2400, customW));
        outH = Math.max(50, Math.min(2400, customH));
      } else {
        outW = Math.min(1600, Math.round(sw));
        outH = Math.max(1, Math.round(outW / targetRatio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.fillStyle = '#6F0D11';
      ctx.fillRect(0, 0, outW, outH);
      const drawScale = outW / frameW;
      const dx = (frameW / 2 - dispW / 2 + offset.x) * drawScale;
      const dy = (frameH / 2 - dispH / 2 + offset.y) * drawScale;
      ctx.drawImage(img, 0, 0, natural.w, natural.h, dx, dy, dispW * drawScale, dispH * drawScale);

      const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
      const mime = isPng ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92));
      if (!blob) throw new Error('Could not process image');
      const outFile = new File([blob], file.name, { type: mime });
      onConfirm(outFile);
    } catch {
      onConfirm(file);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ic-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="ic-modal">
        <div className="ic-head">
          <div>
            <h3>Adjust &amp; Crop Image</h3>
            <small>
              {hasSlot ? `Exact size for ${slotLabel || 'this banner'}: ${targetWidth} × ${targetHeight} px. ` : ''}
              Drag the image freely in any direction to position the part you want inside the safe area, or zoom to resize.
            </small>
          </div>
          <button type="button" className="ic-close" onClick={onCancel} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="ic-body">
          <div className="ic-ratios">
            {presets.map((p) => (
              <button
                type="button"
                key={p.id}
                className={`ic-rbtn ${aspect === p.id ? 'on' : ''}`}
                onClick={() => {
                  setAspect(p.id);
                  setOffset({ x: 0, y: 0 });
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {aspect === 'custom' && (
            <div className="ic-custom-dims">
              <span>Width (px):</span>
              <input type="number" min={50} max={2400} value={customW} onChange={(e) => { setCustomW(Number(e.target.value) || 100); setOffset({ x: 0, y: 0 }); }} />
              <span>Height (px):</span>
              <input type="number" min={50} max={2400} value={customH} onChange={(e) => { setCustomH(Number(e.target.value) || 100); setOffset({ x: 0, y: 0 }); }} />
            </div>
          )}

          <div className="ic-stage" ref={stageRef}>
            <div
              ref={frameRef}
              className="ic-frame"
              style={{ width: frameW, height: frameH, background: '#6F0D11' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onLostPointerCapture={handlePointerUp}
            >
              {srcUrl && (
                <img
                  src={srcUrl}
                  alt="Crop preview"
                  draggable={false}
                  onLoad={(e) => {
                    const im = e.currentTarget;
                    setNatural({ w: im.naturalWidth || 1, h: im.naturalHeight || 1 });
                    setOffset({ x: 0, y: 0 });
                  }}
                  style={{
                    width: dispW,
                    height: dispH,
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  }}
                />
              )}
              <div className="ic-safe-guide"><span>Safe area</span></div>
            </div>
          </div>

          <div className="ic-controls">
            <label className="ic-zoom">
              <span>Zoom</span>
              <input
                type="range"
                min={0.85}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  const nextZ = Number(e.target.value);
                  setZoom(nextZ);
                  setOffset((o) => clampOffset(o.x, o.y, nextZ));
                }}
              />
              <span>{zoom.toFixed(1)}×</span>
            </label>
            <div className="ic-align-group">
              <button
                type="button"
                className="ic-btn ic-btn-sm"
                onClick={() => alignHorizontal('left')}
                title="Align left edge of the image"
              >
                Left
              </button>
              <button
                type="button"
                className="ic-btn ic-btn-sm"
                onClick={() => alignHorizontal('center')}
                title="Center horizontally"
              >
                Center
              </button>
              <button
                type="button"
                className="ic-btn ic-btn-sm"
                onClick={() => alignHorizontal('right')}
                title="Align right edge of the image"
              >
                Right
              </button>
              <button
                type="button"
                className="ic-btn ic-btn-sm"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        <div className="ic-foot">
          <button type="button" className="ic-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="ic-btn" disabled={busy} onClick={() => onConfirm(file)}>Upload Original</button>
          <button type="button" className="ic-btn solid" disabled={busy} onClick={applyCrop}>
            {busy ? 'Uploading…' : 'Crop & Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}
