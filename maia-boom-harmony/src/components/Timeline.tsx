import React, { useState, useRef } from 'react';
import {
  Play,
  Square,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight as ChevronTree,
  Bookmark,
  Volume2,
  ArrowUp,
  ArrowDown,
  Anchor,
  Layers,
  Bone,
  Scissors,
  Box,
  GitBranch,
  Image as ImageIcon,
} from 'lucide-react';
import { HarmonyProject, Layer, LayerType, SceneMarker } from '../types/harmony';
import { getExposedDrawingId } from '../engine/animationEngine';

interface Props {
  project: HarmonyProject;
  currentFrame: number;
  isPlaying: boolean;
  loop: boolean;
  selectedLayerId: string | null;
  onSetFrame: (frame: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onChangeFps: (fps: number) => void;
  onChangeRange: (start: number, stop: number) => void;
  onSelectLayer: (id: string) => void;
  onToggleLayerProp: (id: string, prop: 'visible' | 'locked' | 'onionSkin' | 'collapsed') => void;
  onAddLayer: (type: LayerType) => void;
  onAddParentPeg: () => void;
  onDeleteLayer: (id: string) => void;
  onNudgeZ: (id: string, delta: number) => void;
  onInsertKeyframe: (layerId: string, frame: number) => void;
  onRemoveKeyframe: (layerId: string, frame: number) => void;
  onExtendExposure: (layerId: string, frame: number) => void;
  onClearExposure: (layerId: string, frame: number) => void;
  onDuplicateDrawing: () => void;
  onCreateEmptyDrawing: () => void;
  onAddMarker: (marker: Omit<SceneMarker, 'id'>) => void;
  onDeleteMarker: (id: string) => void;
  onPlayMarkerClip: (marker: SceneMarker) => void;
  onImportAudio: (file: File) => void;
}

const CELL_W = 18;
const ROW_H = 24;

interface TreeRow {
  layer: Layer;
  depth: number;
  hasChildren: boolean;
}

function buildLayerTree(layers: Layer[]): TreeRow[] {
  const byParent = new Map<string | null, Layer[]>();
  for (const l of layers) {
    const key = l.parentId && layers.some((x) => x.id === l.parentId) ? l.parentId : null;
    const arr = byParent.get(key) ?? [];
    arr.push(l);
    byParent.set(key, arr);
  }
  byParent.forEach((arr) => arr.sort((a, b) => a.order - b.order));

  const rows: TreeRow[] = [];
  const visit = (parentId: string | null, depth: number) => {
    const children = byParent.get(parentId) ?? [];
    for (const child of children) {
      const grand = byParent.get(child.id) ?? [];
      rows.push({ layer: child, depth, hasChildren: grand.length > 0 });
      if (!child.collapsed && grand.length > 0) {
        visit(child.id, depth + 1);
      }
    }
  };
  visit(null, 0);
  return rows;
}

function layerIcon(type: LayerType) {
  switch (type) {
    case 'peg':
      return <GitBranch className="w-3 h-3 text-[#86efac] shrink-0" />;
    case 'drawing':
      return <ImageIcon className="w-3 h-3 text-[#60a5fa] shrink-0" />;
    case 'cutter':
      return <Scissors className="w-3 h-3 text-[#fb923c] shrink-0" />;
    case 'gamebone':
      return <Bone className="w-3 h-3 text-[#c084fc] shrink-0" />;
    case 'bake_group':
      return <Box className="w-3 h-3 text-[#2dd4bf] shrink-0" />;
    case 'audio':
      return <Volume2 className="w-3 h-3 text-[#f472b6] shrink-0" />;
  }
}

export const Timeline: React.FC<Props> = ({
  project,
  currentFrame,
  isPlaying,
  loop,
  selectedLayerId,
  onSetFrame,
  onTogglePlay,
  onToggleLoop,
  onChangeFps,
  onChangeRange,
  onSelectLayer,
  onToggleLayerProp,
  onAddLayer,
  onAddParentPeg,
  onDeleteLayer,
  onNudgeZ,
  onInsertKeyframe,
  onRemoveKeyframe,
  onExtendExposure,
  onClearExposure,
  onDuplicateDrawing,
  onCreateEmptyDrawing,
  onAddMarker,
  onDeleteMarker,
  onPlayMarkerClip,
  onImportAudio,
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showMarkerPrompt, setShowMarkerPrompt] = useState(false);
  const [mkName, setMkName] = useState('Jump');
  const [mkStart, setMkStart] = useState(currentFrame);
  const [mkEnd, setMkEnd] = useState(Math.min(project.settings.totalFrames, currentFrame + 15));
  const [mkColor, setMkColor] = useState('#f59e0b');
  const audioInputRef = useRef<HTMLInputElement>(null);
  const scrubbingRef = useRef(false);

  const rows = buildLayerTree(project.layers);
  const totalFrames = project.settings.totalFrames;
  const framesArr = Array.from({ length: totalFrames }, (_, i) => i + 1);

  const handleRulerPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const f = Math.max(1, Math.min(totalFrames, Math.floor(x / CELL_W) + 1));
    onSetFrame(f);
  };

