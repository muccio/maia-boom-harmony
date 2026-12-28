import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Grid,
  Lightbulb,
  Maximize2,
  Crosshair,
  Bone,
  Anchor,
  Layers,
  Frame,
} from 'lucide-react';
import {
  DEFAULT_TRANSFORM,
  Drawing,
  HarmonyProject,
  Layer,
  ToolSettings,
  ToolType,
  Transform2D,
  VectorPoint,
  VectorStroke,
} from '../types/harmony';
import {
  applyMat,
  computeLayerWorld,
  drawStroke,
  evaluateGameBones,
  evaluateLayerTransform,
  getDrawingBounds,
  getExposedDrawing,
  invertMat,
  renderFrameToCanvas,
} from '../engine/animationEngine';

interface Props {
  project: HarmonyProject;
  viewMode: 'camera' | 'drawing';
  currentFrame: number;
  activeTool: ToolType;
  toolSettings: ToolSettings;
  selectedLayerId: string | null;
  selectedStrokeIds: string[];
  onSelectStrokes: (ids: string[]) => void;
  onSelectLayer: (id: string) => void;
  onSelectColorId: (colorId: string) => void;
  onCommitDrawingStrokes: (layerId: string, drawingId: string, strokes: VectorStroke[]) => void;
  onUpdateLayerTransform: (layerId: string, patch: Partial<Transform2D>, recordHistory?: boolean) => void;
  onUpdateLayerPivot: (layerId: string, pivot: { x: number; y: number }, recordHistory?: boolean) => void;
  onUpdateBonePose: (layerId: string, boneId: string, deltaAngle: number, recordHistory?: boolean) => void;
  onAddGameBone: (layerId: string, x: number, y: number, angle: number, length: number) => void;
  onChangeToolSettings: (patch: Partial<ToolSettings>) => void;
  onNotify: (msg: string) => void;
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pointInPolygon(px: number, py: number, pts: VectorPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x,
      yi = pts[i].y;
    const xj = pts[j].x,
      yj = pts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function hitTestStroke(stroke: VectorStroke, pt: { x: number; y: number }, tol = 12): boolean {
  if (stroke.type === 'rect' && stroke.points.length >= 2) {
    const [p0, p1] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
    const minX = Math.min(p0.x, p1.x) - tol;
    const maxX = Math.max(p0.x, p1.x) + tol;
    const minY = Math.min(p0.y, p1.y) - tol;
    const maxY = Math.max(p0.y, p1.y) + tol;
    return pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY;
  }
  if (stroke.type === 'ellipse' && stroke.points.length >= 2) {
    const [p0, p1] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
    const cx = (p0.x + p1.x) / 2;
    const cy = (p0.y + p1.y) / 2;
    const rx = Math.abs(p1.x - p0.x) / 2 + tol;
    const ry = Math.abs(p1.y - p0.y) / 2 + tol;
    const nx = (pt.x - cx) / Math.max(1, rx);
    const ny = (pt.y - cy) / Math.max(1, ry);
    return nx * nx + ny * ny <= 1;
  }
  if (stroke.type === 'text' && stroke.points.length >= 1) {
    const p = stroke.points[0];
    const sz = stroke.fontSize ?? 32;
    const w = (stroke.text?.length ?? 3) * sz * 0.6;
    return pt.x >= p.x - 10 && pt.x <= p.x + w + 10 && pt.y >= p.y - sz && pt.y <= p.y + 10;
  }
  const pts = stroke.points;
  if (pts.length >= 3 && (stroke.closed || stroke.fillColorId)) {
    if (pointInPolygon(pt.x, pt.y, pts)) return true;
  }
  const threshold = Math.max(tol, (stroke.strokeWidth || 4) / 2 + 6);
  for (let i = 0; i < pts.length - 1; i++) {
    if (pointToSegmentDist(pt.x, pt.y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= threshold) {
      return true;
    }
  }
  if (pts.length === 1) {
    return Math.hypot(pt.x - pts[0].x, pt.y - pts[0].y) <= threshold;
  }
  return false;
}

export const StageCanvas: React.FC<Props> = ({
  project,
  viewMode,
  currentFrame,
  activeTool,
  toolSettings,
  selectedLayerId,
  selectedStrokeIds,
  onSelectStrokes,
  onSelectLayer,
  onSelectColorId,
  onCommitDrawingStrokes,
  onUpdateLayerTransform,
  onUpdateLayerPivot,
  onUpdateBonePose,
  onAddGameBone,
  onChangeToolSettings,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [zoom, setZoom] = useState(0.62);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [cursorStage, setCursorStage] = useState({ x: 0, y: 0 });
  const [draftStroke, setDraftStroke] = useState<VectorStroke | null>(null);
  const [draftBone, setDraftBone] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  // Drag state ref for responsive pointer handling
  const dragRef = useRef<{
    kind:
      | 'none'
      | 'pan'
      | 'draw'
      | 'erase'
      | 'move_strokes'
      | 'contour_pt'
      | 'transform_move'
      | 'transform_rot'
      | 'transform_scale'
      | 'pivot'
      | 'bone_pose'
      | 'bone_rig';
    startScreen: { x: number; y: number };
    startStage: { x: number; y: number };
    startLocal: { x: number; y: number };
    startPan: { x: number; y: number };
    startTransform?: Transform2D;
    startPivot?: { x: number; y: number };
    startStrokes?: VectorStroke[];
    contourTarget?: { strokeId: string; pointIdx: number };
    targetLayerId?: string;
    targetDrawingId?: string;
    boneId?: string;
    boneBaseAngle?: number;
    boneOriginStage?: { x: number; y: number };
    lastPt?: VectorPoint;
    currentStroke?: VectorStroke;
  }>({
    kind: 'none',
    startScreen: { x: 0, y: 0 },
    startStage: { x: 0, y: 0 },
    startLocal: { x: 0, y: 0 },
    startPan: { x: 0, y: 0 },
  });

  // Resolve active layer & drawing layer target
  const selectedLayer: Layer | null =
    project.layers.find((l) => l.id === selectedLayerId) ?? null;

  const resolveDrawingLayer = useCallback((): Layer | null => {
    if (selectedLayer?.type === 'drawing') return selectedLayer;
    // If a peg/bone/group is selected, find first descendant drawing layer
    if (selectedLayer) {
      const child = project.layers.find(
        (l) => l.parentId === selectedLayer.id && l.type === 'drawing'
      );
      if (child) return child;
    }
    return project.layers.find((l) => l.type === 'drawing') ?? null;
  }, [selectedLayer, project.layers]);

  const resolveBoneLayer = useCallback((): Layer | null => {
    if (selectedLayer?.type === 'gamebone') return selectedLayer;
    if (selectedLayer?.parentId) {
      const parent = project.layers.find((l) => l.id === selectedLayer.parentId);
      if (parent?.type === 'gamebone') return parent;
    }
    return project.layers.find((l) => l.type === 'gamebone') ?? null;
  }, [selectedLayer, project.layers]);

  // Fit to view on initial mount & scene resolution change
  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const zx = (rect.width - 64) / project.settings.width;
    const zy = (rect.height - 64) / project.settings.height;
    setZoom(Math.max(0.15, Math.min(1.5, Math.min(zx, zy))));
    setPan({ x: 0, y: 0 });
  }, [project.settings.width, project.settings.height]);

  useEffect(() => {
    fitToView();
  }, [fitToView]);

  // Spacebar temporary hand pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Coordinate conversion: client (screen) -> stage (0,0 = center of Harmony camera!)
  const clientToStage = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2 + pan.x;
      const cy = rect.top + rect.height / 2 + pan.y;
      return {
        x: (clientX - cx) / zoom,
        y: (clientY - cy) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  // Stage coords -> layer local drawing coords
  const stageToLayerLocal = useCallback(
    (stagePt: { x: number; y: number }, layerId: string) => {
      if (viewMode === 'drawing') return stagePt;
      const world = computeLayerWorld(layerId, project.layers, currentFrame, toolSettings.steppedPreview);
      const inv = invertMat(world.matrix);
      return applyMat(inv, stagePt.x, stagePt.y);
    },
    [project.layers, currentFrame, viewMode, toolSettings.steppedPreview]
  );

  // Main render loop (declarative redraw on state change)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const cw = Math.max(100, Math.floor(rect.width));
    const ch = Math.max(100, Math.floor(rect.height));

    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
    }

    const ctx = canvas.getContext('2d')!;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Harmony dark grey workspace backdrop around camera stage
    ctx.fillStyle = viewMode === 'drawing' ? '#3d3d42' : '#4a4a50';
    ctx.fillRect(0, 0, cw, ch);

    const { width: sw, height: sh } = project.settings;

    // Render Harmony scene to offscreen canvas matching scene resolution
    const stageOff = document.createElement('canvas');
    stageOff.width = sw;
    stageOff.height = sh;
    const sctx = stageOff.getContext('2d')!;

    renderFrameToCanvas(sctx, project, {
      frame: currentFrame,
      viewMode,
      selectedLayerId: resolveDrawingLayer()?.id ?? selectedLayerId,
      selectedStrokeIds,
      lightTable: toolSettings.lightTable,
      onionSkin: {
        enabled: toolSettings.onionSkinEnabled,
        prev: toolSettings.onionSkinPrev,
        next: toolSettings.onionSkinNext,
      },
      stepped: toolSettings.steppedPreview,
    });

    // Draw live draft stroke on top of stageOff
    if (draftStroke) {
      const targetDraw = resolveDrawingLayer();
      sctx.save();
      sctx.translate(sw / 2, sh / 2);
      if (viewMode === 'camera' && targetDraw) {
        const world = computeLayerWorld(targetDraw.id, project.layers, currentFrame, toolSettings.steppedPreview);
        sctx.transform(...world.matrix);
      }
      drawStroke(sctx, draftStroke, project.palettes, project.activePaletteId);
      sctx.restore();
    }

    // Blit stage canvas centered with pan & zoom
    const stageX = cw / 2 + pan.x - (sw * zoom) / 2;
    const stageY = ch / 2 + pan.y - (sh * zoom) / 2;

    // Subtle drop shadow behind camera paper
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = project.settings.backgroundColor === 'transparent' ? '#2c2c30' : project.settings.backgroundColor;
    ctx.fillRect(stageX, stageY, sw * zoom, sh * zoom);
    ctx.restore();

    // Checkerboard if transparent background
    if (project.settings.backgroundColor === 'transparent') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(stageX, stageY, sw * zoom, sh * zoom);
      ctx.clip();
      const tile = 12;
      for (let y = stageY; y < stageY + sh * zoom; y += tile) {
        for (let x = stageX; x < stageX + sw * zoom; x += tile) {
          const even = (Math.floor((x - stageX) / tile) + Math.floor((y - stageY) / tile)) % 2 === 0;
          ctx.fillStyle = even ? '#36363c' : '#2b2b30';
          ctx.fillRect(x, y, tile, tile);
        }
      }
      ctx.restore();
    }

    ctx.drawImage(stageOff, stageX, stageY, sw * zoom, sh * zoom);

    // Helper: convert stage coords -> screen pixels
    const toScreen = (sx: number, sy: number) => ({
      x: cw / 2 + pan.x + sx * zoom,
      y: ch / 2 + pan.y + sy * zoom,
    });

    // Camera Frame & Field Chart Overlay
    ctx.save();
    if (toolSettings.showFieldChart) {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 1;
      const cols = 12;
      const rows = 12;
      for (let i = 1; i < cols; i++) {
        const x = stageX + (sw * zoom * i) / cols;
        ctx.beginPath();
        ctx.moveTo(x, stageY);
        ctx.lineTo(x, stageY + sh * zoom);
        ctx.stroke();
      }
      for (let j = 1; j < rows; j++) {
        const y = stageY + (sh * zoom * j) / rows;
        ctx.beginPath();
        ctx.moveTo(stageX, y);
        ctx.lineTo(stageX + sw * zoom, y);
        ctx.stroke();
      }
      // Center axes (0, 0 master pivot per Manual p.10!)
      const origin = toScreen(0, 0);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.beginPath();
      ctx.moveTo(stageX, origin.y);
      ctx.lineTo(stageX + sw * zoom, origin.y);
      ctx.moveTo(origin.x, stageY);
      ctx.lineTo(origin.x, stageY + sh * zoom);
      ctx.stroke();
    }

    // Camera border (classic Harmony orange-red camera rectangle)
    ctx.strokeStyle = viewMode === 'camera' ? '#d96b43' : '#49a4ec';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(stageX, stageY, sw * zoom, sh * zoom);

    // Optional Camera Mask (darkens outside camera frame)
    if (toolSettings.showCameraMask) {
      ctx.fillStyle = 'rgba(15, 15, 18, 0.65)';
      ctx.fillRect(0, 0, cw, Math.max(0, stageY));
      ctx.fillRect(0, stageY + sh * zoom, cw, Math.max(0, ch - (stageY + sh * zoom)));
      ctx.fillRect(0, stageY, Math.max(0, stageX), sh * zoom);
      ctx.fillRect(stageX + sw * zoom, stageY, Math.max(0, cw - (stageX + sw * zoom)), sh * zoom);
    }

    // Draw Anchors Overlay (Manual p.14 — red diamond + label)
    if (toolSettings.showAnchors && viewMode === 'camera') {
      for (const l of project.layers) {
        if (!l.isAnchor || !l.visible) continue;
        const w = computeLayerWorld(l.id, project.layers, currentFrame, toolSettings.steppedPreview);
        const pos = applyMat(w.matrix, l.pivot.x, l.pivot.y);
        const sp = toScreen(pos.x, pos.y);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.strokeStyle = '#ef4444';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(12, 0);
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 12);
        ctx.stroke();
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`⚓ ${l.name}`, 11, -6);
        ctx.restore();
      }
    }

    // Draw Game Bones Overlay (Manual p.10-11 & p.1 cover!)
    if ((toolSettings.showBones || activeTool === 'gamebone') && viewMode === 'camera') {
      for (const l of project.layers) {
        if (l.type !== 'gamebone' || !l.visible) continue;
        const w = computeLayerWorld(l.id, project.layers, currentFrame, toolSettings.steppedPreview);
        const evalBones = evaluateGameBones(l, currentFrame, toolSettings.steppedPreview);
        const isSel = l.id === selectedLayerId || activeTool === 'gamebone';

        for (const eb of evalBones) {
          const pStart = applyMat(w.matrix, eb.poseStart.x, eb.poseStart.y);
          const pEnd = applyMat(w.matrix, eb.poseEnd.x, eb.poseEnd.y);
          const s1 = toScreen(pStart.x, pStart.y);
          const s2 = toScreen(pEnd.x, pEnd.y);

          const dx = s2.x - s1.x;
          const dy = s2.y - s1.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const midX = s1.x + dx * 0.22;
          const midY = s1.y + dy * 0.22;
          const thick = Math.min(10, Math.max(5, len * 0.14));

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(s1.x, s1.y);
          ctx.lineTo(midX + nx * thick, midY + ny * thick);
          ctx.lineTo(s2.x, s2.y);
          ctx.lineTo(midX - nx * thick, midY - ny * thick);
          ctx.closePath();
          ctx.fillStyle = isSel ? 'rgba(132, 204, 22, 0.35)' : 'rgba(168, 85, 247, 0.22)';
          ctx.strokeStyle = isSel ? '#84cc16' : '#a855f7';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();

          // Articulation joints
          ctx.beginPath();
          ctx.arc(s1.x, s1.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#bef264';
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(s2.x, s2.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 1.5;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      if (draftBone) {
        const s1 = toScreen(draftBone.x1, draftBone.y1);
        const s2 = toScreen(draftBone.x2, draftBone.y2);
        ctx.save();
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Transform Gizmo & Pivot Crosshair for Selected Layer
    if (
      selectedLayer &&
      selectedLayer.type !== 'audio' &&
      viewMode === 'camera' &&
      (activeTool === 'transform' || activeTool === 'pivot' || toolSettings.showPivots)
    ) {
      const world = computeLayerWorld(
        selectedLayer.id,
        project.layers,
        currentFrame,
        toolSettings.steppedPreview
      );
      const pivotStage = applyMat(world.matrix, selectedLayer.pivot.x, selectedLayer.pivot.y);
      const pivotScreen = toScreen(pivotStage.x, pivotStage.y);

      if (activeTool === 'transform') {
        // Compute bounding box around selected layer (or its descendant drawings)
        const targetIds = new Set<string>([selectedLayer.id]);
        const stack = [selectedLayer.id];
        while (stack.length > 0) {
          const cur = stack.pop()!;
          for (const l of project.layers) {
            if (l.parentId === cur) {
              targetIds.add(l.id);
              stack.push(l.id);
            }
          }
        }
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        for (const l of project.layers) {
          if (!targetIds.has(l.id) || l.type !== 'drawing') continue;
          const d = getExposedDrawing(l, currentFrame);
          if (!d) continue;
          const b = getDrawingBounds(d);
          if (!b) continue;
          const lw = computeLayerWorld(l.id, project.layers, currentFrame, toolSettings.steppedPreview);
          const corners = [
            applyMat(lw.matrix, b.minX, b.minY),
            applyMat(lw.matrix, b.maxX, b.minY),
            applyMat(lw.matrix, b.maxX, b.maxY),
            applyMat(lw.matrix, b.minX, b.maxY),
          ];
          for (const c of corners) {
            minX = Math.min(minX, c.x);
            minY = Math.min(minY, c.y);
            maxX = Math.max(maxX, c.x);
            maxY = Math.max(maxY, c.y);
          }
        }
        if (minX < Infinity) {
          const tl = toScreen(minX, minY);
          const br = toScreen(maxX, maxY);
          const bw = Math.max(24, br.x - tl.x);
          const bh = Math.max(24, br.y - tl.y);
          const midX = tl.x + bw / 2;

          ctx.save();
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(tl.x, tl.y, bw, bh);

          // Corner scale handles
          const handles = [
            [tl.x, tl.y],
            [tl.x + bw, tl.y],
            [tl.x + bw, tl.y + bh],
            [tl.x, tl.y + bh],
          ];
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#ea580c';
          for (const [hx, hy] of handles) {
            ctx.fillRect(hx - 4, hy - 4, 8, 8);
            ctx.strokeRect(hx - 4, hy - 4, 8, 8);
          }

          // Rotation handle above top edge
          ctx.beginPath();
          ctx.moveTo(midX, tl.y);
          ctx.lineTo(midX, tl.y - 26);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(midX, tl.y - 28, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw Harmony Pivot Crosshair (blue circle with cross!)
      ctx.save();
      ctx.translate(pivotScreen.x, pivotScreen.y);
      ctx.strokeStyle = activeTool === 'pivot' ? '#f59e0b' : '#38bdf8';
      ctx.fillStyle = activeTool === 'pivot' ? 'rgba(245, 158, 11, 0.25)' : 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(11, 0);
      ctx.moveTo(0, -11);
      ctx.lineTo(0, 11);
      ctx.stroke();
      ctx.restore();
    }

    // Contour Editor control points overlay
    if (activeTool === 'contour') {
      const dl = resolveDrawingLayer();
      if (dl) {
        const drawing = getExposedDrawing(dl, currentFrame);
        if (drawing) {
          const w = computeLayerWorld(dl.id, project.layers, currentFrame, toolSettings.steppedPreview);
          ctx.save();
          for (const s of drawing.strokes) {
            if (selectedStrokeIds.length > 0 && !selectedStrokeIds.includes(s.id)) continue;
            for (const p of s.points) {
              const sp = viewMode === 'camera' ? applyMat(w.matrix, p.x, p.y) : p;
              const scr = toScreen(sp.x, sp.y);
              ctx.fillStyle = '#ffffff';
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.5;
              ctx.fillRect(scr.x - 3.5, scr.y - 3.5, 7, 7);
              ctx.strokeRect(scr.x - 3.5, scr.y - 3.5, 7, 7);
            }
          }
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }, [
    project,
    viewMode,
    currentFrame,
    zoom,
    pan,
    activeTool,
    toolSettings,
    selectedLayer,
    selectedLayerId,
    selectedStrokeIds,
    draftStroke,
    draftBone,
    resolveDrawingLayer,
  ]);

  // Resize observer so canvas always stays sharp
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      setPan((p) => ({ ...p }));
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Wheel Zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setZoom((z) => Math.max(0.12, Math.min(4.5, z * factor)));
  };

  // Pointer Down
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const stagePt = clientToStage(e.clientX, e.clientY);
    setCursorStage(stagePt);

    // Pan with Space, Middle button, or Hand tool
    if (spaceDown || e.button === 1 || activeTool === 'hand') {
      dragRef.current = {
        kind: 'pan',
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: stagePt,
        startPan: { ...pan },
      };
      return;
    }

    // Zoom tool
    if (activeTool === 'zoom') {
      const factor = e.altKey ? 0.78 : 1.28;
      setZoom((z) => Math.max(0.12, Math.min(4.5, z * factor)));
      return;
    }

    // Pivot / Rotate Tool (Manual p.10, 11, 14)
    if (activeTool === 'pivot') {
      if (!selectedLayer || selectedLayer.type === 'audio') {
        onNotify('Seleziona un Peg o Drawing nella Timeline per impostarne il Pivot.');
        return;
      }
      const localPt = stageToLayerLocal(stagePt, selectedLayer.id);
      onUpdateLayerPivot(selectedLayer.id, { x: Math.round(localPt.x), y: Math.round(localPt.y) }, true);
      dragRef.current = {
        kind: 'pivot',
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: localPt,
        startPan: { ...pan },
        targetLayerId: selectedLayer.id,
      };
      return;
    }

    // Game Bone Tool (Manual p.10-11)
    if (activeTool === 'gamebone') {
      const boneLayer = resolveBoneLayer();
      if (!boneLayer) {
        onNotify('Aggiungi prima un livello Game Bone dalla Timeline (+ > Game Bone).');
        return;
      }
      if (boneLayer.id !== selectedLayerId) onSelectLayer(boneLayer.id);
      const localPt = stageToLayerLocal(stagePt, boneLayer.id);
      const evalBones = evaluateGameBones(boneLayer, currentFrame, toolSettings.steppedPreview);

      if (toolSettings.boneEditMode === 'pose' && evalBones.length > 0) {
        // Find closest bone tip
        let bestBoneId: string | null = null;
        let bestDist = 48 / zoom;
        let bestOrigin = { x: 0, y: 0 };
        let bestRestAngle = 0;

        for (const eb of evalBones) {
          const d = Math.hypot(localPt.x - eb.poseEnd.x, localPt.y - eb.poseEnd.y);
          if (d < bestDist) {
            bestDist = d;
            bestBoneId = eb.bone.id;
            bestOrigin = eb.poseStart;
            bestRestAngle = eb.restWorldAngle;
          }
        }
        if (bestBoneId) {
          dragRef.current = {
            kind: 'bone_pose',
            startScreen: { x: e.clientX, y: e.clientY },
            startStage: stagePt,
            startLocal: localPt,
            startPan: { ...pan },
            targetLayerId: boneLayer.id,
            boneId: bestBoneId,
            boneOriginStage: bestOrigin,
            boneBaseAngle: bestRestAngle,
          };
          return;
        }
      }

      // Rig mode: start drawing a new Game Bone
      setDraftBone({ x1: localPt.x, y1: localPt.y, x2: localPt.x, y2: localPt.y });
      dragRef.current = {
        kind: 'bone_rig',
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: localPt,
        startPan: { ...pan },
        targetLayerId: boneLayer.id,
      };
      return;
    }

    // Transform Tool (Animate Pegs & Drawings)
    if (activeTool === 'transform') {
      if (!selectedLayer || selectedLayer.type === 'audio') {
        onNotify('Seleziona un Peg o un Drawing nella Timeline per animarlo.');
        return;
      }
      if (selectedLayer.locked) {
        onNotify(`Il livello "${selectedLayer.name}" è bloccato.`);
        return;
      }
      const curT = evaluateLayerTransform(selectedLayer, currentFrame, toolSettings.steppedPreview);

      // Check if clicking near rotation handle or corner scale handle
      const world = computeLayerWorld(selectedLayer.id, project.layers, currentFrame, toolSettings.steppedPreview);
      const pivotStage = applyMat(world.matrix, selectedLayer.pivot.x, selectedLayer.pivot.y);

      // Compute bounds to check rotation handle hit
      let kind: 'transform_move' | 'transform_rot' | 'transform_scale' = 'transform_move';
      const targetIds = new Set<string>([selectedLayer.id]);
      const stack = [selectedLayer.id];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        for (const l of project.layers) {
          if (l.parentId === cur) {
            targetIds.add(l.id);
            stack.push(l.id);
          }
        }
      }
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const l of project.layers) {
        if (!targetIds.has(l.id) || l.type !== 'drawing') continue;
        const d = getExposedDrawing(l, currentFrame);
        if (!d) continue;
        const b = getDrawingBounds(d);
        if (!b) continue;
        const lw = computeLayerWorld(l.id, project.layers, currentFrame, toolSettings.steppedPreview);
        for (const c of [
          applyMat(lw.matrix, b.minX, b.minY),
          applyMat(lw.matrix, b.maxX, b.minY),
          applyMat(lw.matrix, b.maxX, b.maxY),
          applyMat(lw.matrix, b.minX, b.maxY),
        ]) {
          minX = Math.min(minX, c.x);
          minY = Math.min(minY, c.y);
          maxX = Math.max(maxX, c.x);
          maxY = Math.max(maxY, c.y);
        }
      }
      if (minX < Infinity) {
        const rotHandleStage = { x: (minX + maxX) / 2, y: minY - 28 / zoom };
        if (Math.hypot(stagePt.x - rotHandleStage.x, stagePt.y - rotHandleStage.y) < 18 / zoom) {
          kind = 'transform_rot';
        } else {
          const corners = [
            { x: minX, y: minY },
            { x: maxX, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY },
          ];
          if (corners.some((c) => Math.hypot(stagePt.x - c.x, stagePt.y - c.y) < 16 / zoom)) {
            kind = 'transform_scale';
          }
        }
      }

      dragRef.current = {
        kind,
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: pivotStage,
        startPan: { ...pan },
        startTransform: { ...curT },
        targetLayerId: selectedLayer.id,
      };
      return;
    }

    // Drawing Tools require a Drawing Layer
    const drawLayer = resolveDrawingLayer();
    if (!drawLayer) {
      onNotify('Crea un livello Drawing prima di disegnare.');
      return;
    }
    if (drawLayer.locked) {
      onNotify(`Il livello "${drawLayer.name}" è bloccato.`);
      return;
    }

    let drawing: Drawing | null = getExposedDrawing(drawLayer, currentFrame);
    if (!drawing) {
      // Auto-create drawing '1' if empty exposure
      const fallbackId = drawLayer.drawingOrder?.[0] ?? '1';
      drawing = drawLayer.drawings?.[fallbackId] ?? { id: fallbackId, name: fallbackId, strokes: [] };
    }
    const localPt = stageToLayerLocal(stagePt, drawLayer.id);

    // Eyedropper
    if (activeTool === 'eyedropper') {
      for (let i = drawing.strokes.length - 1; i >= 0; i--) {
        const s = drawing.strokes[i];
        if (hitTestStroke(s, localPt, 14)) {
          const cid = s.fillColorId || s.strokeColorId;
          if (cid) {
            onSelectColorId(cid);
            onNotify('Colore campionato dalla tela!');
          }
          return;
        }
      }
      return;
    }

    // Paint Bucket (Fill) — assigns active Color Pot ID to clicked closed stroke!
    if (activeTool === 'fill') {
      for (let i = drawing.strokes.length - 1; i >= 0; i--) {
        const s = drawing.strokes[i];
        if (hitTestStroke(s, localPt, 14)) {
          const updated = drawing.strokes.map((st) =>
            st.id === s.id
              ? { ...st, fillColorId: project.activeColorId, closed: true }
              : st
          );
          onCommitDrawingStrokes(drawLayer.id, drawing.id, updated);
          return;
        }
      }
      onNotify('Clicca dentro o sul bordo di una forma vettoriale per riempirla con il colore attivo.');
      return;
    }

    // Text tool
    if (activeTool === 'text') {
      const txt = window.prompt('Inserisci testo nel disegno:', 'Maia!');
      if (txt && txt.trim()) {
        const newStroke: VectorStroke = {
          id: `st_${Date.now()}`,
          type: 'text',
          points: [{ x: localPt.x, y: localPt.y }],
          fillColorId: project.activeColorId,
          strokeWidth: 0,
          text: txt.trim(),
          fontSize: toolSettings.fontSize,
          opacity: toolSettings.opacity,
        };
        onCommitDrawingStrokes(drawLayer.id, drawing.id, [...drawing.strokes, newStroke]);
      }
      return;
    }

    // Select Tool (vector selection & move)
    if (activeTool === 'select') {
      let hit: VectorStroke | null = null;
      for (let i = drawing.strokes.length - 1; i >= 0; i--) {
        if (hitTestStroke(drawing.strokes[i], localPt, 12 / zoom)) {
          hit = drawing.strokes[i];
          break;
        }
      }
      if (!hit) {
        onSelectStrokes([]);
        return;
      }
      const nextSel = e.shiftKey
        ? selectedStrokeIds.includes(hit.id)
          ? selectedStrokeIds.filter((id) => id !== hit!.id)
          : [...selectedStrokeIds, hit.id]
        : selectedStrokeIds.includes(hit.id)
          ? selectedStrokeIds
          : [hit.id];
      onSelectStrokes(nextSel);
      dragRef.current = {
        kind: 'move_strokes',
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: localPt,
        startPan: { ...pan },
        startStrokes: drawing.strokes.map((s) => ({
          ...s,
          points: s.points.map((p) => ({ ...p })),
        })),
        targetLayerId: drawLayer.id,
        targetDrawingId: drawing.id,
      };
      return;
    }

    // Contour Editor
    if (activeTool === 'contour') {
      const hitTol = 12 / zoom;
      for (let i = drawing.strokes.length - 1; i >= 0; i--) {
        const s = drawing.strokes[i];
        if (selectedStrokeIds.length > 0 && !selectedStrokeIds.includes(s.id)) continue;
        for (let pi = 0; pi < s.points.length; pi++) {
          const p = s.points[pi];
          if (Math.hypot(p.x - localPt.x, p.y - localPt.y) <= hitTol) {
            dragRef.current = {
              kind: 'contour_pt',
              startScreen: { x: e.clientX, y: e.clientY },
              startStage: stagePt,
              startLocal: localPt,
              startPan: { ...pan },
              startStrokes: drawing.strokes.map((st) => ({
                ...st,
                points: st.points.map((pt) => ({ ...pt })),
              })),
              contourTarget: { strokeId: s.id, pointIdx: pi },
              targetLayerId: drawLayer.id,
              targetDrawingId: drawing.id,
            };
            return;
          }
        }
      }
      return;
    }

    // Eraser Tool
    if (activeTool === 'eraser') {
      const radius = toolSettings.eraserSize;
      const remaining = drawing.strokes.filter((s) => !hitTestStroke(s, localPt, radius));
      if (remaining.length !== drawing.strokes.length) {
        onCommitDrawingStrokes(drawLayer.id, drawing.id, remaining);
      }
      dragRef.current = {
        kind: 'erase',
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: localPt,
        startPan: { ...pan },
        targetLayerId: drawLayer.id,
        targetDrawingId: drawing.id,
      };
      return;
    }

    // Brush, Pencil, Line, Rect, Ellipse
    if (
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'line' ||
      activeTool === 'rect' ||
      activeTool === 'ellipse'
    ) {
      const pressure = e.pointerType === 'pen' ? Math.max(0.2, e.pressure || 0.7) : 0.75;
      const isShape = activeTool === 'rect' || activeTool === 'ellipse';
      const strokeWidth =
        activeTool === 'brush'
          ? toolSettings.brushSize
          : activeTool === 'pencil'
            ? toolSettings.pencilSize
            : toolSettings.strokeShape
              ? toolSettings.pencilSize
              : 0;

      const newStroke: VectorStroke = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: activeTool,
        points: [{ x: localPt.x, y: localPt.y, pressure }],
        strokeColorId: !isShape || toolSettings.strokeShape ? project.activeColorId : undefined,
        fillColorId:
          isShape && toolSettings.fillShape
            ? toolSettings.fillColorId || project.activeColorId
            : undefined,
        strokeWidth,
        closed: isShape,
        opacity: toolSettings.opacity,
      };

      setDraftStroke(newStroke);
      dragRef.current = {
        kind: 'draw',
        startScreen: { x: e.clientX, y: e.clientY },
        startStage: stagePt,
        startLocal: localPt,
        startPan: { ...pan },
        targetLayerId: drawLayer.id,
        targetDrawingId: drawing.id,
        lastPt: { x: localPt.x, y: localPt.y, pressure },
        currentStroke: newStroke,
      };
    }
  };

  // Pointer Move
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stagePt = clientToStage(e.clientX, e.clientY);
    setCursorStage(stagePt);
    const drag = dragRef.current;
    if (drag.kind === 'none') return;

    if (drag.kind === 'pan') {
      setPan({
        x: drag.startPan.x + (e.clientX - drag.startScreen.x),
        y: drag.startPan.y + (e.clientY - drag.startScreen.y),
      });
      return;
    }

    if (drag.kind === 'pivot' && drag.targetLayerId) {
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      onUpdateLayerPivot(drag.targetLayerId, { x: Math.round(localPt.x), y: Math.round(localPt.y) }, false);
      return;
    }

    if (drag.kind === 'bone_pose' && drag.targetLayerId && drag.boneId && drag.boneOriginStage) {
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      const curAngle = Math.atan2(
        localPt.y - drag.boneOriginStage.y,
        localPt.x - drag.boneOriginStage.x
      );
      let deltaDeg = ((curAngle - (drag.boneBaseAngle ?? 0)) * 180) / Math.PI;
      while (deltaDeg > 180) deltaDeg -= 360;
      while (deltaDeg < -180) deltaDeg += 360;
      onUpdateBonePose(drag.targetLayerId, drag.boneId, Number(deltaDeg.toFixed(1)), false);
      return;
    }

    if (drag.kind === 'bone_rig' && drag.targetLayerId) {
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      setDraftBone({
        x1: drag.startLocal.x,
        y1: drag.startLocal.y,
        x2: localPt.x,
        y2: localPt.y,
      });
      return;
    }

    if (drag.kind === 'transform_move' && drag.targetLayerId && drag.startTransform) {
      const dx = stagePt.x - drag.startStage.x;
      const dy = stagePt.y - drag.startStage.y;
      onUpdateLayerTransform(
        drag.targetLayerId,
        {
          x: Number((drag.startTransform.x + dx).toFixed(1)),
          y: Number((drag.startTransform.y + dy).toFixed(1)),
        },
        false
      );
      return;
    }

    if (drag.kind === 'transform_rot' && drag.targetLayerId && drag.startTransform) {
      const a0 = Math.atan2(
        drag.startStage.y - drag.startLocal.y,
        drag.startStage.x - drag.startLocal.x
      );
      const a1 = Math.atan2(stagePt.y - drag.startLocal.y, stagePt.x - drag.startLocal.x);
      const deltaDeg = ((a1 - a0) * 180) / Math.PI;
      onUpdateLayerTransform(
        drag.targetLayerId,
        {
          rotation: Number((drag.startTransform.rotation + deltaDeg).toFixed(1)),
        },
        false
      );
      return;
    }

    if (drag.kind === 'transform_scale' && drag.targetLayerId && drag.startTransform) {
      const d0 = Math.max(10, Math.hypot(drag.startStage.x - drag.startLocal.x, drag.startStage.y - drag.startLocal.y));
      const d1 = Math.max(5, Math.hypot(stagePt.x - drag.startLocal.x, stagePt.y - drag.startLocal.y));
      const ratio = d1 / d0;
      onUpdateLayerTransform(
        drag.targetLayerId,
        {
          scaleX: Number(Math.max(0.05, drag.startTransform.scaleX * ratio).toFixed(3)),
          scaleY: Number(Math.max(0.05, drag.startTransform.scaleY * ratio).toFixed(3)),
        },
        false
      );
      return;
    }

    if (drag.kind === 'move_strokes' && drag.targetLayerId && drag.targetDrawingId && drag.startStrokes) {
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      const dx = localPt.x - drag.startLocal.x;
      const dy = localPt.y - drag.startLocal.y;
      const moved = drag.startStrokes.map((s) =>
        selectedStrokeIds.includes(s.id)
          ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) }
          : s
      );
      onCommitDrawingStrokes(drag.targetLayerId, drag.targetDrawingId, moved);
      return;
    }

    if (
      drag.kind === 'contour_pt' &&
      drag.targetLayerId &&
      drag.targetDrawingId &&
      drag.startStrokes &&
      drag.contourTarget
    ) {
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      const { strokeId, pointIdx } = drag.contourTarget;
      const updated = drag.startStrokes.map((s) =>
        s.id === strokeId
          ? {
              ...s,
              points: s.points.map((p, idx) =>
                idx === pointIdx ? { ...p, x: localPt.x, y: localPt.y } : p
              ),
            }
          : s
      );
      onCommitDrawingStrokes(drag.targetLayerId, drag.targetDrawingId, updated);
      return;
    }

    if (drag.kind === 'erase' && drag.targetLayerId && drag.targetDrawingId) {
      const layer = project.layers.find((l) => l.id === drag.targetLayerId);
      const drawing = layer?.drawings?.[drag.targetDrawingId];
      if (!drawing) return;
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      const remaining = drawing.strokes.filter(
        (s) => !hitTestStroke(s, localPt, toolSettings.eraserSize)
      );
      if (remaining.length !== drawing.strokes.length) {
        onCommitDrawingStrokes(drag.targetLayerId, drag.targetDrawingId, remaining);
      }
      return;
    }

    if (drag.kind === 'draw' && drag.targetLayerId && drag.currentStroke) {
      const localPt = stageToLayerLocal(stagePt, drag.targetLayerId);
      const pressure = e.pointerType === 'pen' ? Math.max(0.2, e.pressure || 0.7) : 0.75;
      const s = drag.currentStroke;

      if (s.type === 'line' || s.type === 'rect' || s.type === 'ellipse') {
        const next: VectorStroke = {
          ...s,
          points: [s.points[0], { x: localPt.x, y: localPt.y, pressure }],
        };
        drag.currentStroke = next;
        setDraftStroke(next);
      } else {
        // Apply Harmony Stabilizer smoothing
        const stab = Math.min(0.88, toolSettings.stabilizer / 100);
        const prev = drag.lastPt ?? localPt;
        const sx = prev.x * stab + localPt.x * (1 - stab);
        const sy = prev.y * stab + localPt.y * (1 - stab);
        if (Math.hypot(sx - prev.x, sy - prev.y) < 2.2) return;
        const nextPt: VectorPoint = { x: sx, y: sy, pressure };
        drag.lastPt = nextPt;
        const next: VectorStroke = { ...s, points: [...s.points, nextPt] };
        drag.currentStroke = next;
        setDraftStroke(next);
      }
    }
  };

  // Pointer Up
  const handlePointerUp = () => {
    const drag = dragRef.current;

    if (drag.kind === 'draw' && drag.targetLayerId && drag.targetDrawingId && drag.currentStroke) {
      const layer = project.layers.find((l) => l.id === drag.targetLayerId);
      const drawing = layer?.drawings?.[drag.targetDrawingId];
      const existing = drawing?.strokes ?? [];
      const stroke = drag.currentStroke;

      // Auto-close brush/pencil stroke if end point is close to start point (helpful for Fill!)
      let finalStroke = stroke;
      if ((stroke.type === 'brush' || stroke.type === 'pencil') && stroke.points.length > 6) {
        const first = stroke.points[0];
        const last = stroke.points[stroke.points.length - 1];
        if (Math.hypot(first.x - last.x, first.y - last.y) < 18) {
          finalStroke = { ...stroke, closed: true };
        }
      }
      onCommitDrawingStrokes(drag.targetLayerId, drag.targetDrawingId, [...existing, finalStroke]);
      setDraftStroke(null);
    }

    if (drag.kind === 'bone_rig' && drag.targetLayerId && draftBone) {
      const dx = draftBone.x2 - draftBone.x1;
      const dy = draftBone.y2 - draftBone.y1;
      const len = Math.hypot(dx, dy);
      if (len >= 16) {
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        onAddGameBone(drag.targetLayerId, Math.round(draftBone.x1), Math.round(draftBone.y1), Math.round(angleDeg), Math.round(len));
      }
      setDraftBone(null);
    }

    if (
      (drag.kind === 'transform_move' ||
        drag.kind === 'transform_rot' ||
        drag.kind === 'transform_scale') &&
      drag.targetLayerId
    ) {
      // Commit final state to undo history
      const l = project.layers.find((x) => x.id === drag.targetLayerId);
      if (l) {
        const t = evaluateLayerTransform(l, currentFrame, toolSettings.steppedPreview);
        onUpdateLayerTransform(drag.targetLayerId, t, true);
      }
    }

    dragRef.current.kind = 'none';
  };

  const cursorClass =
    spaceDown || activeTool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'zoom'
        ? 'cursor-zoom-in'
        : activeTool === 'select' || activeTool === 'contour'
          ? 'cursor-default'
          : 'cursor-crosshair';

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#2b2b2e] overflow-hidden">
      {/* Main Interactive Stage */}
      <div ref={containerRef} className="flex-1 relative min-h-0 overflow-hidden">
        <canvas
          ref={canvasRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full block touch-none ${cursorClass}`}
        />

        {/* Quick Mode Hint Pill */}
        {activeTool === 'gamebone' && (
          <div className="absolute top-2 left-2 bg-[#1e1e22]/90 border border-[#84cc16]/60 rounded px-2.5 py-1 flex items-center gap-2 text-[11px] shadow-lg">
            <Bone className="w-3.5 h-3.5 text-[#a3e635]" />
            <span className="text-[#d6d6da]">Game Bone:</span>
            <button
              onClick={() => onChangeToolSettings({ boneEditMode: 'pose' })}
              className={`px-1.5 py-0.5 rounded ${
                toolSettings.boneEditMode === 'pose'
                  ? 'bg-[#65a30d] text-white font-semibold'
                  : 'bg-[#2c2c32] text-[#a1a1aa]'
              }`}
            >
              Pose (Anima)
            </button>
            <button
              onClick={() => onChangeToolSettings({ boneEditMode: 'rig' })}
              className={`px-1.5 py-0.5 rounded ${
                toolSettings.boneEditMode === 'rig'
                  ? 'bg-[#7c3aed] text-white font-semibold'
                  : 'bg-[#2c2c32] text-[#a1a1aa]'
              }`}
            >
              Rig (Aggiungi Osso)
            </button>
          </div>
        )}
      </div>

      {/* Authentic Harmony Bottom Viewport Status Bar (Manual p.1!) */}
      <div className="h-6 bg-[#242428] border-t border-[#161618] px-2 flex items-center justify-between text-[11px] text-[#a6a6b0] shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() =>
              onChangeToolSettings({ showFieldChart: !toolSettings.showFieldChart })
            }
            title="Mostra/Nascondi Field Chart (Griglia 12 campi + Origine 0,0)"
            className={`p-1 rounded ${
              toolSettings.showFieldChart
                ? 'bg-[#2d82c7] text-white'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Grid className="w-3 h-3" />
          </button>
          <button
            onClick={() =>
              onChangeToolSettings({ showCameraMask: !toolSettings.showCameraMask })
            }
            title="Camera Mask (oscura l'area fuori inquadratura)"
            className={`p-1 rounded ${
              toolSettings.showCameraMask
                ? 'bg-[#2d82c7] text-white'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Frame className="w-3 h-3" />
          </button>
          <button
            onClick={() =>
              onChangeToolSettings({ lightTable: !toolSettings.lightTable })
            }
            title="Light Table (tavolo luminoso in Drawing View)"
            className={`p-1 rounded ${
              toolSettings.lightTable
                ? 'bg-[#c98b18] text-black'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Lightbulb className="w-3 h-3" />
          </button>
          <button
            onClick={() =>
              onChangeToolSettings({ onionSkinEnabled: !toolSettings.onionSkinEnabled })
            }
            title="Onion Skin (Rosso = Prec., Verde = Succ.)"
            className={`p-1 rounded ${
              toolSettings.onionSkinEnabled
                ? 'bg-[#2d82c7] text-white'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Layers className="w-3 h-3" />
          </button>
          <button
            onClick={() =>
              onChangeToolSettings({ showPivots: !toolSettings.showPivots })
            }
            title="Mostra Pivot del livello selezionato"
            className={`p-1 rounded ${
              toolSettings.showPivots
                ? 'bg-[#2d82c7] text-white'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Crosshair className="w-3 h-3" />
          </button>
          <button
            onClick={() =>
              onChangeToolSettings({ showBones: !toolSettings.showBones })
            }
            title="Mostra scheletro Game Bones"
            className={`p-1 rounded ${
              toolSettings.showBones
                ? 'bg-[#65a30d] text-white'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Bone className="w-3 h-3" />
          </button>
          <button
            onClick={() =>
              onChangeToolSettings({ showAnchors: !toolSettings.showAnchors })
            }
            title="Mostra Anchors (punti di aggancio rossi)"
            className={`p-1 rounded ${
              toolSettings.showAnchors
                ? 'bg-[#991b1b] text-white'
                : 'hover:bg-[#38383f]'
            }`}
          >
            <Anchor className="w-3 h-3" />
          </button>

          <div className="h-3.5 w-px bg-[#44444a] mx-1" />

          <select
            value={Math.round(zoom * 100)}
            onChange={(e) => setZoom(Number(e.target.value) / 100)}
            className="bg-[#1d1d20] border border-[#3a3a40] rounded px-1 py-0 text-[10px] text-[#d6d6da]"
          >
            {[25, 50, 62, 75, 100, 150, 200, 300].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
            {![25, 50, 62, 75, 100, 150, 200, 300].includes(Math.round(zoom * 100)) && (
              <option value={Math.round(zoom * 100)}>{Math.round(zoom * 100)}%</option>
            )}
          </select>
          <button
            onClick={fitToView}
            title="Reset View / Adatta allo schermo"
            className="p-1 rounded hover:bg-[#38383f]"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-[10px] font-mono">
          <span className="text-[#93939b]">sRGB</span>
          <span className="text-[#49a4ec] uppercase">{activeTool}</span>
          <span>Fr {currentFrame}</span>
          <span>
            {cursorStage.x.toFixed(0)}, {cursorStage.y.toFixed(0)}
          </span>
        </div>
      </div>
    </div>
  );
};
