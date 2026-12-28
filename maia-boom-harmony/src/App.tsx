import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Camera, PenTool, Network } from 'lucide-react';
import {
  ColorPot,
  DEFAULT_TRANSFORM,
  EasingType,
  ExportConfig,
  HarmonyProject,
  Layer,
  LayerType,
  SceneMarker,
  SceneSettings,
  ToolSettings,
  ToolType,
  Transform2D,
  VectorStroke,
} from './types/harmony';
import {
  createBlankProject,
  createBouncingBallProject,
  createKitsuneRigProject,
} from './engine/demoProjects';
import {
  evaluateBonePose,
  evaluateLayerTransform,
  getExposedDrawingId,
  resolveColorPot,
} from './engine/animationEngine';
import {
  downloadBlob,
  exportEaselJS,
  exportPngSequence,
  exportWebMVideo,
} from './engine/exporter';
import { MenuBar } from './components/MenuBar';
import { TopToolbar } from './components/TopToolbar';
import { ToolsBar } from './components/ToolsBar';
import { StageCanvas } from './components/StageCanvas';
import { NodeView } from './components/NodeView';
import { RightDock, RightTab } from './components/RightDock';
import { Timeline } from './components/Timeline';
import { ExportSpriteSheetModal } from './components/ExportSpriteSheetModal';
import { HarmonyPreviewerModal } from './components/HarmonyPreviewerModal';
import { SceneSettingsModal } from './components/SceneSettingsModal';
import { GuideModal } from './components/GuideModal';

const STORAGE_KEY = 'maia_boom_harmony_22_project_v1';

const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  brushSize: 8,
  pencilSize: 6,
  eraserSize: 22,
  stabilizer: 35,
  opacity: 1,
  fillShape: true,
  strokeShape: true,
  fillColorId: null,
  fontSize: 36,
  keyframeEasing: 'ease-in-out',
  animateMode: true,
  boneEditMode: 'pose',
  onionSkinEnabled: false,
  onionSkinPrev: 2,
  onionSkinNext: 2,
  lightTable: true,
  showFieldChart: false,
  showCameraMask: false,
  showPivots: true,
  showBones: true,
  showAnchors: true,
  steppedPreview: false,
};

function loadInitialProject(): HarmonyProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HarmonyProject;
      if (parsed && parsed.layers && parsed.palettes && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return createKitsuneRigProject();
}