  return (
    <section className="h-[245px] bg-[#262629] border-t-2 border-[#141416] flex flex-col shrink-0 select-none">
      {/* Timeline Top Transport & Action Bar (matching Harmony 22 screenshot on Manual p.1!) */}
      <div className="h-7 bg-[#2f2f34] border-b border-[#161618] px-2 flex items-center gap-1.5 text-[11px] shrink-0 overflow-x-auto">
        <span className="font-semibold text-[#e4e4e8] mr-1">Timeline</span>

        {/* Playback buttons */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-[#44444a]">
          <button
            onClick={() => onSetFrame(project.settings.startFrame)}
            title="Primo Frame"
            className="p-1 rounded hover:bg-[#3f3f46]"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSetFrame(Math.max(1, currentFrame - 1))}
            title="Frame Precedente ( , )"
            className="p-1 rounded hover:bg-[#3f3f46]"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onTogglePlay}
            title="Play / Stop (Enter)"
            className={`px-2 py-0.5 rounded flex items-center gap-1 font-semibold ${
              isPlaying
                ? 'bg-[#dc2626] text-white'
                : 'bg-[#2d82c7] hover:bg-[#3b94dc] text-white'
            }`}
          >
            {isPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>
          <button
            onClick={() => onSetFrame(Math.min(totalFrames, currentFrame + 1))}
            title="Frame Successivo ( . )"
            className="p-1 rounded hover:bg-[#3f3f46]"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSetFrame(project.settings.stopFrame)}
            title="Ultimo Frame"
            className="p-1 rounded hover:bg-[#3f3f46]"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleLoop}
            title="Loop"
            className={`p-1 rounded ${
              loop ? 'bg-[#2d82c7]/40 text-[#93c5fd]' : 'text-[#8e8e98] hover:bg-[#3f3f46]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Frame / Start / Stop / FPS (exact Harmony controls!) */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-[#44444a]">
          <span className="text-[#93939b]">Frame</span>
          <input
            type="number"
            min={1}
            max={totalFrames}
            value={currentFrame}
            onChange={(e) =>
              onSetFrame(Math.max(1, Math.min(totalFrames, Number(e.target.value) || 1)))
            }
            className="w-11 bg-[#1b1b1e] border border-[#3d3d45] rounded px-1 py-0 text-center font-mono text-[#49a4ec]"
          />
          <span className="text-[#93939b]">Start</span>
          <input
            type="number"
            min={1}
            max={totalFrames}
            value={project.settings.startFrame}
            onChange={(e) =>
              onChangeRange(
                Math.max(1, Math.min(project.settings.stopFrame, Number(e.target.value) || 1)),
                project.settings.stopFrame
              )
            }
            className="w-10 bg-[#1b1b1e] border border-[#3d3d45] rounded px-1 py-0 text-center font-mono"
          />
          <span className="text-[#93939b]">Stop</span>
          <input
            type="number"
            min={1}
            max={totalFrames}
            value={project.settings.stopFrame}
            onChange={(e) =>
              onChangeRange(
                project.settings.startFrame,
                Math.max(project.settings.startFrame, Math.min(totalFrames, Number(e.target.value) || totalFrames))
              )
            }
            className="w-10 bg-[#1b1b1e] border border-[#3d3d45] rounded px-1 py-0 text-center font-mono"
          />
          <span className="text-[#93939b]">FPS</span>
          <select
            value={project.settings.fps}
            onChange={(e) => onChangeFps(Number(e.target.value))}
            className="bg-[#1b1b1e] border border-[#3d3d45] rounded px-1 py-0 font-mono text-[11px]"
          >
            {[12, 15, 24, 30, 60].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Harmony Keyframe & Drawing Exposure Shortcuts */}
        <div className="flex items-center gap-1 pr-2 border-r border-[#44444a]">
          <button
            onClick={() => selectedLayerId && onInsertKeyframe(selectedLayerId, currentFrame)}
            disabled={!selectedLayerId}
            title="Insert Keyframe (F6)"
            className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#f87171] disabled:opacity-35"
          >
            +KF (F6)
          </button>
          <button
            onClick={() => selectedLayerId && onRemoveKeyframe(selectedLayerId, currentFrame)}
            disabled={!selectedLayerId}
            title="Delete Keyframe (F7)"
            className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#a6a6b0] disabled:opacity-35"
          >
            -KF
          </button>
          <button
            onClick={() => selectedLayerId && onExtendExposure(selectedLayerId, currentFrame)}
            disabled={!selectedLayerId}
            title="Extend Exposure fino al frame corrente (F5)"
            className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#93c5fd] disabled:opacity-35"
          >
            F5 Exp
          </button>
          <button
            onClick={onDuplicateDrawing}
            disabled={!selectedLayerId}
            title="Duplicate Drawing (Alt+Shift+D)"
            className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#d6d6da] disabled:opacity-35"
          >
            Dup Draw
          </button>
          <button
            onClick={onCreateEmptyDrawing}
            disabled={!selectedLayerId}
            title="Create Empty Drawing (Alt+Shift+R)"
            className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#d6d6da] disabled:opacity-35"
          >
            Empty
          </button>
          <button
            onClick={() => selectedLayerId && onClearExposure(selectedLayerId, currentFrame)}
            disabled={!selectedLayerId}
            title="Rimuovi esposizione su questo frame"
            className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#a1a1aa] disabled:opacity-35"
          >
            Clear
          </button>
        </div>

        {/* Scene Markers & Audio (Manual p.13 & p.28!) */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setMkStart(currentFrame);
              setMkEnd(Math.min(totalFrames, currentFrame + 15));
              setShowMarkerPrompt(!showMarkerPrompt);
            }}
            title="Aggiungi Scene Marker (Workflow 2 Manuale p.13: separa clip come Idle, Walk, Jump)"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#fcd34d]"
          >
            <Bookmark className="w-3 h-3" /> +Marker
          </button>
          <button
            onClick={() => audioInputRef.current?.click()}
            title="Importa traccia Audio (.mp3/.wav) per lip-sync e timing (Manuale p.28)"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3d3d45] text-[#f472b6]"
          >
            <Volume2 className="w-3 h-3" /> +Audio
          </button>
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportAudio(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Inline Scene Marker Creator */}
      {showMarkerPrompt && (
        <div className="bg-[#232329] border-b border-[#3f3f4a] px-3 py-1 flex items-center gap-2 text-[11px] shrink-0">
          <span className="text-[#fcd34d] font-semibold">Nuovo Scene Marker (Clip):</span>
          <input
            type="text"
            value={mkName}
            onChange={(e) => setMkName(e.target.value)}
            placeholder="Nome clip (es. Jump)"
            className="w-28 bg-[#18181c] border border-[#3d3d45] rounded px-1.5 py-0.5"
          />
          <span>Da</span>
          <input
            type="number"
            min={1}
            max={totalFrames}
            value={mkStart}
            onChange={(e) => setMkStart(Number(e.target.value) || 1)}
            className="w-12 bg-[#18181c] border border-[#3d3d45] rounded px-1 py-0.5"
          />
          <span>A</span>
          <input
            type="number"
            min={1}
            max={totalFrames}
            value={mkEnd}
            onChange={(e) => setMkEnd(Number(e.target.value) || totalFrames)}
            className="w-12 bg-[#18181c] border border-[#3d3d45] rounded px-1 py-0.5"
          />
          <input
            type="color"
            value={mkColor}
            onChange={(e) => setMkColor(e.target.value)}
            className="w-6 h-5 bg-transparent cursor-pointer"
          />
          <button
            onClick={() => {
              if (mkName.trim()) {
                onAddMarker({
                  name: mkName.trim(),
                  startFrame: Math.min(mkStart, mkEnd),
                  endFrame: Math.max(mkStart, mkEnd),
                  color: mkColor,
                });
                setShowMarkerPrompt(false);
              }
            }}
            className="px-2 py-0.5 rounded bg-[#2d82c7] text-white font-semibold"
          >
            Crea
          </button>
          <button
            onClick={() => setShowMarkerPrompt(false)}
            className="px-1.5 py-0.5 text-[#93939b] hover:text-white"
          >
            Annulla
          </button>
        </div>
      )}

      {/* Main Split: Left Layers Tree + Right Exposure & Keyframes Grid */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Layer Controls Column */}
        <div className="w-[270px] border-r border-[#161618] flex flex-col shrink-0 bg-[#252528]">
          {/* Layer Header */}
          <div className="h-[38px] bg-[#2c2c30] border-b border-[#161618] px-2 flex items-center justify-between text-[11px] shrink-0 relative">
            <span className="font-semibold text-[#c8c8ce]">Layers</span>
            <div className="flex items-center gap-1">
              <div className="relative">
                <button
                  onClick={() => setShowAddMenu(!showAddMenu)}
                  title="Aggiungi Livello (Drawing, Peg, Cutter, Game Bone, Bake Group)"
                  className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#2d82c7] hover:bg-[#3a94df] text-white font-semibold"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
                {showAddMenu && (
                  <div className="absolute right-0 top-full mt-1 w-44 bg-[#2a2a2f] border border-[#141416] rounded shadow-xl py-1 z-50">
                    {(
                      [
                        ['drawing', 'Drawing Layer'],
                        ['peg', 'Peg Layer'],
                        ['cutter', 'Cutter (Mask)'],
                        ['gamebone', 'Game Bone Deformer'],
                        ['bake_group', 'Bake_Group (bake_)'],
                      ] as Array<[LayerType, string]>
                    ).map(([t, lbl]) => (
                      <button
                        key={t}
                        onClick={() => {
                          onAddLayer(t);
                          setShowAddMenu(false);
                        }}
                        className="w-full px-2.5 py-1 text-left text-[11px] hover:bg-[#2d82c7] flex items-center gap-2"
                      >
                        {layerIcon(t)}
                        <span>{lbl}</span>
                      </button>
                    ))}
                    <div className="h-px bg-[#3e3e45] my-1" />
                    <button
                      onClick={() => {
                        onAddParentPeg();
                        setShowAddMenu(false);
                      }}
                      className="w-full px-2.5 py-1 text-left text-[11px] hover:bg-[#2d82c7] text-[#86efac]"
                    >
                      + Parent Peg (Ctrl+P)
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={() => selectedLayerId && onNudgeZ(selectedLayerId, 0.05)}
                disabled={!selectedLayerId}
                title="Avvicina in Z (Alt+Down): porta il livello davanti"
                className="p-0.5 rounded hover:bg-[#3e3e46] disabled:opacity-35"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                onClick={() => selectedLayerId && onNudgeZ(selectedLayerId, -0.05)}
                disabled={!selectedLayerId}
                title="Allontana in Z (Alt+Up): sposta il livello dietro"
                className="p-0.5 rounded hover:bg-[#3e3e46] disabled:opacity-35"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                onClick={() => selectedLayerId && onDeleteLayer(selectedLayerId)}
                disabled={!selectedLayerId}
                title="Elimina livello selezionato"
                className="p-0.5 rounded hover:bg-[#7f1d1d] text-[#fca5a5] disabled:opacity-35"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Layer Rows */}
          <div className="flex-1 overflow-y-auto">
            {rows.map(({ layer, depth, hasChildren }) => {
              const isSel = layer.id === selectedLayerId;
              return (
                <div
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  style={{ height: ROW_H }}
                  className={`px-1.5 flex items-center gap-1 border-b border-[#1d1d20] cursor-pointer text-[11px] ${
                    layer.isAnchor
                      ? isSel
                        ? 'bg-[#991b1b] text-white'
                        : 'bg-[#5c1d1d]/75 text-[#fecaca] hover:bg-[#7f1d1d]/80'
                      : isSel
                        ? 'bg-[#2d82c7]/45 text-white'
                        : 'hover:bg-[#303036] text-[#d2d2d8]'
                  }`}
                >
                  {/* Visibility */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerProp(layer.id, 'visible');
                    }}
                    className={`p-0.5 ${layer.visible ? 'text-[#c8c8ce]' : 'text-[#5a5a63]'}`}
                    title="Visibilità"
                  >
                    {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>

                  {/* Lock */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerProp(layer.id, 'locked');
                    }}
                    className={`p-0.5 ${layer.locked ? 'text-[#facc15]' : 'text-[#55555e]'}`}
                    title="Blocca livello"
                  >
                    {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>

                  {/* Onion Skin per layer */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerProp(layer.id, 'onionSkin');
                    }}
                    className={`p-0.5 ${layer.onionSkin ? 'text-[#60a5fa]' : 'text-[#4e4e57]'}`}
                    title="Includi in Onion Skin"
                  >
                    <Layers className="w-3 h-3" />
                  </button>

                  {/* Tree Indent + Collapse */}
                  <div
                    className="flex items-center gap-1 flex-1 min-w-0"
                    style={{ paddingLeft: depth * 12 }}
                  >
                    {hasChildren ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLayerProp(layer.id, 'collapsed');
                        }}
                        className="text-[#9a9aa4] hover:text-white"
                      >
                        {layer.collapsed ? (
                          <ChevronTree className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    ) : (
                      <span className="w-3 shrink-0" />
                    )}
                    {layerIcon(layer.type)}
                    <span className="truncate font-medium">{layer.name}</span>
                  </div>

                  {layer.isAnchor && (
                    <span title="Anchor Unity" className="shrink-0">
                      <Anchor className="w-3 h-3 text-[#fca5a5]" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Scrollable Frame Grid */}
        <div className="flex-1 overflow-auto relative bg-[#202023]">
          <div style={{ width: totalFrames * CELL_W + 24, minHeight: '100%' }} className="relative">
            {/* Scene Markers Track + Frame Ruler (sticky top) */}
            <div className="sticky top-0 z-20 bg-[#2c2c30] border-b border-[#161618]">
              {/* Scene Markers Bar (Manual p.13!) */}
              <div className="h-[16px] relative border-b border-[#1d1d21] bg-[#242428]">
                {project.markers.map((mk) => {
                  const left = (mk.startFrame - 1) * CELL_W;
                  const width = Math.max(CELL_W, (mk.endFrame - mk.startFrame + 1) * CELL_W);
                  return (
                    <div
                      key={mk.id}
                      style={{ left, width, backgroundColor: mk.color }}
                      onClick={() => onPlayMarkerClip(mk)}
                      title={`Scene Marker "${mk.name}" (Fr ${mk.startFrame}-${mk.endFrame}) — Clicca per impostare il range e riprodurre`}
                      className="absolute top-0.5 bottom-0.5 rounded-[2px] px-1 flex items-center justify-between text-[9px] font-bold text-[#111] cursor-pointer overflow-hidden shadow-sm hover:brightness-110"
                    >
                      <span className="truncate">{mk.name}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteMarker(mk.id);
                        }}
                        className="ml-1 opacity-60 hover:opacity-100 text-[9px]"
                        title="Rimuovi Scene Marker"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Frame Number Ruler */}
              <div
                className="h-[21px] relative flex cursor-ew-resize"
                onPointerDown={(e) => {
                  scrubbingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleRulerPointer(e);
                }}
                onPointerMove={(e) => {
                  if (scrubbingRef.current) handleRulerPointer(e);
                }}
                onPointerUp={() => {
                  scrubbingRef.current = false;
                }}
              >
                {framesArr.map((f) => {
                  const isRange =
                    f >= project.settings.startFrame && f <= project.settings.stopFrame;
                  const showNum = f === 1 || f % 5 === 0;
                  return (
                    <div
                      key={f}
                      style={{ width: CELL_W }}
                      className={`h-full border-r border-[#33333a] flex items-end justify-center pb-0.5 text-[9px] font-mono shrink-0 ${
                        isRange ? 'text-[#c8c8d0]' : 'text-[#62626c] bg-[#1a1a1d]'
                      }`}
                    >
                      {showNum ? f : ''}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Layer Exposure & Keyframe Cells */}
            <div className="relative">
              {rows.map(({ layer }) => {
                const isSel = layer.id === selectedLayerId;
                const kfByFrame = new Map(layer.keyframes.map((k) => [k.frame, k]));
                const sortedKfFrames = [...layer.keyframes]
                  .map((k) => k.frame)
                  .sort((a, b) => a - b);

                return (
                  <div
                    key={layer.id}
                    style={{ height: ROW_H }}
                    className={`relative flex border-b border-[#19191c] ${
                      isSel ? 'bg-[#28323e]' : 'bg-[#222226]'
                    }`}
                  >
                    {/* Interpolation Tween Lines between consecutive keyframes */}
                    {sortedKfFrames.map((f1, i) => {
                      if (i === sortedKfFrames.length - 1) return null;
                      const f2 = sortedKfFrames[i + 1];
                      const kf1 = kfByFrame.get(f1);
                      if (!kf1 || kf1.easing === 'constant') return null;
                      const left = (f1 - 1) * CELL_W + CELL_W / 2;
                      const width = (f2 - f1) * CELL_W;
                      return (
                        <div
                          key={`tw_${f1}_${f2}`}
                          style={{ left, width }}
                          className="absolute top-1/2 -translate-y-1/2 h-[2px] bg-[#60a5fa]/70 pointer-events-none z-10"
                        />
                      );
                    })}

                    {/* Audio Waveform Bar */}
                    {layer.type === 'audio' && layer.audioWaveform && (
                      <div
                        style={{
                          left: ((layer.audioStartFrame ?? 1) - 1) * CELL_W,
                          width: Math.max(CELL_W * 12, layer.audioWaveform.length * 4),
                        }}
                        className="absolute top-0.5 bottom-0.5 bg-[#8a3b64]/60 border border-[#f472b6]/60 rounded-sm flex items-center px-1 gap-px overflow-hidden pointer-events-none"
                      >
                        {layer.audioWaveform.slice(0, 80).map((amp, idx) => (
                          <div
                            key={idx}
                            style={{ height: `${Math.max(15, amp * 100)}%` }}
                            className="w-[2px] bg-[#fbcfe8] shrink-0"
                          />
                        ))}
                      </div>
                    )}

                    {/* Individual Frame Cells */}
                    {framesArr.map((f) => {
                      const kf = kfByFrame.get(f);
                      const expId =
                        layer.type === 'drawing' ? getExposedDrawingId(layer, f) : null;
                      const isExplicitDrawStart =
                        layer.type === 'drawing' && layer.exposure && f in layer.exposure && layer.exposure[f] !== '';

                      return (
                        <div
                          key={f}
                          style={{ width: CELL_W }}
                          onClick={() => {
                            onSelectLayer(layer.id);
                            onSetFrame(f);
                          }}
                          onDoubleClick={() => {
                            onSelectLayer(layer.id);
                            onSetFrame(f);
                            if (kf) onRemoveKeyframe(layer.id, f);
                            else onInsertKeyframe(layer.id, f);
                          }}
                          className={`h-full border-r border-[#2d2d33] relative flex items-center justify-center shrink-0 cursor-pointer ${
                            expId
                              ? isSel
                                ? 'bg-[#3c4d60]/70'
                                : 'bg-[#35353d]'
                              : ''
                          }`}
                        >
                          {/* Drawing Substitution Start Marker */}
                          {isExplicitDrawStart && (
                            <span
                              title={`Drawing "${layer.drawings?.[expId ?? '']?.name ?? expId}"`}
                              className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#60a5fa]"
                            />
                          )}

                          {/* Keyframe Dot (Red = Motion, Blue Square = Constant / Stop-Motion) */}
                          {kf && (
                            <span
                              title={`Keyframe Fr ${f} (${kf.easing}) — Doppio click per rimuovere`}
                              className={`z-10 ${
                                kf.easing === 'constant'
                                  ? 'w-2 h-2 bg-[#38bdf8] border border-white/80'
                                  : 'w-2.5 h-2.5 rounded-full bg-[#ef4444] border border-white/80 shadow'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Classic Harmony Red Playhead Bar */}
            <div
              style={{ left: (currentFrame - 1) * CELL_W + CELL_W / 2 - 1 }}
              className="absolute top-[16px] bottom-0 w-[2px] bg-[#ef4444] pointer-events-none z-30"
            >
              <div className="w-3 h-3 -ml-[5px] -mt-0.5 bg-[#ef4444] rounded-b-sm shadow" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
