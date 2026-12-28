import JSZip from 'jszip';
import {
  ExportConfig,
  HarmonyProject,
  Layer,
  SpriteResolution,
} from '../types/harmony';
import {
  computeLayerWorld,
  drawStroke,
  evaluateLayerTransform,
  getDrawingBounds,
  getExposedDrawingId,
  renderFrameToCanvas,
} from './animationEngine';

export interface PackedSpriteEntry {
  name: string;
  layerId: string;
  drawingId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  offsetX: number;
  offsetY: number;
}

export interface PackedSheetResult {
  canvas: HTMLCanvasElement;
  entries: PackedSpriteEntry[];
  width: number;
  height: number;
}

function nextPow2(v: number): number {
  let p = 64;
  while (p < v && p < 4096) p *= 2;
  return p;
}

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Collect exposed unique drawings (Manual p.13: "Only drawings which are exposed in the scene will be exported")
// and analyze bake_ groups (Manual p.4 & p.17: unique frames inside bake_ groups export as sprites)
export function packProjectSpriteSheet(
  project: HarmonyProject,
  paletteId: string,
  resolution: SpriteResolution,
  config: ExportConfig
): PackedSheetResult {
  const scale = Math.min(
    resolution.width / project.settings.width,
    resolution.height / project.settings.height
  );
  const pad = Math.max(1, config.padding);

  interface RawPiece {
    name: string;
    layerId: string;
    drawingId: string;
    canvas: HTMLCanvasElement;
    offsetX: number;
    offsetY: number;
  }

  const pieces: RawPiece[] = [];
  const startF = project.settings.startFrame;
  const stopF = project.settings.stopFrame;

  // Identify bake_ groups and their descendant drawing IDs
  const bakeGroups = project.layers.filter(
    (l) => l.type === 'bake_group' || l.name.startsWith('bake_')
  );
  const bakedLayerIds = new Set<string>();

  const getDescendants = (rootId: string): Layer[] => {
    const out: Layer[] = [];
    const stack = [rootId];
    while (stack.length > 0) {
      const id = stack.pop()!;
      for (const l of project.layers) {
        if (l.parentId === id) {
          out.push(l);
          stack.push(l.id);
        }
      }
    }
    return out;
  };

  for (const bg of bakeGroups) {
    if (!bg.visible) continue;
    const desc = getDescendants(bg.id);
    const drawIds = new Set(desc.filter((d) => d.type === 'drawing').map((d) => d.id));
    if (drawIds.size === 0) continue;
    drawIds.forEach((id) => bakedLayerIds.add(id));

    // Sample unique frames inside bake_ group (deduplicate by hash of transform+exposure)
    const seenSignatures = new Set<string>();
    for (let f = startF; f <= stopF; f++) {
      const sigParts: string[] = [];
      for (const d of desc) {
        const t = evaluateLayerTransform(d, f);
        const exp = d.type === 'drawing' ? getExposedDrawingId(d, f) : '';
        sigParts.push(`${d.id}:${exp}:${t.x.toFixed(1)},${t.y.toFixed(1)},${t.rotation.toFixed(1)}`);
        if (d.type === 'gamebone' && d.keyframes.length > 0) {
          sigParts.push(`f${f}`);
        }
      }
      const sig = sigParts.join('|');
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);

      const full = document.createElement('canvas');
      full.width = Math.max(16, Math.round(project.settings.width * scale));
      full.height = Math.max(16, Math.round(project.settings.height * scale));
      const fctx = full.getContext('2d')!;
      fctx.save();
      fctx.scale(scale, scale);
      renderFrameToCanvas(fctx, project, {
        frame: f,
        paletteId,
        backgroundColor: 'transparent',
        onlyLayerIds: drawIds,
      });
      fctx.restore();

      // Crop tight alpha bounding box
      const cropped = cropTransparentCanvas(full);
      if (cropped) {
        pieces.push({
          name: `${bg.name}_f${f}`,
          layerId: bg.id,
          drawingId: `bake_${f}`,
          canvas: cropped.canvas,
          offsetX: cropped.offsetX - full.width / 2,
          offsetY: cropped.offsetY - full.height / 2,
        });
      }
    }
  }

  // Standard drawing layers not inside a bake_ group
  for (const layer of project.layers) {
    if (layer.type !== 'drawing' || !layer.visible || bakedLayerIds.has(layer.id)) continue;
    const exposedIds = new Set<string>();
    for (let f = startF; f <= stopF; f++) {
      const id = getExposedDrawingId(layer, f);
      if (id) exposedIds.add(id);
    }
    for (const drawingId of exposedIds) {
      const drawing = layer.drawings?.[drawingId];
      if (!drawing || drawing.strokes.length === 0) continue;
      const bounds = getDrawingBounds(drawing);
      if (!bounds) continue;

      const w = Math.max(8, Math.ceil((bounds.maxX - bounds.minX) * scale) + 4);
      const h = Math.max(8, Math.ceil((bounds.maxY - bounds.minY) * scale) + 4);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d')!;
      cctx.save();
      cctx.scale(scale, scale);
      cctx.translate(-bounds.minX + 2 / scale, -bounds.minY + 2 / scale);
      for (const s of drawing.strokes) {
        drawStroke(cctx, s, project.palettes, paletteId);
      }
      cctx.restore();

      pieces.push({
        name: `${layer.name}_${drawing.name}`,
        layerId: layer.id,
        drawingId,
        canvas: c,
        offsetX: bounds.minX * scale,
        offsetY: bounds.minY * scale,
      });
    }
  }

  // Sort tallest first for compact shelf packing
  pieces.sort((a, b) => b.canvas.height - a.canvas.height);

  const maxW = config.maxSheetWidth || 2048;
  let cursorX = pad;
  let cursorY = pad;
  let rowH = 0;
  let usedW = 64;
  let usedH = 64;

  const placed: Array<{ piece: RawPiece; x: number; y: number }> = [];

  for (const piece of pieces) {
    const pw = piece.canvas.width;
    const ph = piece.canvas.height;
    if (cursorX + pw + pad > maxW) {
      cursorX = pad;
      cursorY += rowH + pad;
      rowH = 0;
    }
    placed.push({ piece, x: cursorX, y: cursorY });
    cursorX += pw + pad;
    rowH = Math.max(rowH, ph);
    usedW = Math.max(usedW, cursorX);
    usedH = Math.max(usedH, cursorY + rowH + pad);
  }

  const sheetW = config.powerOfTwo ? nextPow2(usedW) : Math.max(64, usedW);
  const sheetH = config.powerOfTwo ? nextPow2(usedH) : Math.max(64, usedH);

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = sheetW;
  sheetCanvas.height = sheetH;
  const sctx = sheetCanvas.getContext('2d')!;
  sctx.clearRect(0, 0, sheetW, sheetH);

  const entries: PackedSpriteEntry[] = [];
  for (const item of placed) {
    sctx.drawImage(item.piece.canvas, item.x, item.y);
    entries.push({
      name: item.piece.name,
      layerId: item.piece.layerId,
      drawingId: item.piece.drawingId,
      x: item.x,
      y: item.y,
      w: item.piece.canvas.width,
      h: item.piece.canvas.height,
      offsetX: item.piece.offsetX,
      offsetY: item.piece.offsetY,
    });
  }

  return { canvas: sheetCanvas, entries, width: sheetW, height: sheetH };
}