export default function App() {
  const [project, setProject] = useState<HarmonyProject>(loadInitialProject);
  const [historyPast, setHistoryPast] = useState<HarmonyProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HarmonyProject[]>([]);

  const [currentFrame, setCurrentFrame] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [activeTool, setActiveTool] = useState<ToolType>('transform');
  const [toolSettings, setToolSettings] = useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);
  const [centerTab, setCenterTab] = useState<'camera' | 'drawing' | 'node'>('camera');
  const [rightTab, setRightTab] = useState<RightTab>('colour');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => project.layers[0]?.id ?? null
  );
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<string[]>([]);
  const [showGameToolbar, setShowGameToolbar] = useState(true);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showPreviewerModal, setShowPreviewerModal] = useState(false);
  const [showSceneSettingsModal, setShowSceneSettingsModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Auto-save to localStorage (debounced)
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
      } catch {
        // Ignore quota exceeded if large audio attached
      }
    }, 600);
    return () => window.clearTimeout(id);
  }, [project]);

  // History-aware project updater
  const mutateProject = useCallback(
    (updater: (prev: HarmonyProject) => HarmonyProject, recordHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setHistoryPast((h) => [...h.slice(-59), prev]);
          setHistoryFuture([]);
        }
        return next;
      });
    },
    []
  );

  const undo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setProject((curr) => {
        setHistoryFuture((f) => [curr, ...f.slice(0, 59)]);
        return previous;
      });
      return past.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setProject((curr) => {
        setHistoryPast((p) => [...p.slice(-59), curr]);
        return next;
      });
      return future.slice(1);
    });
  }, []);

  // Playback loop + synced Audio layer playback
  useEffect(() => {
    const audioLayer = project.layers.find((l) => l.type === 'audio' && l.visible && l.audioDataUrl);
    if (isPlaying && audioLayer?.audioDataUrl) {
      if (!audioElemRef.current || audioElemRef.current.src !== audioLayer.audioDataUrl) {
        audioElemRef.current = new Audio(audioLayer.audioDataUrl);
      }
      const offsetSec = Math.max(
        0,
        (currentFrame - (audioLayer.audioStartFrame ?? 1)) / project.settings.fps
      );
      audioElemRef.current.currentTime = offsetSec;
      audioElemRef.current.play().catch(() => {});
    } else if (audioElemRef.current) {
      audioElemRef.current.pause();
    }
  }, [isPlaying, project.layers, project.settings.fps]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let acc = 0;
    const frameDuration = 1000 / Math.max(1, project.settings.fps);

    const tick = (now: number) => {
      acc += now - lastTs;
      lastTs = now;
      if (acc >= frameDuration) {
        const steps = Math.floor(acc / frameDuration);
        acc -= steps * frameDuration;
        setCurrentFrame((prev) => {
          const next = prev + steps;
          if (next > project.settings.stopFrame) {
            if (loop) return project.settings.startFrame;
            setIsPlaying(false);
            return project.settings.stopFrame;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, project.settings.fps, project.settings.startFrame, project.settings.stopFrame, loop]);

  const selectedLayer: Layer | null =
    project.layers.find((l) => l.id === selectedLayerId) ?? null;

  const currentTransform: Transform2D = selectedLayer
    ? evaluateLayerTransform(selectedLayer, currentFrame)
    : DEFAULT_TRANSFORM;

  const currentKf = selectedLayer?.keyframes.find((k) => k.frame === currentFrame);
  const currentEasing = currentKf?.easing ?? toolSettings.keyframeEasing;

  const activeColorPot = resolveColorPot(
    project.activeColorId,
    project.palettes,
    project.activePaletteId
  );

  // === Layer & Keyframe Mutations ===
  const upsertKeyframeTransform = useCallback(
    (layerId: string, patch: Partial<Transform2D>, recordHistory = true) => {
      mutateProject((prev) => {
        return {
          ...prev,
          layers: prev.layers.map((l) => {
            if (l.id !== layerId) return l;
            const targetFrame = toolSettings.animateMode
              ? currentFrame
              : l.keyframes[0]?.frame ?? 1;
            const evalT = evaluateLayerTransform(l, targetFrame);
            const nextT: Transform2D = { ...evalT, ...patch };
            const exists = l.keyframes.some((k) => k.frame === targetFrame);
            const nextKfs = exists
              ? l.keyframes.map((k) =>
                  k.frame === targetFrame ? { ...k, transform: nextT } : k
                )
              : [
                  ...l.keyframes,
                  {
                    frame: targetFrame,
                    transform: nextT,
                    easing: toolSettings.keyframeEasing,
                  },
                ].sort((a, b) => a.frame - b.frame);
            return { ...l, keyframes: nextKfs };
          }),
        };
      }, recordHistory);
    },
    [mutateProject, currentFrame, toolSettings.animateMode, toolSettings.keyframeEasing]
  );

  const handleInsertKeyframe = useCallback(
    (layerId: string, frame: number) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== layerId) return l;
          if (l.keyframes.some((k) => k.frame === frame)) return l;
          const t = evaluateLayerTransform(l, frame);
          const bonePose = l.type === 'gamebone' ? evaluateBonePose(l, frame) : undefined;
          return {
            ...l,
            keyframes: [
              ...l.keyframes,
              { frame, transform: t, easing: toolSettings.keyframeEasing, bonePose },
            ].sort((a, b) => a.frame - b.frame),
          };
        }),
      }));
    },
    [mutateProject, toolSettings.keyframeEasing]
  );

  const handleRemoveKeyframe = useCallback(
    (layerId: string, frame: number) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === layerId
            ? { ...l, keyframes: l.keyframes.filter((k) => k.frame !== frame) }
            : l
        ),
      }));
    },
    [mutateProject]
  );

  const handleToggleConstantKeyframe = useCallback(() => {
    if (!selectedLayerId) return;
    mutateProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => {
        if (l.id !== selectedLayerId) return l;
        const exists = l.keyframes.find((k) => k.frame === currentFrame);
        if (exists) {
          const nextEasing: EasingType = exists.easing === 'constant' ? 'ease-in-out' : 'constant';
          return {
            ...l,
            keyframes: l.keyframes.map((k) =>
              k.frame === currentFrame ? { ...k, easing: nextEasing } : k
            ),
          };
        }
        // Create keyframe with toggled easing
        const t = evaluateLayerTransform(l, currentFrame);
        const nextEasing: EasingType =
          toolSettings.keyframeEasing === 'constant' ? 'ease-in-out' : 'constant';
        return {
          ...l,
          keyframes: [
            ...l.keyframes,
            { frame: currentFrame, transform: t, easing: nextEasing },
          ].sort((a, b) => a.frame - b.frame),
        };
      }),
    }));
  }, [selectedLayerId, currentFrame, mutateProject, toolSettings.keyframeEasing]);

  // === Drawing Exposure & Substitutions ===
  const resolveTargetDrawingLayer = useCallback((): Layer | null => {
    if (selectedLayer?.type === 'drawing') return selectedLayer;
    if (selectedLayer) {
      const child = project.layers.find(
        (l) => l.parentId === selectedLayer.id && l.type === 'drawing'
      );
      if (child) return child;
    }
    return project.layers.find((l) => l.type === 'drawing') ?? null;
  }, [selectedLayer, project.layers]);

  const handleCommitDrawingStrokes = useCallback(
    (layerId: string, drawingId: string, strokes: VectorStroke[]) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== layerId || l.type !== 'drawing') return l;
          const prevDraw = l.drawings?.[drawingId] ?? {
            id: drawingId,
            name: drawingId,
            strokes: [],
          };
          const order = l.drawingOrder?.includes(drawingId)
            ? l.drawingOrder
            : [...(l.drawingOrder ?? []), drawingId];
          const exp = { ...(l.exposure ?? {}) };
          if (!getExposedDrawingId(l, currentFrame)) {
            exp[currentFrame] = drawingId;
          }
          return {
            ...l,
            drawings: { ...(l.drawings ?? {}), [drawingId]: { ...prevDraw, strokes } },
            drawingOrder: order,
            exposure: exp,
          };
        }),
      }));
    },
    [mutateProject, currentFrame]
  );

  const handleSwapDrawing = useCallback(
    (layerId: string, drawingId: string) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === layerId
            ? { ...l, exposure: { ...(l.exposure ?? {}), [currentFrame]: drawingId } }
            : l
        ),
      }));
    },
    [mutateProject, currentFrame]
  );

  const handleStepSubstitution = useCallback(
    (dir: -1 | 1) => {
      const dl = resolveTargetDrawingLayer();
      if (!dl || !dl.drawingOrder || dl.drawingOrder.length === 0) return;
      const curId = getExposedDrawingId(dl, currentFrame);
      const list = ['', ...dl.drawingOrder];
      const curIdx = list.indexOf(curId ?? '');
      const nextIdx = (curIdx + dir + list.length) % list.length;
      handleSwapDrawing(dl.id, list[nextIdx]);
    },
    [resolveTargetDrawingLayer, currentFrame, handleSwapDrawing]
  );

  const handleCreateEmptyDrawing = useCallback(() => {
    const dl = resolveTargetDrawingLayer();
    if (!dl) return;
    const nextNum = (dl.drawingOrder?.length ?? 0) + 1;
    const newId = `d_${Date.now().toString(36)}`;
    const newName = String(nextNum);
    mutateProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        l.id === dl.id
          ? {
              ...l,
              drawings: {
                ...(l.drawings ?? {}),
                [newId]: { id: newId, name: newName, strokes: [] },
              },
              drawingOrder: [...(l.drawingOrder ?? []), newId],
              exposure: { ...(l.exposure ?? {}), [currentFrame]: newId },
            }
          : l
      ),
    }));
    setSelectedLayerId(dl.id);
    notify(`Creato nuovo disegno vuoto "${newName}" al frame ${currentFrame}`);
  }, [resolveTargetDrawingLayer, mutateProject, currentFrame, notify]);

  const handleDuplicateDrawing = useCallback(() => {
    const dl = resolveTargetDrawingLayer();
    if (!dl) return;
    const curId = getExposedDrawingId(dl, currentFrame);
    const curDraw = curId ? dl.drawings?.[curId] : undefined;
    const nextNum = (dl.drawingOrder?.length ?? 0) + 1;
    const newId = `d_${Date.now().toString(36)}`;
    const newName = `${curDraw?.name ?? 'Draw'}_copy_${nextNum}`;
    const clonedStrokes: VectorStroke[] = (curDraw?.strokes ?? []).map((s) => ({
      ...s,
      id: `${s.id}_c_${Math.random().toString(36).slice(2, 5)}`,
      points: s.points.map((p) => ({ ...p })),
    }));
    mutateProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        l.id === dl.id
          ? {
              ...l,
              drawings: {
                ...(l.drawings ?? {}),
                [newId]: { id: newId, name: newName, strokes: clonedStrokes },
              },
              drawingOrder: [...(l.drawingOrder ?? []), newId],
              exposure: { ...(l.exposure ?? {}), [currentFrame]: newId },
            }
          : l
      ),
    }));
    notify(`Duplicato disegno come "${newName}" al frame ${currentFrame}`);
  }, [resolveTargetDrawingLayer, mutateProject, currentFrame, notify]);

  const handleExtendExposure = useCallback(
    (layerId: string, frame: number) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== layerId || l.type !== 'drawing') return l;
          const prevId = getExposedDrawingId(l, Math.max(1, frame - 1)) ?? l.drawingOrder?.[0];
          if (!prevId) return l;
          const nextExp = { ...(l.exposure ?? {}) };
          // Remove any empty markers up to frame
          for (let f = 1; f <= frame; f++) {
            if (nextExp[f] === '') delete nextExp[f];
          }
          if (!getExposedDrawingId({ ...l, exposure: nextExp }, frame)) {
            nextExp[frame] = prevId;
          }
          return { ...l, exposure: nextExp };
        }),
      }));
      notify(`Esposizione estesa fino al frame ${frame} (F5)`);
    },
    [mutateProject, notify]
  );

  const handleClearExposure = useCallback(
    (layerId: string, frame: number) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === layerId && l.type === 'drawing'
            ? { ...l, exposure: { ...(l.exposure ?? {}), [frame]: '' } }
            : l
        ),
      }));
    },
    [mutateProject]
  );

  // === Add / Delete / Structure Layers ===
  const handleAddLayer = useCallback(
    (type: LayerType) => {
      const count = project.layers.filter((l) => l.type === type).length + 1;
      const id = `l_${type}_${Date.now().toString(36)}`;
      const defaultName =
        type === 'peg'
          ? `Peg_${count}-P`
          : type === 'drawing'
            ? `Drawing_${count}`
            : type === 'cutter'
              ? `Cutter_${count}`
              : type === 'gamebone'
                ? `Deformation_${count}`
                : type === 'bake_group'
                  ? `bake_Group_${count}`
                  : `Audio_${count}`;

      const parentId =
        selectedLayer &&
        (selectedLayer.type === 'peg' ||
          selectedLayer.type === 'bake_group' ||
          selectedLayer.type === 'gamebone')
          ? selectedLayer.id
          : selectedLayer?.parentId ?? null;

      const newLayer: Layer = {
        id,
        name: defaultName,
        type,
        parentId,
        order: project.layers.length,
        visible: true,
        locked: false,
        onionSkin: type === 'drawing',
        collapsed: false,
        pivot: { x: 0, y: 0 },
        pivotMode: type === 'peg' ? 'parent_peg' : 'drawing_layer',
        separatePosition: type === 'peg',
        keyframes: [],
        nodePos: {
          x: 140 + ((project.layers.length * 90) % 720),
          y: type === 'peg' ? 140 : 280,
        },
        metadata: [],
        ...(type === 'drawing'
          ? {
              drawings: { '1': { id: '1', name: '1', strokes: [] } },
              drawingOrder: ['1'],
              exposure: { [currentFrame]: '1' },
            }
          : {}),
        ...(type === 'gamebone' ? { bones: [] } : {}),
        ...(type === 'cutter' ? { matteLayerId: null, targetLayerId: null, invertedCutter: false } : {}),
      };

      mutateProject((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
      setSelectedLayerId(id);
      if (type === 'gamebone') {
        setActiveTool('gamebone');
        setToolSettings((s) => ({ ...s, boneEditMode: 'rig' }));
        notify('Creato Game Bone! Trascina sulla tela in modalità Rig per disegnare le ossa.');
      } else {
        notify(`Aggiunto livello "${defaultName}"`);
      }
    },
    [project.layers, selectedLayer, currentFrame, mutateProject, notify]
  );

  const handleAddParentPeg = useCallback(() => {
    if (!selectedLayer) return;
    const pegId = `l_peg_${Date.now().toString(36)}`;
    const pegName = `${selectedLayer.name}-P`;
    const newPeg: Layer = {
      id: pegId,
      name: pegName,
      type: 'peg',
      parentId: selectedLayer.parentId,
      order: selectedLayer.order,
      visible: true,
      locked: false,
      onionSkin: true,
      collapsed: false,
      pivot: { ...selectedLayer.pivot },
      pivotMode: 'parent_peg',
      separatePosition: true,
      keyframes: [],
      nodePos: { x: selectedLayer.nodePos.x, y: Math.max(20, selectedLayer.nodePos.y - 75) },
      metadata: [],
    };
    mutateProject((prev) => ({
      ...prev,
      layers: [
        ...prev.layers.map((l) =>
          l.id === selectedLayer.id ? { ...l, parentId: pegId } : l
        ),
        newPeg,
      ],
    }));
    setSelectedLayerId(pegId);
    notify(`Creato Parent Peg "${pegName}" (Ctrl+P)`);
  }, [selectedLayer, mutateProject, notify]);

  const handleWrapInBakeGroup = useCallback(() => {
    if (!selectedLayer) return;
    const grpId = `l_bake_${Date.now().toString(36)}`;
    const grpName = `bake_${selectedLayer.name.replace(/^bake_/, '')}`;
    const newGrp: Layer = {
      id: grpId,
      name: grpName,
      type: 'bake_group',
      parentId: selectedLayer.parentId,
      order: selectedLayer.order,
      visible: true,
      locked: false,
      onionSkin: true,
      collapsed: false,
      pivot: { ...selectedLayer.pivot },
      pivotMode: 'parent_peg',
      separatePosition: true,
      keyframes: [],
      nodePos: { x: selectedLayer.nodePos.x, y: Math.max(20, selectedLayer.nodePos.y - 75) },
      metadata: [{ id: `m_${Date.now()}`, key: 'game.BakeGroup', value: 'true' }],
    };
    mutateProject((prev) => ({
      ...prev,
      layers: [
        ...prev.layers.map((l) =>
          l.id === selectedLayer.id ? { ...l, parentId: grpId } : l
        ),
        newGrp,
      ],
    }));
    setSelectedLayerId(grpId);
    notify(`Raggruppato in "${grpName}" (esporterà i frame unici come sprite)`);
  }, [selectedLayer, mutateProject, notify]);

  const handleToggleAnchor = useCallback(() => {
    if (!selectedLayer) return;
    const nextVal = !selectedLayer.isAnchor;
    mutateProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        l.id === selectedLayer.id ? { ...l, isAnchor: nextVal } : l
      ),
    }));
    notify(
      nextVal
        ? `Anchor attivato su "${selectedLayer.name}" (evidenziato in rosso, Manuale p.14)`
        : `Anchor rimosso da "${selectedLayer.name}"`
    );
  }, [selectedLayer, mutateProject, notify]);

  // === Game Bone Pose & Rigging ===
  const handleUpdateBonePose = useCallback(
    (layerId: string, boneId: string, deltaAngle: number, recordHistory = false) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== layerId || l.type !== 'gamebone') return l;
          const targetFrame = toolSettings.animateMode
            ? currentFrame
            : l.keyframes[0]?.frame ?? 1;
          const basePose = evaluateBonePose(l, targetFrame);
          const nextPose = {
            ...basePose,
            [boneId]: { ...(basePose[boneId] ?? {}), angle: deltaAngle },
          };
          const exists = l.keyframes.some((k) => k.frame === targetFrame);
          const nextKfs = exists
            ? l.keyframes.map((k) =>
                k.frame === targetFrame ? { ...k, bonePose: nextPose } : k
              )
            : [
                ...l.keyframes,
                {
                  frame: targetFrame,
                  transform: evaluateLayerTransform(l, targetFrame),
                  easing: toolSettings.keyframeEasing,
                  bonePose: nextPose,
                },
              ].sort((a, b) => a.frame - b.frame);
          return { ...l, keyframes: nextKfs };
        }),
      }), recordHistory);
    },
    [mutateProject, currentFrame, toolSettings.animateMode, toolSettings.keyframeEasing]
  );

  const handleAddGameBone = useCallback(
    (layerId: string, x: number, y: number, angle: number, length: number) => {
      mutateProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== layerId || l.type !== 'gamebone') return l;
          const bones = l.bones ?? [];
          const parentBone = bones.length > 0 ? bones[bones.length - 1] : null;
          const idx = bones.length + 1;
          return {
            ...l,
            bones: [
              ...bones,
              {
                id: `b_${Date.now().toString(36)}`,
                name: `${l.name}_GameBone_${idx}`,
                parentBoneId: parentBone ? parentBone.id : null,
                restX: x,
                restY: y,
                restAngle: parentBone ? 0 : angle,
                length,
                radius: 75,
              },
            ],
          };
        }),
      }));
      notify('Aggiunto nuovo Game Bone alla catena!');
    },
    [mutateProject, notify]
  );

  // === Palette Management (Harmony Color ID Clones vs Duplicates — Manual p.18-19!) ===
  const handleClonePalette = useCallback(
    (paletteId: string) => {
      const src = project.palettes.find((p) => p.id === paletteId);
      if (!src) return;
      const defaultName = `${src.name}-clone`;
      const name = window.prompt('Nome della nuova Palette Clonata (Manuale p.18):', defaultName);
      if (!name || !name.trim()) return;
      const newId = `pal_${Date.now().toString(36)}`;
      const cloned = {
        id: newId,
        name: name.trim(),
        clonedFromId: src.clonedFromId ?? src.id,
        colors: src.colors.map((c) => ({ ...c })), // Shares exact same Color IDs!
      };
      mutateProject((prev) => ({
        ...prev,
        palettes: [...prev.palettes, cloned],
        activePaletteId: newId,
        exportConfig: {
          ...prev.exportConfig,
          selectedPaletteIds: [...prev.exportConfig.selectedPaletteIds, newId],
        },
      }));
      notify(`Palette clonata "${name.trim()}"! Modifica i colori per creare una variazione live.`);
    },
    [project.palettes, mutateProject, notify]
  );

  const handleDuplicatePalette = useCallback(
    (paletteId: string) => {
      const src = project.palettes.find((p) => p.id === paletteId);
      if (!src) return;
      const newId = `pal_dup_${Date.now().toString(36)}`;
      const dup = {
        id: newId,
        name: `${src.name}-dup`,
        isDuplicate: true,
        colors: src.colors.map((c, idx) => ({ ...c, id: `${c.id}_d${idx}_${Date.now()}` })),
      };
      mutateProject((prev) => ({
        ...prev,
        palettes: [...prev.palettes, dup],
        activePaletteId: newId,
      }));
      notify('Palette duplicata (nuovi Color ID indipendenti).');
    },
    [project.palettes, mutateProject, notify]
  );

  // === Audio Import (Manual p.28) ===
  const handleImportAudio = useCallback(
    async (file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result);
        // Generate simple visual waveform bars
        let waveform = Array.from({ length: 60 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.4)));
        try {
          const arrBuf = await file.arrayBuffer();
          const audioCtx = new AudioContext();
          const decoded = await audioCtx.decodeAudioData(arrBuf);
          const ch = decoded.getChannelData(0);
          const bins = 80;
          const step = Math.max(1, Math.floor(ch.length / bins));
          waveform = [];
          for (let i = 0; i < bins; i++) {
            let max = 0;
            for (let j = 0; j < step; j++) {
              max = Math.max(max, Math.abs(ch[i * step + j] || 0));
            }
            waveform.push(Math.min(1, max));
          }
          audioCtx.close();
        } catch {
          // Fallback waveform if decoding fails
        }

        const id = `l_audio_${Date.now().toString(36)}`;
        const audioLayer: Layer = {
          id,
          name: file.name.replace(/\.[^.]+$/, ''),
          type: 'audio',
          parentId: null,
          order: project.layers.length,
          visible: true,
          locked: false,
          onionSkin: false,
          collapsed: false,
          pivot: { x: 0, y: 0 },
          pivotMode: 'dont_use',
          separatePosition: false,
          keyframes: [],
          audioName: file.name,
          audioDataUrl: dataUrl,
          audioStartFrame: currentFrame,
          audioWaveform: waveform,
          nodePos: { x: 80, y: 460 },
          metadata: [],
        };
        mutateProject((prev) => ({ ...prev, layers: [...prev.layers, audioLayer] }));
        setSelectedLayerId(id);
        notify(`Audio "${file.name}" importato dal frame ${currentFrame}!`);
      };
      reader.readAsDataURL(file);
    },
    [project.layers.length, currentFrame, mutateProject, notify]
  );

  // === Project Save / Load / Versions (Manual p.13 Workflow 1) ===
  const handleSaveProjectFile = useCallback(async () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    const filename = `${project.name}_${project.versionName}.mbh`;
    await downloadBlob(blob, filename);
    notify(`Progetto salvato: ${filename}`);
  }, [project, notify]);

  const handleLoadProjectFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as HarmonyProject;
          if (!parsed.layers || !parsed.palettes) throw new Error('File non valido');
          setProject(parsed);
          setHistoryPast([]);
          setHistoryFuture([]);
          setSelectedLayerId(parsed.layers[0]?.id ?? null);
          setCurrentFrame(parsed.settings.startFrame || 1);
          notify(`Progetto caricato: ${parsed.name}`);
        } catch {
          notify('Errore: file .mbh non valido.');
        }
      };
      reader.readAsText(file);
    },
    [notify]
  );

  const handleSaveAsNewVersion = useCallback(() => {
    const name = window.prompt(
      'Save As New Version (Workflow 1 Manuale p.13 — es. Idle, Run, Jump, Shoot):',
      'Jump'
    );
    if (!name || !name.trim()) return;
    const snap = {
      id: `ver_${Date.now()}`,
      name: project.versionName,
      createdAt: new Date().toISOString(),
      layers: JSON.parse(JSON.stringify(project.layers)),
      markers: JSON.parse(JSON.stringify(project.markers)),
      settings: { ...project.settings },
    };
    mutateProject((prev) => ({
      ...prev,
      versionName: name.trim(),
      versions: [...prev.versions, snap],
    }));
    notify(`Salvata nuova versione scena: "${name.trim()}"`);
  }, [project, mutateProject, notify]);

  // === Global Keyboard Shortcuts (Authentic Harmony 22 Shortcuts!) ===
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const meta = e.metaKey || e.ctrlKey;

      if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProjectFile();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handleAddParentPeg();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }
      if (e.key === ',') {
        e.preventDefault();
        setCurrentFrame((f) => Math.max(1, f - 1));
        return;
      }
      if (e.key === '.') {
        e.preventDefault();
        setCurrentFrame((f) => Math.min(project.settings.totalFrames, f + 1));
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        if (selectedLayerId) handleExtendExposure(selectedLayerId, currentFrame);
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        if (selectedLayerId) handleInsertKeyframe(selectedLayerId, currentFrame);
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        if (selectedLayerId) handleRemoveKeyframe(selectedLayerId, currentFrame);
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        handleStepSubstitution(-1);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        handleStepSubstitution(1);
        return;
      }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateDrawing();
        return;
      }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleCreateEmptyDrawing();
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setActiveTool('transform');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setActiveTool('gamebone');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setActiveTool('contour');
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (selectedStrokeIds.length > 0) {
          const dl = resolveTargetDrawingLayer();
          if (dl) {
            const did = getExposedDrawingId(dl, currentFrame);
            const drawing = did ? dl.drawings?.[did] : undefined;
            if (did && drawing) {
              handleCommitDrawingStrokes(
                dl.id,
                did,
                drawing.strokes.filter((s) => !selectedStrokeIds.includes(s.id))
              );
              setSelectedStrokeIds([]);
            }
          }
        }
        return;
      }

      // Single-key tool shortcuts
      if (!meta && !e.altKey && !e.shiftKey) {
        const k = e.key.toLowerCase();
        if (k === 'v') setActiveTool('select');
        else if (k === 'b') setActiveTool('brush');
        else if (k === 'p') setActiveTool('pencil');
        else if (k === 'e') setActiveTool('eraser');
        else if (k === 'g') setActiveTool('fill');
        else if (k === 'i') setActiveTool('eyedropper');
        else if (k === 't') setActiveTool('text');
        else if (k === 'r') setActiveTool('pivot');
        else if (k === 'z') setActiveTool('zoom');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    handleSaveProjectFile,
    handleAddParentPeg,
    project.settings.totalFrames,
    selectedLayerId,
    currentFrame,
    handleExtendExposure,
    handleInsertKeyframe,
    handleRemoveKeyframe,
    handleStepSubstitution,
    handleDuplicateDrawing,
    handleCreateEmptyDrawing,
    selectedStrokeIds,
    resolveTargetDrawingLayer,
    handleCommitDrawingStrokes,
  ]);

  const handleNewTemplate = (tpl: 'kitsune' | 'ball' | 'gaming_square' | 'hd_animation') => {
    setIsPlaying(false);
    const next =
      tpl === 'kitsune'
        ? createKitsuneRigProject()
        : tpl === 'ball'
          ? createBouncingBallProject()
          : createBlankProject(tpl);
    setProject(next);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedLayerId(next.layers[0]?.id ?? null);
    setSelectedStrokeIds([]);
    setCurrentFrame(1);
    if (tpl === 'ball') {
      setToolSettings((s) => ({ ...s, onionSkinEnabled: true }));
      setActiveTool('brush');
    }
    notify(`Caricato template: ${next.name}`);
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[#1b1b1d] text-[#d6d6da] overflow-hidden">
      {/* Top Harmony Menu Bar */}
      <MenuBar
        project={project}
        showGameToolbar={showGameToolbar}
        onToggleGameToolbar={() => setShowGameToolbar((v) => !v)}
        onNewTemplate={handleNewTemplate}
        onSaveProjectFile={handleSaveProjectFile}
        onLoadProjectFile={handleLoadProjectFile}
        onSaveAsNewVersion={handleSaveAsNewVersion}
        onSwitchVersion={(verId) => {
          const found = project.versions.find((v) => v.id === verId);
          if (!found) return;
          mutateProject((prev) => ({
            ...prev,
            versionName: found.name,
            layers: JSON.parse(JSON.stringify(found.layers)),
            markers: JSON.parse(JSON.stringify(found.markers)),
            settings: { ...found.settings },
          }));
          notify(`Caricata versione "${found.name}"`);
        }}
        onUndo={undo}
        onRedo={redo}
        onOpenSceneSettings={() => setShowSceneSettingsModal(true)}
        onOpenExportSpriteSheet={() => setShowExportModal(true)}
        onExportEaselJS={async () => {
          const r = await exportEaselJS(project);
          notify(`Esportato EaselJS: ${r.filename} (${r.frameCount} frame)`);
        }}
        onExportPngSequence={async () => {
          const f = await exportPngSequence(project);
          notify(`Esportata sequenza PNG: ${f}`);
        }}
        onExportWebM={async () => {
          notify('Registrazione video WebM in corso...');
          const f = await exportWebMVideo(project);
          notify(`Video esportato: ${f}`);
        }}
        onOpenPreviewer={() => setShowPreviewerModal(true)}
        onOpenGuide={() => setShowGuideModal(true)}
        onAddLayer={handleAddLayer}
        onAddParentPeg={handleAddParentPeg}
        onDuplicateDrawing={handleDuplicateDrawing}
        onCreateEmptyDrawing={handleCreateEmptyDrawing}
        onExtendExposure={() => selectedLayerId && handleExtendExposure(selectedLayerId, currentFrame)}
        onInsertKeyframe={() => selectedLayerId && handleInsertKeyframe(selectedLayerId, currentFrame)}
        onRemoveKeyframe={() => selectedLayerId && handleRemoveKeyframe(selectedLayerId, currentFrame)}
        onSwitchRightTab={setRightTab}
        onSwitchCenterTab={setCenterTab}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
      />

      {/* Top Toolbars + Game Toolbar + Coordinate Bar */}
      <TopToolbar
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        onUndo={undo}
        onRedo={redo}
        onSaveProject={handleSaveProjectFile}
        selectedLayer={selectedLayer}
        currentFrame={currentFrame}
        currentTransform={currentTransform}
        currentEasing={currentEasing}
        toolSettings={toolSettings}
        showGameToolbar={showGameToolbar}
        onChangeToolSettings={(patch) => setToolSettings((s) => ({ ...s, ...patch }))}
        onChangeTransformField={(field, val) => {
          if (selectedLayerId) upsertKeyframeTransform(selectedLayerId, { [field]: val }, true);
        }}
        onToggleAnchor={handleToggleAnchor}
        onOpenExportSpriteSheet={() => setShowExportModal(true)}
        onExportEaselJS={async () => {
          const r = await exportEaselJS(project);
          notify(`Esportato EaselJS: ${r.filename}`);
        }}
        onOpenPreviewer={() => setShowPreviewerModal(true)}
        onToggleConstantKeyframe={handleToggleConstantKeyframe}
        onInsertKeyframe={() => selectedLayerId && handleInsertKeyframe(selectedLayerId, currentFrame)}
        onAddParentPeg={handleAddParentPeg}
      />

      {/* Middle Workspace: Left Tools | Center Camera/Drawing/Node | Right Dock */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ToolsBar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          activeColorHex={activeColorPot?.color ?? '#141418'}
        />

        {/* Center View Area with Harmony Tabs */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#26262a]">
          <div className="h-7 bg-[#222225] border-b border-[#161618] px-1.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-0.5">
              {(
                [
                  ['camera', 'Camera', <Camera key="c" className="w-3 h-3" />],
                  ['drawing', 'Drawing', <PenTool key="d" className="w-3 h-3" />],
                  ['node', 'Node View', <Network key="n" className="w-3 h-3" />],
                ] as Array<['camera' | 'drawing' | 'node', string, React.ReactNode]>
              ).map(([id, label, icon]) => (
                <button
                  key={id}
                  onClick={() => setCenterTab(id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded-t-[3px] ${
                    centerTab === id
                      ? 'bg-[#35353a] text-white font-semibold border-t border-x border-[#4a4a52]'
                      : 'text-[#9d9da6] hover:text-white hover:bg-[#2c2c32]'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="text-[10px] text-[#93939b] flex items-center gap-2 pr-1">
              <span>{project.settings.displayMode}</span>
              <span>·</span>
              <span>
                Palette:{' '}
                <strong className="text-[#93c5fd]">
                  {project.palettes.find((p) => p.id === project.activePaletteId)?.name}
                </strong>
              </span>
            </div>
          </div>

          {centerTab === 'node' ? (
            <NodeView
              project={project}
              selectedLayerId={selectedLayerId}
              onSelectLayer={setSelectedLayerId}
              onMoveNode={(layerId, pos) =>
                mutateProject(
                  (prev) => ({
                    ...prev,
                    layers: prev.layers.map((l) =>
                      l.id === layerId ? { ...l, nodePos: pos } : l
                    ),
                  }),
                  false
                )
              }
              onAddLayer={handleAddLayer}
              onWrapInBakeGroup={handleWrapInBakeGroup}
              onToggleAnchor={handleToggleAnchor}
            />
          ) : (
            <StageCanvas
              project={project}
              viewMode={centerTab}
              currentFrame={currentFrame}
              activeTool={activeTool}
              toolSettings={toolSettings}
              selectedLayerId={selectedLayerId}
              selectedStrokeIds={selectedStrokeIds}
              onSelectStrokes={setSelectedStrokeIds}
              onSelectLayer={setSelectedLayerId}
              onSelectColorId={(cid) =>
                mutateProject((prev) => ({ ...prev, activeColorId: cid }), false)
              }
              onCommitDrawingStrokes={handleCommitDrawingStrokes}
              onUpdateLayerTransform={upsertKeyframeTransform}
              onUpdateLayerPivot={(layerId, pivot, record) =>
                mutateProject(
                  (prev) => ({
                    ...prev,
                    layers: prev.layers.map((l) =>
                      l.id === layerId ? { ...l, pivot } : l
                    ),
                  }),
                  record
                )
              }
              onUpdateBonePose={handleUpdateBonePose}
              onAddGameBone={handleAddGameBone}
              onChangeToolSettings={(patch) => setToolSettings((s) => ({ ...s, ...patch }))}
              onNotify={notify}
            />
          )}
        </main>

        {/* Right Dock (Colour, Tool Properties, Drawing Subs, Layer Props, Metadata Editor) */}
        <RightDock
          activeTab={rightTab}
          onChangeTab={setRightTab}
          project={project}
          selectedLayer={selectedLayer}
          currentFrame={currentFrame}
          activeTool={activeTool}
          toolSettings={toolSettings}
          currentTransform={currentTransform}
          onChangeToolSettings={(patch) => setToolSettings((s) => ({ ...s, ...patch }))}
          onSelectPalette={(palId) =>
            mutateProject((prev) => ({ ...prev, activePaletteId: palId }), false)
          }
          onSelectColor={(colorId) =>
            mutateProject((prev) => ({ ...prev, activeColorId: colorId }), false)
          }
          onUpdateColorPot={(paletteId, colorId, patch: Partial<ColorPot>) =>
            mutateProject((prev) => ({
              ...prev,
              palettes: prev.palettes.map((p) =>
                p.id === paletteId
                  ? {
                      ...p,
                      colors: p.colors.map((c) =>
                        c.id === colorId ? { ...c, ...patch } : c
                      ),
                    }
                  : p
              ),
            }))
          }
          onAddColorPot={(paletteId) => {
            const newId = `c_${Date.now().toString(36)}`;
            mutateProject((prev) => ({
              ...prev,
              activeColorId: newId,
              palettes: prev.palettes.map((p) =>
                p.id === paletteId
                  ? {
                      ...p,
                      colors: [
                        ...p.colors,
                        {
                          id: newId,
                          name: `Colour_${p.colors.length + 1}`,
                          color: '#38bdf8',
                          alpha: 1,
                          type: 'solid',
                        },
                      ],
                    }
                  : p
              ),
            }));
          }}
          onDeleteColorPot={(paletteId, colorId) =>
            mutateProject((prev) => ({
              ...prev,
              palettes: prev.palettes.map((p) =>
                p.id === paletteId
                  ? { ...p, colors: p.colors.filter((c) => c.id !== colorId) }
                  : p
              ),
            }))
          }
          onClonePalette={handleClonePalette}
          onDuplicatePalette={handleDuplicatePalette}
          onCreatePalette={() => {
            const name = window.prompt('Nome nuova Scene Palette:', 'Custom-Palette');
            if (!name || !name.trim()) return;
            const id = `pal_${Date.now().toString(36)}`;
            const cid = `c_new_${Date.now().toString(36)}`;
            mutateProject((prev) => ({
              ...prev,
              activePaletteId: id,
              activeColorId: cid,
              palettes: [
                ...prev.palettes,
                {
                  id,
                  name: name.trim(),
                  colors: [
                    { id: cid, name: 'Line', color: '#18181b', alpha: 1, type: 'solid' },
                  ],
                },
              ],
            }));
          }}
          onDeletePalette={(paletteId) =>
            mutateProject((prev) => {
              const rem = prev.palettes.filter((p) => p.id !== paletteId);
              if (rem.length === 0) return prev;
              return {
                ...prev,
                palettes: rem,
                activePaletteId:
                  prev.activePaletteId === paletteId ? rem[0].id : prev.activePaletteId,
              };
            })
          }
          onSwapDrawing={handleSwapDrawing}
          onCreateEmptyDrawing={handleCreateEmptyDrawing}
          onDuplicateDrawing={handleDuplicateDrawing}
          onUpdateLayerProps={(layerId, patch) =>
            mutateProject((prev) => ({
              ...prev,
              layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
            }))
          }
          onChangeTransformField={(field, val) => {
            if (selectedLayerId) upsertKeyframeTransform(selectedLayerId, { [field]: val }, true);
          }}
          onAddSceneMetadata={(key, value) =>
            mutateProject((prev) => ({
              ...prev,
              sceneMetadata: [
                ...prev.sceneMetadata,
                { id: `sm_${Date.now()}`, key, value },
              ],
            }))
          }
          onUpdateSceneMetadata={(id, value) =>
            mutateProject((prev) => ({
              ...prev,
              sceneMetadata: prev.sceneMetadata.map((m) =>
                m.id === id ? { ...m, value } : m
              ),
            }))
          }
          onDeleteSceneMetadata={(id) =>
            mutateProject((prev) => ({
              ...prev,
              sceneMetadata: prev.sceneMetadata.filter((m) => m.id !== id),
            }))
          }
          onAddNodeMetadata={(layerId, key, value) =>
            mutateProject((prev) => ({
              ...prev,
              layers: prev.layers.map((l) =>
                l.id === layerId
                  ? {
                      ...l,
                      metadata: [...l.metadata, { id: `nm_${Date.now()}`, key, value }],
                    }
                  : l
              ),
            }))
          }
          onUpdateNodeMetadata={(layerId, id, value) =>
            mutateProject((prev) => ({
              ...prev,
              layers: prev.layers.map((l) =>
                l.id === layerId
                  ? {
                      ...l,
                      metadata: l.metadata.map((m) =>
                        m.id === id ? { ...m, value } : m
                      ),
                    }
                  : l
              ),
            }))
          }
          onDeleteNodeMetadata={(layerId, id) =>
            mutateProject((prev) => ({
              ...prev,
              layers: prev.layers.map((l) =>
                l.id === layerId
                  ? { ...l, metadata: l.metadata.filter((m) => m.id !== id) }
                  : l
              ),
            }))
          }
        />
      </div>

      {/* Bottom Harmony Timeline */}
      <Timeline
        project={project}
        currentFrame={currentFrame}
        isPlaying={isPlaying}
        loop={loop}
        selectedLayerId={selectedLayerId}
        onSetFrame={(f) => setCurrentFrame(f)}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onToggleLoop={() => setLoop((l) => !l)}
        onChangeFps={(fps) =>
          mutateProject((prev) => ({
            ...prev,
            settings: { ...prev.settings, fps },
          }))
        }
        onChangeRange={(startFrame, stopFrame) =>
          mutateProject((prev) => ({
            ...prev,
            settings: { ...prev.settings, startFrame, stopFrame },
          }))
        }
        onSelectLayer={setSelectedLayerId}
        onToggleLayerProp={(id, prop) =>
          mutateProject(
            (prev) => ({
              ...prev,
              layers: prev.layers.map((l) =>
                l.id === id ? { ...l, [prop]: !l[prop] } : l
              ),
            }),
            false
          )
        }
        onAddLayer={handleAddLayer}
        onAddParentPeg={handleAddParentPeg}
        onDeleteLayer={(id) => {
          mutateProject((prev) => {
            const target = prev.layers.find((l) => l.id === id);
            if (!target) return prev;
            return {
              ...prev,
              layers: prev.layers
                .filter((l) => l.id !== id)
                .map((l) => (l.parentId === id ? { ...l, parentId: target.parentId } : l)),
            };
          });
          setSelectedLayerId(null);
        }}
        onNudgeZ={(id, delta) => {
          const l = project.layers.find((x) => x.id === id);
          if (!l) return;
          const t = evaluateLayerTransform(l, currentFrame);
          upsertKeyframeTransform(id, { z: Number((t.z + delta).toFixed(3)) }, true);
          notify(`Z-depth "${l.name}": ${(t.z + delta).toFixed(2)}`);
        }}
        onInsertKeyframe={handleInsertKeyframe}
        onRemoveKeyframe={handleRemoveKeyframe}
        onExtendExposure={handleExtendExposure}
        onClearExposure={handleClearExposure}
        onDuplicateDrawing={handleDuplicateDrawing}
        onCreateEmptyDrawing={handleCreateEmptyDrawing}
        onAddMarker={(mk: Omit<SceneMarker, 'id'>) =>
          mutateProject((prev) => ({
            ...prev,
            markers: [...prev.markers, { ...mk, id: `mk_${Date.now()}` }],
          }))
        }
        onDeleteMarker={(id) =>
          mutateProject((prev) => ({
            ...prev,
            markers: prev.markers.filter((m) => m.id !== id),
          }))
        }
        onPlayMarkerClip={(mk) => {
          mutateProject(
            (prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                startFrame: mk.startFrame,
                stopFrame: mk.endFrame,
              },
            }),
            false
          );
          setCurrentFrame(mk.startFrame);
          setIsPlaying(true);
          notify(`Riproduzione clip "${mk.name}" (Fr ${mk.startFrame}–${mk.endFrame})`);
        }}
        onImportAudio={handleImportAudio}
      />

      {/* Modals */}
      {showExportModal && (
        <ExportSpriteSheetModal
          project={project}
          onUpdateExportConfig={(exportConfig: ExportConfig) =>
            mutateProject((prev) => ({ ...prev, exportConfig }), false)
          }
          onClose={() => setShowExportModal(false)}
          onNotify={notify}
        />
      )}

      {showPreviewerModal && (
        <HarmonyPreviewerModal
          project={project}
          onClose={() => setShowPreviewerModal(false)}
        />
      )}

      {showSceneSettingsModal && (
        <SceneSettingsModal
          projectName={project.name}
          settings={project.settings}
          onSave={(name: string, settings: SceneSettings) => {
            mutateProject((prev) => ({ ...prev, name, settings }));
            notify(`Scene Settings aggiornati (${settings.width}×${settings.height}, ${settings.cameraType})`);
          }}
          onClose={() => setShowSceneSettingsModal(false)}
        />
      )}

      {showGuideModal && <GuideModal onClose={() => setShowGuideModal(false)} />}

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-10 right-4 z-50 bg-[#1e293b] border border-[#38bdf8] text-[#e0f2fe] px-3 py-2 rounded shadow-2xl text-[11px] font-medium max-w-sm">
          {toast}
        </div>
      )}
    </div>
  );
}
