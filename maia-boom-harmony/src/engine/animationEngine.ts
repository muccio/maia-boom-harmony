import {
  BonePoseEntry,
  ColorPot,
  DEFAULT_TRANSFORM,
  Drawing,
  EasingType,
  GameBone,
  HarmonyProject,
  Keyframe,
  Layer,
  Palette,
  Transform2D,
  VectorPoint,
  VectorStroke,
} from '../types/harmony';

// 2D affine matrix: [a, b, c, d, e, f]
// x' = a*x + c*y + e
// y' = b*x + d*y + f
export type Mat2D = [number, number, number, number, number, number];

export const IDENTITY_MAT: Mat2D = [1, 0, 0, 1, 0, 0];

export function multiplyMat(m1: Mat2D, m2: Mat2D): Mat2D {
  const [a1, b1, c1, d1, e1, f1] = m1;
  const [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export function invertMat(m: Mat2D): Mat2D {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-8) return [...IDENTITY_MAT];
  const invDet = 1 / det;
  return [
    d * invDet,
    -b * invDet,
    -c * invDet,
    a * invDet,
    (c * f - d * e) * invDet,
    (b * e - a * f) * invDet,
  ];
}

export function applyMat(m: Mat2D, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

export function makeTransformMatrix(t: Transform2D, pivot: { x: number; y: number }): Mat2D {
  const rad = (t.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const skewTan = Math.tan((t.skewX * Math.PI) / 180);

  // T(x + px, y + py) * R(rot) * Skew(skewX) * S(sx, sy) * T(-px, -py)
  const translateTo: Mat2D = [1, 0, 0, 1, t.x + pivot.x, t.y + pivot.y];
  const rotMat: Mat2D = [cos, sin, -sin, cos, 0, 0];
  const skewMat: Mat2D = [1, 0, skewTan, 1, 0, 0];
  const scaleMat: Mat2D = [t.scaleX, 0, 0, t.scaleY, 0, 0];
  const translateBack: Mat2D = [1, 0, 0, 1, -pivot.x, -pivot.y];

  return multiplyMat(
    multiplyMat(multiplyMat(multiplyMat(translateTo, rotMat), skewMat), scaleMat),
    translateBack
  );
}

function applyEasing(u: number, easing: EasingType): number {
  const t = Math.max(0, Math.min(1, u));
  switch (easing) {
    case 'constant':
      return 0;
    case 'ease-in':
      return t * t;
    case 'ease-out':
      return 1 - (1 - t) * (1 - t);
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'linear':
    default:
      return t;
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function evaluateLayerTransform(
  layer: Layer,
  frame: number,
  stepped = false
): Transform2D {
  const kfs = layer.keyframes;
  if (!kfs || kfs.length === 0) return { ...DEFAULT_TRANSFORM };

  const evalFrame = stepped ? Math.floor(frame) : frame;
  const sorted = [...kfs].sort((a, b) => a.frame - b.frame);

  if (evalFrame <= sorted[0].frame) return { ...sorted[0].transform };
  if (evalFrame >= sorted[sorted.length - 1].frame) {
    return { ...sorted[sorted.length - 1].transform };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k1 = sorted[i];
    const k2 = sorted[i + 1];
    if (evalFrame >= k1.frame && evalFrame <= k2.frame) {
      if (k1.frame === k2.frame) return { ...k1.transform };
      if (k1.easing === 'constant') return { ...k1.transform };
      const rawT = (evalFrame - k1.frame) / (k2.frame - k1.frame);
      const t = applyEasing(rawT, k1.easing);
      return {
        x: lerp(k1.transform.x, k2.transform.x, t),
        y: lerp(k1.transform.y, k2.transform.y, t),
        z: lerp(k1.transform.z, k2.transform.z, t),
        rotation: lerp(k1.transform.rotation, k2.transform.rotation, t),
        scaleX: lerp(k1.transform.scaleX, k2.transform.scaleX, t),
        scaleY: lerp(k1.transform.scaleY, k2.transform.scaleY, t),
        skewX: lerp(k1.transform.skewX, k2.transform.skewX, t),
        opacity: lerp(k1.transform.opacity, k2.transform.opacity, t),
      };
    }
  }
  return { ...DEFAULT_TRANSFORM };
}

export function evaluateBonePose(
  layer: Layer,
  frame: number,
  stepped = false
): Record<string, BonePoseEntry> {
  const kfs = layer.keyframes;
  if (!kfs || kfs.length === 0) return {};
  const evalFrame = stepped ? Math.floor(frame) : frame;
  const sorted = [...kfs].sort((a, b) => a.frame - b.frame);

  if (evalFrame <= sorted[0].frame) return { ...(sorted[0].bonePose ?? {}) };
  if (evalFrame >= sorted[sorted.length - 1].frame) {
    return { ...(sorted[sorted.length - 1].bonePose ?? {}) };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k1 = sorted[i];
    const k2 = sorted[i + 1];
    if (evalFrame >= k1.frame && evalFrame <= k2.frame) {
      const p1 = k1.bonePose ?? {};
      const p2 = k2.bonePose ?? {};
      if (k1.easing === 'constant' || k1.frame === k2.frame) return { ...p1 };
      const t = applyEasing((evalFrame - k1.frame) / (k2.frame - k1.frame), k1.easing);
      const allIds = new Set([...Object.keys(p1), ...Object.keys(p2)]);
      const out: Record<string, BonePoseEntry> = {};
      for (const id of allIds) {
        const a1 = p1[id]?.angle ?? 0;
        const a2 = p2[id]?.angle ?? 0;
        const l1 = p1[id]?.lengthScale ?? 1;
        const l2 = p2[id]?.lengthScale ?? 1;
        out[id] = {
          angle: lerp(a1, a2, t),
          lengthScale: lerp(l1, l2, t),
        };
      }
      return out;
    }
  }
  return {};
}

export interface EvaluatedBone {
  bone: GameBone;
  restStart: { x: number; y: number };
  restEnd: { x: number; y: number };
  restWorldAngle: number; // radians
  poseStart: { x: number; y: number };
  poseEnd: { x: number; y: number };
  poseWorldAngle: number; // radians
}

export function evaluateGameBones(
  layer: Layer,
  frame: number,
  stepped = false
): EvaluatedBone[] {
  const bones = layer.bones ?? [];
  if (bones.length === 0) return [];
  const pose = evaluateBonePose(layer, frame, stepped);
  const byId = new Map<string, EvaluatedBone>();
  const result: EvaluatedBone[] = [];

  for (const b of bones) {
    const parent = b.parentBoneId ? byId.get(b.parentBoneId) : undefined;
    const restStart = parent ? { ...parent.restEnd } : { x: b.restX, y: b.restY };
    const restWorldAngle = (parent ? parent.restWorldAngle : 0) + (b.restAngle * Math.PI) / 180;
    const restEnd = {
      x: restStart.x + Math.cos(restWorldAngle) * b.length,
      y: restStart.y + Math.sin(restWorldAngle) * b.length,
    };

    const deltaAngleRad = ((pose[b.id]?.angle ?? 0) * Math.PI) / 180;
    const lenScale = pose[b.id]?.lengthScale ?? 1;
    const poseStart = parent ? { ...parent.poseEnd } : { x: b.restX, y: b.restY };
    const poseWorldAngle = (parent ? parent.poseWorldAngle : 0) + (b.restAngle * Math.PI) / 180 + deltaAngleRad;
    const poseEnd = {
      x: poseStart.x + Math.cos(poseWorldAngle) * (b.length * lenScale),
      y: poseStart.y + Math.sin(poseWorldAngle) * (b.length * lenScale),
    };

    const eb: EvaluatedBone = {
      bone: b,
      restStart,
      restEnd,
      restWorldAngle,
      poseStart,
      poseEnd,
      poseWorldAngle,
    };
    byId.set(b.id, eb);
    result.push(eb);
  }
  return result;
}

// Linear Blend Skinning (LBS) matching Harmony Game Bone SDK (manual p.11)
export function deformPointWithBones(
  pt: VectorPoint,
  bones: EvaluatedBone[]
): VectorPoint {
  if (bones.length === 0) return pt;
  let totalW = 0;
  let outX = 0;
  let outY = 0;

  for (const eb of bones) {
    const dx = eb.restEnd.x - eb.restStart.x;
    const dy = eb.restEnd.y - eb.restStart.y;
    const lenSq = dx * dx + dy * dy || 1;
    let proj = ((pt.x - eb.restStart.x) * dx + (pt.y - eb.restStart.y) * dy) / lenSq;
    proj = Math.max(0, Math.min(1, proj));
    const closestX = eb.restStart.x + proj * dx;
    const closestY = eb.restStart.y + proj * dy;
    const dist = Math.hypot(pt.x - closestX, pt.y - closestY);
    const radius = Math.max(20, eb.bone.radius || 70);
    const w = 1 / (Math.pow(dist / radius, 2.4) + 0.05);

    // Transform point from rest bone space into pose bone space
    const relX = pt.x - eb.restStart.x;
    const relY = pt.y - eb.restStart.y;
    const cosR = Math.cos(-eb.restWorldAngle);
    const sinR = Math.sin(-eb.restWorldAngle);
    const localX = relX * cosR - relY * sinR;
    const localY = relX * sinR + relY * cosR;

    const cosP = Math.cos(eb.poseWorldAngle);
    const sinP = Math.sin(eb.poseWorldAngle);
    const px = eb.poseStart.x + localX * cosP - localY * sinP;
    const py = eb.poseStart.y + localX * sinP + localY * cosP;

    outX += px * w;
    outY += py * w;
    totalW += w;
  }

  if (totalW <= 1e-6) return pt;
  return {
    x: outX / totalW,
    y: outY / totalW,
    pressure: pt.pressure,
  };
}

export interface EvaluatedLayerWorld {
  matrix: Mat2D;
  z: number;
  opacity: number;
  visible: boolean;
  localTransform: Transform2D;
  ancestorBones: EvaluatedBone[];
}

export function getLayerChain(layerId: string, layers: Layer[]): Layer[] {
  const byId = new Map(layers.map((l) => [l.id, l]));
  const chain: Layer[] = [];
  const visited = new Set<string>();
  let curr = byId.get(layerId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return chain;
}

export function computeLayerWorld(
  layerId: string,
  layers: Layer[],
  frame: number,
  stepped = false
): EvaluatedLayerWorld {
  const chain = getLayerChain(layerId, layers);
  let mat: Mat2D = [...IDENTITY_MAT];
  let z = 0;
  let opacity = 1;
  let visible = true;
  let localTransform: Transform2D = { ...DEFAULT_TRANSFORM };
  let ancestorBones: EvaluatedBone[] = [];

  for (const node of chain) {
    if (!node.visible) visible = false;
    const t = evaluateLayerTransform(node, frame, stepped);
    if (node.id === layerId) {
      localTransform = t;
    }
    const localMat = makeTransformMatrix(t, node.pivot);
    mat = multiplyMat(mat, localMat);
    z += t.z;
    opacity *= t.opacity;

    if (node.type === 'gamebone' && node.id !== layerId) {
      ancestorBones = evaluateGameBones(node, frame, stepped);
    }
  }

  return { matrix: mat, z, opacity, visible, localTransform, ancestorBones };
}

export function getExposedDrawingId(layer: Layer, frame: number): string | null {
  if (layer.type !== 'drawing' || !layer.exposure) return null;
  const f = Math.max(1, Math.floor(frame));
  if (f in layer.exposure) {
    const val = layer.exposure[f];
    return val === '' ? null : val;
  }
  // Hold previous exposure
  const frames = Object.keys(layer.exposure)
    .map(Number)
    .filter((k) => k <= f)
    .sort((a, b) => b - a);
  if (frames.length === 0) return null;
  const val = layer.exposure[frames[0]];
  return val === '' ? null : val;
}

export function getExposedDrawing(layer: Layer, frame: number): Drawing | null {
  const id = getExposedDrawingId(layer, frame);
  if (!id || !layer.drawings) return null;
  return layer.drawings[id] ?? null;
}

export function resolveColorPot(
  colorId: string | undefined,
  palettes: Palette[],
  activePaletteId: string
): ColorPot | null {
  if (!colorId) return null;
  const active = palettes.find((p) => p.id === activePaletteId) ?? palettes[0];
  if (active) {
    const found = active.colors.find((c) => c.id === colorId);
    if (found) return found;
  }
  for (const p of palettes) {
    const found = p.colors.find((c) => c.id === colorId);
    if (found) return found;
  }
  return null;
}

export function hexToRgba(hex: string, alpha = 1): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: VectorStroke,
  palettes: Palette[],
  activePaletteId: string,
  bones: EvaluatedBone[] = [],
  tintOverride?: string,
  selected = false
) {
  const pts =
    bones.length > 0
      ? stroke.points.map((p) => deformPointWithBones(p, bones))
      : stroke.points;
  if (pts.length === 0 && stroke.type !== 'text') return;

  const strokePot = resolveColorPot(stroke.strokeColorId, palettes, activePaletteId);
  const fillPot = resolveColorPot(stroke.fillColorId, palettes, activePaletteId);

  const getFillStyle = (): string | CanvasGradient | null => {
    if (!fillPot) return null;
    if (tintOverride) return tintOverride;
    if (fillPot.type === 'gradient' && fillPot.gradientEnd && pts.length > 0) {
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const grad = ctx.createLinearGradient(minX, minY, maxX, maxY);
      grad.addColorStop(0, hexToRgba(fillPot.color, fillPot.alpha));
      grad.addColorStop(1, hexToRgba(fillPot.gradientEnd, fillPot.alpha));
      return grad;
    }
    return hexToRgba(fillPot.color, fillPot.alpha);
  };

  const getStrokeStyle = (): string | null => {
    if (!strokePot) return null;
    if (tintOverride) return tintOverride;
    return hexToRgba(strokePot.color, strokePot.alpha);
  };

  ctx.save();
  if (stroke.opacity !== undefined && stroke.opacity < 1) {
    ctx.globalAlpha *= stroke.opacity;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.type === 'text' && stroke.text) {
    const p = pts[0] ?? { x: 0, y: 0 };
    ctx.font = `bold ${stroke.fontSize ?? 32}px sans-serif`;
    const color = getFillStyle() ?? getStrokeStyle() ?? '#111111';
    ctx.fillStyle = color;
    ctx.fillText(stroke.text, p.x, p.y);
    ctx.restore();
    return;
  }

  if (stroke.type === 'rect' && pts.length >= 2) {
    const p0 = pts[0];
    const p1 = pts[pts.length - 1];
    const x = Math.min(p0.x, p1.x);
    const y = Math.min(p0.y, p1.y);
    const w = Math.abs(p1.x - p0.x);
    const h = Math.abs(p1.y - p0.y);
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    const fill = getFillStyle();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const sc = getStrokeStyle();
    if (sc && stroke.strokeWidth > 0) {
      ctx.strokeStyle = sc;
      ctx.lineWidth = stroke.strokeWidth;
      ctx.stroke();
    }
  } else if (stroke.type === 'ellipse' && pts.length >= 2) {
    const p0 = pts[0];
    const p1 = pts[pts.length - 1];
    const cx = (p0.x + p1.x) / 2;
    const cy = (p0.y + p1.y) / 2;
    const rx = Math.abs(p1.x - p0.x) / 2;
    const ry = Math.abs(p1.y - p0.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    const fill = getFillStyle();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const sc = getStrokeStyle();
    if (sc && stroke.strokeWidth > 0) {
      ctx.strokeStyle = sc;
      ctx.lineWidth = stroke.strokeWidth;
      ctx.stroke();
    }
  } else {
    // Polyline / smooth quadratic path (brush, pencil, line, fill)
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
    } else if (pts.length === 2 || stroke.type === 'line') {
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    }
    if (stroke.closed || stroke.type === 'fill') {
      ctx.closePath();
    }
    const fill = getFillStyle();
    if (fill && (stroke.closed || stroke.type === 'fill' || stroke.fillColorId)) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const sc = getStrokeStyle();
    if (sc && stroke.strokeWidth > 0) {
      ctx.strokeStyle = sc;
      // Subtle pressure modulation for brush strokes
      const avgP =
        stroke.type === 'brush'
          ? pts.reduce((acc, p) => acc + (p.pressure ?? 0.7), 0) / pts.length
          : 1;
      ctx.lineWidth = stroke.strokeWidth * (stroke.type === 'brush' ? 0.6 + avgP * 0.7 : 1);
      ctx.stroke();
    }
  }

  // Highlight selected stroke
  if (selected) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

export function getDrawingBounds(
  drawing: Drawing,
  bones: EvaluatedBone[] = []
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let found = false;
  for (const s of drawing.strokes) {
    const pad = (s.strokeWidth || 2) / 2 + 2;
    for (const rawP of s.points) {
      const p = bones.length > 0 ? deformPointWithBones(rawP, bones) : rawP;
      minX = Math.min(minX, p.x - pad);
      minY = Math.min(minY, p.y - pad);
      maxX = Math.max(maxX, p.x + pad);
      maxY = Math.max(maxY, p.y + pad);
      found = true;
    }
  }
  if (!found) return null;
  return { minX, minY, maxX, maxY };
}

export interface RenderOptions {
  frame: number;
  paletteId?: string;
  viewMode?: 'camera' | 'drawing';
  selectedLayerId?: string | null;
  selectedStrokeIds?: string[];
  lightTable?: boolean;
  onionSkin?: {
    enabled: boolean;
    prev: number;
    next: number;
  };
  stepped?: boolean;
  tintColor?: string | null; // Multiply tint for Harmony Previewer
  backgroundColor?: string | null; // override background
  onlyLayerIds?: Set<string>;
}

// Reusable scratch canvases for Cutter compositing
let cutterScratchA: HTMLCanvasElement | null = null;
let cutterScratchB: HTMLCanvasElement | null = null;

function ensureScratch(w: number, h: number) {
  if (!cutterScratchA) cutterScratchA = document.createElement('canvas');
  if (!cutterScratchB) cutterScratchB = document.createElement('canvas');
  if (cutterScratchA.width !== w || cutterScratchA.height !== h) {
    cutterScratchA.width = w;
    cutterScratchA.height = h;
  }
  if (cutterScratchB.width !== w || cutterScratchB.height !== h) {
    cutterScratchB.width = w;
    cutterScratchB.height = h;
  }
  return { a: cutterScratchA, b: cutterScratchB };
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  project: HarmonyProject,
  options: RenderOptions
) {
  const { width, height, cameraType } = project.settings;
  const paletteId = options.paletteId ?? project.activePaletteId;
  const viewMode = options.viewMode ?? 'camera';
  const bg = options.backgroundColor !== undefined ? options.backgroundColor : project.settings.backgroundColor;

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (bg && bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }

  // Center of Harmony scene is (0, 0) — manual p.10!
  const renderPass = (
    frameNum: number,
    tintOverride?: string,
    alphaMul = 1,
    onionOnly = false
  ) => {
    const drawingLayers = project.layers.filter((l) => l.type === 'drawing');
    const cutters = project.layers.filter((l) => l.type === 'cutter' && l.visible);

    // Map targetLayerId -> cutter (single cutter per sprite per manual p.12!)
    const cutterByTarget = new Map<string, Layer>();
    for (const c of cutters) {
      if (c.targetLayerId && c.matteLayerId) {
        cutterByTarget.set(c.targetLayerId, c);
      }
    }

    // Collect renderable items with world transform and z-depth
    const items = drawingLayers
      .filter((l) => {
        if (options.onlyLayerIds && !options.onlyLayerIds.has(l.id)) return false;
        if (onionOnly && !l.onionSkin) return false;
        if (viewMode === 'drawing' && !options.lightTable && l.id !== options.selectedLayerId) {
          return false;
        }
        return true;
      })
      .map((layer) => {
        const world = computeLayerWorld(layer.id, project.layers, frameNum, options.stepped);
        return { layer, world };
      })
      .filter(({ world }) => world.visible && world.opacity > 0.001);

    // Sort back-to-front by world Z then layer order (higher order = lower in timeline = further back)
    items.sort((a, b) => {
      if (Math.abs(a.world.z - b.world.z) > 1e-4) return a.world.z - b.world.z;
      return b.layer.order - a.layer.order;
    });

    for (const { layer, world } of items) {
      const drawing = getExposedDrawing(layer, frameNum);
      if (!drawing || drawing.strokes.length === 0) continue;

      const isDimmedLightTable =
        viewMode === 'drawing' && options.lightTable && layer.id !== options.selectedLayerId;
      const layerAlpha = world.opacity * alphaMul * (isDimmedLightTable ? 0.25 : 1);

      // Perspective camera Z scaling vs Orthographic (manual p.14!)
      const perspScale =
        cameraType === 'perspective'
          ? Math.max(0.25, 1 / (1 - world.z * 0.06))
          : 1;

      const cutter = !onionOnly ? cutterByTarget.get(layer.id) : undefined;
      const matteLayer = cutter?.matteLayerId
        ? project.layers.find((l) => l.id === cutter.matteLayerId)
        : undefined;

      if (cutter && matteLayer) {
        const matteWorld = computeLayerWorld(matteLayer.id, project.layers, frameNum, options.stepped);
        const matteDrawing = getExposedDrawing(matteLayer, frameNum);
        if (matteDrawing && matteWorld.visible) {
          const { a, b } = ensureScratch(width, height);
          const ctxA = a.getContext('2d')!;
          const ctxB = b.getContext('2d')!;
          ctxA.clearRect(0, 0, width, height);
          ctxB.clearRect(0, 0, width, height);

          // Render target drawing into A
          ctxA.save();
          ctxA.translate(width / 2, height / 2);
          ctxA.scale(perspScale, perspScale);
          ctxA.transform(...world.matrix);
          for (const s of drawing.strokes) {
            drawStroke(
              ctxA,
              s,
              project.palettes,
              paletteId,
              world.ancestorBones,
              tintOverride,
              !onionOnly &&
                layer.id === options.selectedLayerId &&
                (options.selectedStrokeIds?.includes(s.id) ?? false)
            );
          }
          ctxA.restore();

          // Render matte drawing into B
          ctxB.save();
          ctxB.translate(width / 2, height / 2);
          const mattePersp =
            cameraType === 'perspective' ? Math.max(0.25, 1 / (1 - matteWorld.z * 0.06)) : 1;
          ctxB.scale(mattePersp, mattePersp);
          ctxB.transform(...matteWorld.matrix);
          for (const s of matteDrawing.strokes) {
            drawStroke(ctxB, s, project.palettes, paletteId, matteWorld.ancestorBones, '#ffffff');
          }
          ctxB.restore();

          // Apply cutter (destination-in for normal cutter, destination-out for inverted cutter)
          ctxA.save();
          ctxA.globalCompositeOperation = cutter.invertedCutter ? 'destination-out' : 'destination-in';
          ctxA.drawImage(b, 0, 0);
          ctxA.restore();

          ctx.save();
          ctx.globalAlpha = layerAlpha;
          ctx.drawImage(a, 0, 0);
          ctx.restore();
          continue;
        }
      }

      ctx.save();
      ctx.globalAlpha = layerAlpha;
      ctx.translate(width / 2, height / 2);
      if (viewMode === 'camera') {
        ctx.scale(perspScale, perspScale);
        ctx.transform(...world.matrix);
      }
      for (const s of drawing.strokes) {
        const isSel =
          !onionOnly &&
          layer.id === options.selectedLayerId &&
          (options.selectedStrokeIds?.includes(s.id) ?? false);
        drawStroke(
          ctx,
          s,
          project.palettes,
          paletteId,
          viewMode === 'camera' ? world.ancestorBones : [],
          tintOverride,
          isSel
        );
      }
      ctx.restore();
    }
  };

  // Onion Skin previous & next frames (Harmony classic Red=Prev, Green=Next)
  if (options.onionSkin?.enabled) {
    const fInt = Math.floor(options.frame);
    for (let d = options.onionSkin.prev; d >= 1; d--) {
      const f = fInt - d;
      if (f >= 1) {
        const fade = 0.34 / d;
        renderPass(f, '#ef4444', fade, true);
      }
    }
    for (let d = options.onionSkin.next; d >= 1; d--) {
      const f = fInt + d;
      if (f <= project.settings.totalFrames) {
        const fade = 0.34 / d;
        renderPass(f, '#22c55e', fade, true);
      }
    }
  }

  // Main current frame
  renderPass(options.frame, undefined, 1, false);

  // Optional Harmony Previewer multiply tint
  if (options.tintColor && options.tintColor !== '#ffffff') {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = options.tintColor;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  ctx.restore();
}