function cropTransparentCanvas(
  source: HTMLCanvasElement
): { canvas: HTMLCanvasElement; offsetX: number; offsetY: number } | null {
  const ctx = source.getContext('2d')!;
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width,
    minY = height,
    maxX = -1,
    maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d')!.drawImage(source, minX, minY, cw, ch, 0, 0, cw, ch);
  return { canvas: out, offsetX: minX, offsetY: minY };
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Impossibile generare PNG'));
    }, 'image/png');
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function downloadBlob(blob: Blob, filename: string) {
  const wk = (window as unknown as { webkit?: { messageHandlers?: { saveFile?: { postMessage: (v: unknown) => void } } } }).webkit;
  if (wk?.messageHandlers?.saveFile) {
    const base64 = await blobToBase64(blob);
    wk.messageHandlers.saveFile.postMessage({ filename, base64 });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Export Harmony Gaming Package (.tbg or XML Folder ZIP — Manual p.4, 15, 16, 18, 25)
export async function exportHarmonyGamingPackage(
  project: HarmonyProject,
  config: ExportConfig
): Promise<{ filename: string; spriteCount: number; sheetCount: number }> {
  const zip = new JSZip();
  const assetName = (config.assetName || project.name).replace(/[^a-zA-Z0-9_-]/g, '_');

  const palettesToExport = project.palettes.filter(
    (p) => !p.isDuplicate && config.selectedPaletteIds.includes(p.id)
  );
  const finalPalettes = palettesToExport.length > 0 ? palettesToExport : [project.palettes[0]];
  const resolutions =
    config.resolutions.length > 0
      ? config.resolutions
      : [{ id: 'res_default', name: 'HD', width: project.settings.width, height: project.settings.height }];

  // 1. stage.xml (Clips from Scene Markers or full timeline)
  const clips =
    config.useSceneMarkers && project.markers.length > 0
      ? project.markers
      : [
          {
            id: 'clip_main',
            name: project.versionName || 'Default',
            startFrame: project.settings.startFrame,
            endFrame: project.settings.stopFrame,
            color: '#3b82f6',
          },
        ];

  const stageXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<stages name="${xmlEscape(assetName)}" fps="${project.settings.fps}" width="${project.settings.width}" height="${project.settings.height}" camera="${project.settings.cameraType}">`,
    ...clips.map(
      (c) =>
        `  <stage name="${xmlEscape(c.name)}" startFrame="${c.startFrame}" endFrame="${c.endFrame}" skeleton="${xmlEscape(assetName)}_skeleton" animation="${xmlEscape(c.name)}_anim"/>`
    ),
    `</stages>`,
  ].join('\n');
  zip.file('stage.xml', stageXml);

  // 2. skeleton.xml (Pegs, Drawings, Anchors, Cutters, Game Bones)
  const skeletonXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<skeletons>`,
    `  <skeleton name="${xmlEscape(assetName)}_skeleton">`,
    `    <nodes>`,
    ...project.layers.map((l) => {
      const attrs = [
        `id="${xmlEscape(l.id)}"`,
        `name="${xmlEscape(l.name)}"`,
        `type="${l.type}"`,
        l.parentId ? `parentId="${xmlEscape(l.parentId)}"` : '',
        `pivotX="${l.pivot.x.toFixed(2)}"`,
        `pivotY="${l.pivot.y.toFixed(2)}"`,
        l.isAnchor ? `anchor="true"` : '',
        l.skinGroup ? `skinGroup="${xmlEscape(l.skinGroup)}"` : '',
        l.type === 'cutter' ? `matteLayerId="${xmlEscape(l.matteLayerId ?? '')}" inverted="${Boolean(l.invertedCutter)}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      if (l.type === 'gamebone' && l.bones?.length) {
        return [
          `      <node ${attrs}>`,
          ...l.bones.map(
            (b) =>
              `        <gameBone id="${xmlEscape(b.id)}" name="${xmlEscape(b.name)}" parent="${xmlEscape(b.parentBoneId ?? '')}" restX="${b.restX}" restY="${b.restY}" restAngle="${b.restAngle}" length="${b.length}"/>`
          ),
          `      </node>`,
        ].join('\n');
      }
      return `      <node ${attrs}/>`;
    }),
    `    </nodes>`,
    `  </skeleton>`,
    `</skeletons>`,
  ].join('\n');
  zip.file('skeleton.xml', skeletonXml);

  // 3. drawingAnimation.xml (Per-clip keyframes & drawing exposure)
  const animXmlLines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<drawingAnimations>`,
  ];
  for (const clip of clips) {
    animXmlLines.push(
      `  <drawingAnimation name="${xmlEscape(clip.name)}_anim" fps="${project.settings.fps}" startFrame="${clip.startFrame}" endFrame="${clip.endFrame}">`
    );
    for (const l of project.layers) {
      if (l.type === 'audio') continue;
      animXmlLines.push(`    <layer id="${xmlEscape(l.id)}" name="${xmlEscape(l.name)}">`);
      for (let f = clip.startFrame; f <= clip.endFrame; f++) {
        const t = evaluateLayerTransform(l, f);
        const exp = l.type === 'drawing' ? getExposedDrawingId(l, f) ?? '' : '';
        const w = computeLayerWorld(l.id, project.layers, f);
        animXmlLines.push(
          `      <frame num="${f}" drawing="${xmlEscape(exp)}" x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" z="${w.z.toFixed(3)}" rot="${t.rotation.toFixed(2)}" sx="${t.scaleX.toFixed(3)}" sy="${t.scaleY.toFixed(3)}" skew="${t.skewX.toFixed(2)}" opacity="${t.opacity.toFixed(2)}"/>`
        );
      }
      animXmlLines.push(`    </layer>`);
    }
    animXmlLines.push(`  </drawingAnimation>`);
  }
  animXmlLines.push(`</drawingAnimations>`);
  zip.file('drawingAnimation.xml', animXmlLines.join('\n'));

  // 4. metadata.xml (Manual p.12: Scene & Node Metadata with game. prefix)
  const metaXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<metadata>`,
    `  <sceneMetadata>`,
    ...project.sceneMetadata.map(
      (m) => `    <entry name="${xmlEscape(m.key)}" value="${xmlEscape(m.value)}"/>`
    ),
    `  </sceneMetadata>`,
    `  <nodeMetadata>`,
    ...project.layers
      .filter((l) => l.metadata.length > 0)
      .flatMap((l) => [
        `    <node id="${xmlEscape(l.id)}" name="${xmlEscape(l.name)}">`,
        ...l.metadata.map(
          (m) => `      <entry name="${xmlEscape(m.key)}" value="${xmlEscape(m.value)}"/>`
        ),
        `    </node>`,
      ]),
    `  </nodeMetadata>`,
    `</metadata>`,
  ].join('\n');
  zip.file('metadata.xml', metaXml);

  // 5. Sprite sheets for each Resolution x Palette Variation!
  let totalSprites = 0;
  let sheetCount = 0;
  const spriteSheetXmlLines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<spriteSheets>`,
  ];

  for (const res of resolutions) {
    for (const pal of finalPalettes) {
      const packed = packProjectSpriteSheet(project, pal.id, res, config);
      const safeRes = res.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      const safePal = pal.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      const relPng = `spriteSheets/${safeRes}/${safePal}.png`;
      const blob = await canvasToBlob(packed.canvas);
      zip.file(relPng, blob);

      sheetCount++;
      totalSprites = Math.max(totalSprites, packed.entries.length);

      spriteSheetXmlLines.push(
        `  <spriteSheet resolution="${xmlEscape(res.name)}" palette="${xmlEscape(pal.name)}" filename="${xmlEscape(relPng)}" width="${packed.width}" height="${packed.height}">`
      );
      for (const e of packed.entries) {
        spriteSheetXmlLines.push(
          `    <sprite name="${xmlEscape(e.name)}" layerId="${xmlEscape(e.layerId)}" drawingId="${xmlEscape(e.drawingId)}" rect="${e.x},${e.y},${e.w},${e.h}" offsetX="${e.offsetX.toFixed(1)}" offsetY="${e.offsetY.toFixed(1)}"/>`
        );
      }
      spriteSheetXmlLines.push(`  </spriteSheet>`);
    }
  }
  spriteSheetXmlLines.push(`</spriteSheets>`);
  zip.file('spriteSheet.xml', spriteSheetXmlLines.join('\n'));

  const outBlob = await zip.generateAsync({ type: 'blob' });
  const filename = config.encodeAsTBG ? `${assetName}.tbg` : `${assetName}_XML_Harmony.zip`;
  await downloadBlob(outBlob, filename);
  return { filename, spriteCount: totalSprites, sheetCount };
}

// Export to EaselJS (Manual p.9 & p.17 — flattened frame-by-frame spritesheet + JSON!)
export async function exportEaselJS(
  project: HarmonyProject,
  scaleFactor = 0.5
): Promise<{ filename: string; frameCount: number }> {
  const startF = project.settings.startFrame;
  const stopF = project.settings.stopFrame;
  const frameCount = Math.max(1, stopF - startF + 1);
  const fw = Math.max(32, Math.round(project.settings.width * scaleFactor));
  const fh = Math.max(32, Math.round(project.settings.height * scaleFactor));
  const cols = Math.ceil(Math.sqrt(frameCount));
  const rows = Math.ceil(frameCount / cols);

  const sheet = document.createElement('canvas');
  sheet.width = cols * fw;
  sheet.height = rows * fh;
  const sctx = sheet.getContext('2d')!;

  const tmp = document.createElement('canvas');
  tmp.width = project.settings.width;
  tmp.height = project.settings.height;
  const tctx = tmp.getContext('2d')!;

  const framesArr: number[][] = [];
  for (let i = 0; i < frameCount; i++) {
    const f = startF + i;
    renderFrameToCanvas(tctx, project, {
      frame: f,
      backgroundColor: 'transparent',
    });
    const col = i % cols;
    const row = Math.floor(i / cols);
    sctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, col * fw, row * fh, fw, fh);
    framesArr.push([col * fw, row * fh, fw, fh, 0, Math.round(fw / 2), Math.round(fh / 2)]);
  }

  const animations: Record<string, { frames: number[]; speed: number }> = {};
  if (project.markers.length > 0) {
    for (const mk of project.markers) {
      const fList: number[] = [];
      for (let f = Math.max(startF, mk.startFrame); f <= Math.min(stopF, mk.endFrame); f++) {
        fList.push(f - startF);
      }
      if (fList.length > 0) {
        animations[mk.name] = { frames: fList, speed: 1 };
      }
    }
  } else {
    animations.all = {
      frames: Array.from({ length: frameCount }, (_, i) => i),
      speed: 1,
    };
  }

  const assetName = (project.exportConfig.assetName || project.name).replace(/[^a-zA-Z0-9_-]/g, '_');
  const easelJson = {
    images: [`${assetName}_easeljs.png`],
    framerate: project.settings.fps,
    frames: framesArr,
    animations,
  };

  const zip = new JSZip();
  zip.file(`${assetName}_easeljs.png`, await canvasToBlob(sheet));
  zip.file(`${assetName}_easeljs.json`, JSON.stringify(easelJson, null, 2));
  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${assetName}_EaselJS.zip`;
  await downloadBlob(blob, filename);
  return { filename, frameCount };
}

// Export PNG Image Sequence (ZIP)
export async function exportPngSequence(project: HarmonyProject): Promise<string> {
  const zip = new JSZip();
  const c = document.createElement('canvas');
  c.width = project.settings.width;
  c.height = project.settings.height;
  const ctx = c.getContext('2d')!;
  const assetName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');

  for (let f = project.settings.startFrame; f <= project.settings.stopFrame; f++) {
    renderFrameToCanvas(ctx, project, { frame: f });
    const padded = String(f).padStart(4, '0');
    zip.file(`${assetName}_${padded}.png`, await canvasToBlob(c));
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${assetName}_PNG_Sequence.zip`;
  await downloadBlob(blob, filename);
  return filename;
}

// Export Video using MediaRecorder (WebM or MP4 fallback for Safari/WebKit macOS!)
export async function exportWebMVideo(project: HarmonyProject): Promise<string> {
  const c = document.createElement('canvas');
  c.width = project.settings.width;
  c.height = project.settings.height;
  const ctx = c.getContext('2d')!;
  const fps = project.settings.fps || 24;
  const stream = c.captureStream(fps);
  const candidates = [
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
    { mime: 'video/mp4', ext: 'mp4' },
  ];
  const chosen = candidates.find((x) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(x.mime)) ?? {
    mime: '',
    ext: 'webm',
  };
  const recorder = chosen.mime
    ? new MediaRecorder(stream, { mimeType: chosen.mime })
    : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const finished = new Promise<Blob>((resolve) => {
    recorder.onstop = () =>
      resolve(new Blob(chunks, { type: chosen.mime || 'video/webm' }));
  });

  recorder.start();
  const frameMs = 1000 / fps;
  for (let f = project.settings.startFrame; f <= project.settings.stopFrame; f++) {
    renderFrameToCanvas(ctx, project, {
      frame: f,
      backgroundColor:
        project.settings.backgroundColor === 'transparent'
          ? '#ffffff'
          : project.settings.backgroundColor,
    });
    await new Promise((r) => setTimeout(r, frameMs));
  }
  recorder.stop();
  const blob = await finished;
  const filename = `${project.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.${chosen.ext}`;
  await downloadBlob(blob, filename);
  return filename;
}
