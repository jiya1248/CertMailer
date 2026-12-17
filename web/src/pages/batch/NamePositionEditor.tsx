import React, { useState, useRef, useEffect, useCallback } from 'react';
import { NameBoxConfig } from '../../../../server/services/certificate.service';
import { templateApi } from '../../api';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Eye,
  Trash2,
  ArrowRight,
  Maximize2,
  Check,
  Type,
  Palette,
  Sliders,
  X,
  RefreshCw,
} from 'lucide-react';

interface NamePositionEditorProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const defaultBox: NameBoxConfig = {
  x: 0.2,
  y: 0.45,
  w: 0.6,
  h: 0.12,
  fontId: 'great-vibes',
  bold: false,
  italic: false,
  fontSizeRel: 0.06,
  color: '#1e293b',
  align: 'center',
  valign: 'middle',
  letterSpacing: 0,
  lineHeight: 1,
  autoShrink: true,
  minFontSizeRel: 0.02,
  uppercase: false,
  maxLines: 1,
  pageIndex: 0,
};

export const NamePositionEditor: React.FC<NamePositionEditorProps> = ({
  batch,
  onUpdate,
  onNext,
  showToast,
}) => {
  const existingBox: NameBoxConfig | null = batch.name_box ? JSON.parse(batch.name_box) : null;
  const [box, setBox] = useState<NameBoxConfig | null>(existingBox);
  const [serverPreviewUrl, setServerPreviewUrl] = useState<string | null>(null);
  const [loadingServerPreview, setLoadingServerPreview] = useState(false);
  const [sampleName, setSampleName] = useState('Alexander Sterling');
  const [isSaving, setIsSaving] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const dragModeRef = useRef<'create' | 'move' | 'resize' | null>(null);
  const activeHandleRef = useRef<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; box: NameBoxConfig | null }>({ x: 0, y: 0, box: null });

  // Debounced auto-save box config to server
  const saveBoxToServer = useCallback(
    async (config: NameBoxConfig) => {
      setIsSaving(true);
      try {
        await templateApi.saveNameBox(batch.id, config);
        onUpdate();
      } catch (err: any) {
        console.error('Failed to save name box:', err);
      } finally {
        setIsSaving(false);
      }
    },
    [batch.id, onUpdate]
  );

  const updateBox = useCallback(
    (updater: (prev: NameBoxConfig) => NameBoxConfig) => {
      setBox((prev) => {
        const current = prev || defaultBox;
        const next = updater(current);
        saveBoxToServer(next);
        return next;
      });
    },
    [saveBoxToServer]
  );

  // Unified mouse + touch pointer drag create / move / resize logic
  const getCanvasCoords = (e: React.PointerEvent | PointerEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDownCanvas = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).dataset.handle) {
      isDraggingRef.current = true;
      dragModeRef.current = 'resize';
      activeHandleRef.current = (e.target as HTMLElement).dataset.handle || null;
      dragStartRef.current = { ...getCanvasCoords(e), box };
      return;
    }

    if ((e.target as HTMLElement).closest('.name-box-element')) {
      isDraggingRef.current = true;
      dragModeRef.current = 'move';
      dragStartRef.current = { ...getCanvasCoords(e), box };
      return;
    }

    const coords = getCanvasCoords(e);
    isDraggingRef.current = true;
    dragModeRef.current = 'create';
    const newB: NameBoxConfig = {
      ...defaultBox,
      x: coords.x,
      y: coords.y,
      w: 0.05,
      h: 0.05,
    };
    setBox(newB);
    dragStartRef.current = { x: coords.x, y: coords.y, box: newB };
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current || !canvasRef.current) return;
      const coords = getCanvasCoords(e);
      const start = dragStartRef.current;

      if (dragModeRef.current === 'create' && start.box) {
        const x = Math.min(start.x, coords.x);
        const y = Math.min(start.y, coords.y);
        const w = Math.max(0.04, Math.abs(coords.x - start.x));
        const h = Math.max(0.03, Math.abs(coords.y - start.y));
        setBox({ ...start.box, x, y, w, h });
      } else if (dragModeRef.current === 'move' && start.box) {
        const dx = coords.x - start.x;
        const dy = coords.y - start.y;
        let nx = Math.max(0, Math.min(1 - start.box.w, start.box.x + dx));
        let ny = Math.max(0, Math.min(1 - start.box.h, start.box.y + dy));

        // Snap guides near horizontal/vertical center (0.5)
        const boxCenterX = nx + start.box.w / 2;
        if (Math.abs(boxCenterX - 0.5) < 0.02) nx = 0.5 - start.box.w / 2;
        const boxCenterY = ny + start.box.h / 2;
        if (Math.abs(boxCenterY - 0.5) < 0.02) ny = 0.5 - start.box.h / 2;

        setBox({ ...start.box, x: nx, y: ny });
      } else if (dragModeRef.current === 'resize' && start.box && activeHandleRef.current) {
        const handle = activeHandleRef.current;
        let { x, y, w, h } = start.box;
        const dx = coords.x - start.x;
        const dy = coords.y - start.y;

        if (handle.includes('e')) w = Math.max(0.04, start.box.w + dx);
        if (handle.includes('s')) h = Math.max(0.03, start.box.h + dy);
        if (handle.includes('w')) {
          const nw = Math.max(0.04, start.box.w - dx);
          x = start.box.x + (start.box.w - nw);
          w = nw;
        }
        if (handle.includes('n')) {
          const nh = Math.max(0.03, start.box.h - dy);
          y = start.box.y + (start.box.h - nh);
          h = nh;
        }

        setBox({ ...start.box, x, y, w, h });
      }
    };

    const handlePointerUp = () => {
      if (isDraggingRef.current && box) {
        saveBoxToServer(box);
      }
      isDraggingRef.current = false;
      dragModeRef.current = null;
      activeHandleRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [box, saveBoxToServer]);

  // Keyboard nudging
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!box || (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'SELECT')) {
        return;
      }

      const step = e.shiftKey ? 0.01 : 0.001; // 1px / 10px equivalent

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateBox((b) => ({ ...b, x: Math.max(0, b.x - step) }));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateBox((b) => ({ ...b, x: Math.min(1 - b.w, b.x + step) }));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateBox((b) => ({ ...b, y: Math.max(0, b.y - step) }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateBox((b) => ({ ...b, y: Math.min(1 - b.h, b.y + step) }));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        setBox(null);
        templateApi.saveNameBox(batch.id, null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [box, updateBox, batch.id]);

  const handleServerPreview = async () => {
    if (!box) return;
    setLoadingServerPreview(true);
    try {
      const response = await fetch(`/api/batches/${batch.id}/preview.png`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleName }),
      });
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setServerPreviewUrl(url);
    } catch (err: any) {
      showToast('error', 'Server preview failed', err.message);
    } finally {
      setLoadingServerPreview(false);
    }
  };

  const centerHorizontally = () => {
    if (box) updateBox((b) => ({ ...b, x: (1 - b.w) / 2 }));
  };

  const centerVertically = () => {
    if (box) updateBox((b) => ({ ...b, y: (1 - b.h) / 2 }));
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 2 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Positioning & Typography</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Position Recipient Name</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Click & drag to mark where recipient names appear. Use arrow keys to nudge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSaving && (
            <span className="text-xs text-brand-600 animate-pulse font-medium flex items-center gap-1">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Saving...</span>
            </span>
          )}
          <button
            onClick={handleServerPreview}
            disabled={!box || loadingServerPreview}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold border border-slate-200 flex items-center gap-1.5 transition-colors"
          >
            {loadingServerPreview ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            <span>Preview Render</span>
          </button>
          <button
            onClick={onNext}
            disabled={!box}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center gap-2 transition-all"
          >
            <span>Upload Recipients</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Editor Canvas Area */}
        <div className="lg:col-span-2 clean-card p-4 sm:p-5 flex flex-col items-center">
          <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-3 px-1 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">Interactive Template Canvas</span>
            {box && (
              <div className="flex items-center gap-3">
                <button
                  onClick={centerHorizontally}
                  className="hover:text-brand-600 transition-colors font-medium hover:underline"
                >
                  Center Horizontally
                </button>
                <span className="text-slate-300">&bull;</span>
                <button
                  onClick={centerVertically}
                  className="hover:text-brand-600 transition-colors font-medium hover:underline"
                >
                  Center Vertically
                </button>
              </div>
            )}
          </div>

          <div
            ref={canvasRef}
            onPointerDown={handlePointerDownCanvas}
            className="relative w-full max-w-2xl bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-md select-none cursor-crosshair touch-none"
            style={{ aspectRatio: `${batch.template?.page_width_pt || 4} / ${batch.template?.page_height_pt || 3}` }}
          >
            {/* Background Template Rasterized PNG */}
            <img
              src={`/api/batches/${batch.id}/template/preview.png`}
              alt="Template Background"
              className="w-full h-full object-contain pointer-events-none"
            />

            {!box && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/40 backdrop-blur-2xs p-6 text-center pointer-events-none">
                <div className="w-12 h-12 rounded-2xl bg-white/90 text-brand-600 flex items-center justify-center shadow-lg mb-3">
                  <Maximize2 className="w-6 h-6 animate-pulse" />
                </div>
                <h4 className="text-base font-bold text-white drop-shadow-sm">Click and drag to draw name box</h4>
                <p className="text-xs text-slate-100 mt-1 max-w-sm drop-shadow-xs">
                  Mark the rectangle on the certificate where participant names will be rendered.
                </p>
              </div>
            )}

            {box && (
              <div
                className="name-box-element absolute border-2 border-dashed border-brand-500 bg-brand-500/15 shadow-sm group cursor-move flex items-center"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.w * 100}%`,
                  height: `${box.h * 100}%`,
                  justifyContent: box.align === 'left' ? 'flex-start' : box.align === 'right' ? 'flex-end' : 'center',
                  alignItems: box.valign === 'top' ? 'flex-start' : box.valign === 'bottom' ? 'flex-end' : 'center',
                }}
              >
                {/* Text preview layer inside box */}
                <div
                  className={`font-${box.fontId} whitespace-nowrap px-1 overflow-hidden transition-all`}
                  style={{
                    color: box.color,
                    fontWeight: box.bold ? 'bold' : 'normal',
                    fontStyle: box.italic ? 'italic' : 'normal',
                    fontSize: `${box.fontSizeRel * 100}cqh`,
                    textTransform: box.uppercase ? 'uppercase' : 'none',
                  }}
                >
                  {box.uppercase ? sampleName.toUpperCase() : sampleName}
                </div>

                {/* 8 Clean White Resize Handles */}
                {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => {
                  let posClass = '';
                  if (h === 'nw') posClass = '-top-1.5 -left-1.5 cursor-nwse-resize';
                  if (h === 'n') posClass = '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize';
                  if (h === 'ne') posClass = '-top-1.5 -right-1.5 cursor-nesw-resize';
                  if (h === 'e') posClass = 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize';
                  if (h === 'se') posClass = '-bottom-1.5 -right-1.5 cursor-nwse-resize';
                  if (h === 's') posClass = '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize';
                  if (h === 'sw') posClass = '-bottom-1.5 -left-1.5 cursor-nesw-resize';
                  if (h === 'w') posClass = 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize';

                  return (
                    <div
                      key={h}
                      data-handle={h}
                      className={`touch-handle absolute w-3.5 h-3.5 sm:w-3 sm:h-3 bg-white border-2 border-brand-600 rounded-xs shadow-xs ${posClass}`}
                    />
                  );
                })}
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-3 font-medium text-center">
            Tip: Select the box and use Arrow keys to nudge (hold Shift for larger steps).
          </p>
        </div>

        {/* Style Sidebar & Controls */}
        <div className="clean-card p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Sliders className="w-4 h-4 text-brand-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Typography & Styling
            </h3>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Sample Name</label>
              <input
                type="text"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                placeholder="Enter sample name..."
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>

            {box ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Font Family</label>
                  <select
                    value={box.fontId}
                    onChange={(e) => updateBox((b) => ({ ...b, fontId: e.target.value }))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
                  >
                    <option value="great-vibes">Great Vibes (Calligraphy)</option>
                    <option value="playfair-display">Playfair Display (Elegant Serif)</option>
                    <option value="montserrat">Montserrat (Modern Sans)</option>
                    <option value="roboto">Roboto (Clean Sans)</option>
                    <option value="open-sans">Open Sans (Sans)</option>
                    <option value="lato">Lato (Sans)</option>
                    <option value="eb-garamond">EB Garamond (Classic Serif)</option>
                    <option value="cinzel">Cinzel (Formal Serif)</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                    <span>Font Size</span>
                    <span className="font-mono text-brand-600">{(box.fontSizeRel * 100).toFixed(1)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.02"
                    max="0.25"
                    step="0.005"
                    value={box.fontSizeRel}
                    onChange={(e) => updateBox((b) => ({ ...b, fontSizeRel: parseFloat(e.target.value) }))}
                    className="w-full accent-brand-600 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Text Color</label>
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-1.5">
                      <input
                        type="color"
                        value={box.color}
                        onChange={(e) => updateBox((b) => ({ ...b, color: e.target.value }))}
                        className="w-7 h-7 rounded-lg bg-transparent border-0 cursor-pointer"
                      />
                      <span className="text-xs font-mono text-slate-700 uppercase">{box.color}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Format</label>
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1">
                      <button
                        onClick={() => updateBox((b) => ({ ...b, bold: !b.bold }))}
                        className={`flex-1 py-1 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                          box.bold ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Bold"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => updateBox((b) => ({ ...b, italic: !b.italic }))}
                        className={`flex-1 py-1 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                          box.italic ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Italic"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Alignment</label>
                  <div className="grid grid-cols-3 gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1">
                    <button
                      onClick={() => updateBox((b) => ({ ...b, align: 'left' }))}
                      className={`py-1.5 rounded-lg flex items-center justify-center text-xs font-medium transition-all ${
                        box.align === 'left' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <AlignLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => updateBox((b) => ({ ...b, align: 'center' }))}
                      className={`py-1.5 rounded-lg flex items-center justify-center text-xs font-medium transition-all ${
                        box.align === 'center' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <AlignCenter className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => updateBox((b) => ({ ...b, align: 'right' }))}
                      className={`py-1.5 rounded-lg flex items-center justify-center text-xs font-medium transition-all ${
                        box.align === 'right' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <AlignRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 select-none">
                    <input
                      type="checkbox"
                      checked={box.uppercase}
                      onChange={(e) => updateBox((b) => ({ ...b, uppercase: e.target.checked }))}
                      className="rounded accent-brand-600 w-3.5 h-3.5"
                    />
                    <span>Convert to UPPERCASE</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 select-none">
                    <input
                      type="checkbox"
                      checked={box.autoShrink}
                      onChange={(e) => updateBox((b) => ({ ...b, autoShrink: e.target.checked }))}
                      className="rounded accent-brand-600 w-3.5 h-3.5"
                    />
                    <span>Auto-shrink text on overflow</span>
                  </label>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => {
                      setBox(null);
                      templateApi.saveNameBox(batch.id, null);
                    }}
                    className="w-full py-2 bg-rose-50 hover:bg-rose-100/80 text-rose-700 border border-rose-200/80 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Name Box</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center py-8 text-slate-400 text-xs">
                Draw a box on the template canvas to configure text properties.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Server Rendered Check Modal */}
      {serverPreviewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-4xl p-6 border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 animate-slideUp relative">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-5 h-5 text-brand-600" />
                <h3 className="text-base font-bold text-slate-900">Server PDF Render Verification</h3>
              </div>
              <button
                onClick={() => setServerPreviewUrl(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border border-slate-200/90 rounded-xl overflow-hidden bg-slate-50 shadow-xs">
              <img src={serverPreviewUrl} alt="Server Output Preview" className="w-full h-auto block" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
