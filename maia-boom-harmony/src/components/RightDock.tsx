import React, { useState, useRef, useEffect } from 'react';
import {
  Palette as PaletteIcon,
  Sliders,
  Images,
  Settings2,
  Tags,
  Plus,
  Copy,
  Trash2,
  Files,
  Anchor,
  Scissors,
  Check,
} from 'lucide-react';
import {
  ColorPot,
  Drawing,
  HarmonyProject,
  Layer,
  PivotMode,
  ToolSettings,
  ToolType,
  Transform2D,
} from '../types/harmony';
import { drawStroke, getDrawingBounds, getExposedDrawingId } from '../engine/animationEngine';

export type RightTab = 'colour' | 'tool' | 'substitutions' | 'properties' | 'metadata';

interface Props {
  activeTab: RightTab;
  onChangeTab: (tab: RightTab) => void;
  project: HarmonyProject;
  selectedLayer: Layer | null;
  currentFrame: number;
  activeTool: ToolType;
  toolSettings: ToolSettings;
  currentTransform: Transform2D;
  onChangeToolSettings: (patch: Partial<ToolSettings>) => void;
  onSelectPalette: (paletteId: string) => void;
  onSelectColor: (colorId: string) => void;
  onUpdateColorPot: (paletteId: string, colorId: string, patch: Partial<ColorPot>) => void;
  onAddColorPot: (paletteId: string) => void;
  onDeleteColorPot: (paletteId: string, colorId: string) => void;
  onClonePalette: (paletteId: string) => void;
  onDuplicatePalette: (paletteId: string) => void;
  onCreatePalette: () => void;
  onDeletePalette: (paletteId: string) => void;
  onSwapDrawing: (layerId: string, drawingId: string) => void;
  onCreateEmptyDrawing: () => void;
  onDuplicateDrawing: () => void;
  onUpdateLayerProps: (layerId: string, patch: Partial<Layer>) => void;
  onChangeTransformField: (field: keyof Transform2D, value: number) => void;
  onAddSceneMetadata: (key: string, value: string) => void;
  onUpdateSceneMetadata: (id: string, value: string) => void;
  onDeleteSceneMetadata: (id: string) => void;
  onAddNodeMetadata: (layerId: string, key: string, value: string) => void;
  onUpdateNodeMetadata: (layerId: string, id: string, value: string) => void;
  onDeleteNodeMetadata: (layerId: string, id: string) => void;
}

// Mini Thumbnail Renderer for Drawing Substitutions Panel
const DrawingThumb: React.FC<{
  drawing: Drawing;
  project: HarmonyProject;
  active: boolean;
  onClick: () => void;
}> = ({ drawing, project, active, onClick }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    const b = getDrawingBounds(drawing);
    if (!b) return;
    const bw = Math.max(10, b.maxX - b.minX);
    const bh = Math.max(10, b.maxY - b.minY);
    const scale = Math.min((c.width - 12) / bw, (c.height - 12) / bh);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-(b.minX + b.maxX) / 2, -(b.minY + b.maxY) / 2);
    for (const s of drawing.strokes) {
      drawStroke(ctx, s, project.palettes, project.activePaletteId);
    }
    ctx.restore();
  }, [drawing, project.palettes, project.activePaletteId]);

  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center p-1 rounded border transition-colors ${
        active
          ? 'bg-[#2d82c7]/30 border-[#49a4ec]'
          : 'bg-[#1f1f23] border-[#3a3a42] hover:border-[#60606b]'
      }`}
    >
      <canvas ref={ref} width={76} height={64} className="checkerboard rounded-sm" />
      <span className="text-[10px] mt-1 truncate max-w-[76px] text-[#e0e0e6]">
        {drawing.name}
      </span>
    </button>
  );
};

export const RightDock: React.FC<Props> = ({
  activeTab,
  onChangeTab,
  project,
  selectedLayer,
  currentFrame,
  activeTool,
  toolSettings,
  currentTransform,
  onChangeToolSettings,
  onSelectPalette,
  onSelectColor,
  onUpdateColorPot,
  onAddColorPot,
  onDeleteColorPot,
  onClonePalette,
  onDuplicatePalette,
  onCreatePalette,
  onDeletePalette,
  onSwapDrawing,
  onCreateEmptyDrawing,
  onDuplicateDrawing,
  onUpdateLayerProps,
  onChangeTransformField,
  onAddSceneMetadata,
  onUpdateSceneMetadata,
  onDeleteSceneMetadata,
  onAddNodeMetadata,
  onUpdateNodeMetadata,
  onDeleteNodeMetadata,
}) => {
  const [newSceneMetaKey, setNewSceneMetaKey] = useState('game.');
  const [newSceneMetaVal, setNewSceneMetaVal] = useState('');
  const [newNodeMetaKey, setNewNodeMetaKey] = useState('game.');
  const [newNodeMetaVal, setNewNodeMetaVal] = useState('');

  const activePalette =
    project.palettes.find((p) => p.id === project.activePaletteId) ?? project.palettes[0];

  const tabs: Array<{ id: RightTab; label: string; icon: React.ReactNode }> = [
    { id: 'colour', label: 'Colour', icon: <PaletteIcon className="w-3 h-3" /> },
    { id: 'tool', label: 'Tool', icon: <Sliders className="w-3 h-3" /> },
    { id: 'substitutions', label: 'Subs', icon: <Images className="w-3 h-3" /> },
    { id: 'properties', label: 'Props', icon: <Settings2 className="w-3 h-3" /> },
    { id: 'metadata', label: 'Meta', icon: <Tags className="w-3 h-3" /> },
  ];

  const drawingLayer =
    selectedLayer?.type === 'drawing'
      ? selectedLayer
      : project.layers.find((l) => l.parentId === selectedLayer?.id && l.type === 'drawing') ?? null;

  const exposedDrawingId = drawingLayer ? getExposedDrawingId(drawingLayer, currentFrame) : null;

  return (
    <aside className="w-[290px] bg-[#2b2b2e] border-l border-[#161618] flex flex-col shrink-0 min-h-0">
      {/* Harmony-style Panel Tabs */}
      <div className="h-7 bg-[#232326] border-b border-[#161618] flex items-center px-1 gap-0.5 shrink-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => onChangeTab(t.id)}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded-t-[3px] transition-colors ${
              activeTab === t.id
                ? 'bg-[#2b2b2e] text-white font-semibold border-t border-x border-[#44444a]'
                : 'text-[#9d9da6] hover:text-white hover:bg-[#313136]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3 min-h-0">
        {/* === COLOUR VIEW (Manual p.18-19: Scene Palettes, Clone Palette Variations, Colour Pots) === */}
        {activeTab === 'colour' && activePalette && (
          <div className="space-y-2.5">
            {/* Scene Palettes List */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#b8b8c2]">
                  Scene Palettes
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={onCreatePalette}
                    title="Nuova Palette"
                    className="p-1 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3e3e46]"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => onClonePalette(activePalette.id)}
                    title="Clone Palette (Manuale p.18): crea una variazione colore collegata agli stessi Color ID!"
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2d82c7]/30 hover:bg-[#2d82c7]/50 border border-[#49a4ec]/50 text-[10px] text-[#bfdbfe]"
                  >
                    <Copy className="w-2.5 h-2.5" /> Clone
                  </button>
                  <button
                    onClick={() => onDuplicatePalette(activePalette.id)}
                    title="Duplicate Palette (crea nuovi Color ID indipendenti)"
                    className="p-1 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3e3e46]"
                  >
                    <Files className="w-3 h-3" />
                  </button>
                  {project.palettes.length > 1 && (
                    <button
                      onClick={() => onDeletePalette(activePalette.id)}
                      title="Elimina Palette"
                      className="p-1 rounded bg-[#222226] hover:bg-[#7f1d1d] border border-[#3e3e46] text-[#fca5a5]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-[#1e1e21] border border-[#3a3a42] rounded overflow-hidden">
                {project.palettes.map((pal) => {
                  const isActive = pal.id === project.activePaletteId;
                  return (
                    <button
                      key={pal.id}
                      onClick={() => onSelectPalette(pal.id)}
                      className={`w-full px-2 py-1.5 text-left flex items-center justify-between text-[11px] border-b border-[#29292e] last:border-b-0 ${
                        isActive
                          ? 'bg-[#2d82c7] text-white font-semibold'
                          : 'text-[#d0d0d6] hover:bg-[#2d2d33]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Check
                          className={`w-3 h-3 shrink-0 ${
                            isActive ? 'opacity-100' : 'opacity-20'
                          }`}
                        />
                        <span className="truncate">{pal.name}</span>
                      </span>
                      {pal.clonedFromId && (
                        <span className="text-[9px] px-1 rounded bg-black/25 text-[#fde68a]">
                          Clone
                        </span>
                      )}
                      {pal.isDuplicate && (
                        <span className="text-[9px] px-1 rounded bg-black/25 text-[#a1a1aa]">
                          Dup
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#8d8d98] mt-1 leading-tight">
                Suggerimento: clicca su una palette clonata (es. <em>Autumn</em>) per cambiare tutti i colori del personaggio in tempo reale!
              </p>
            </div>

            {/* Colour Pots List */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#b8b8c2]">
                  Colour Pots ({activePalette.colors.length})
                </span>
                <button
                  onClick={() => onAddColorPot(activePalette.id)}
                  title="Aggiungi nuovo Colour Pot"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3e3e46] text-[10px]"
                >
                  <Plus className="w-3 h-3" /> Colore
                </button>
              </div>

              <div className="bg-[#1e1e21] border border-[#3a3a42] rounded divide-y divide-[#29292e] max-h-[340px] overflow-y-auto">
                {activePalette.colors.map((pot) => {
                  const isSel = pot.id === project.activeColorId;
                  return (
                    <div
                      key={pot.id}
                      onClick={() => onSelectColor(pot.id)}
                      className={`px-2 py-1 flex items-center gap-2 cursor-pointer ${
                        isSel ? 'bg-[#2d82c7]/40' : 'hover:bg-[#2a2a30]'
                      }`}
                    >
                      <label
                        className="relative w-7 h-5 rounded-sm border border-[#111] ring-1 ring-white/20 shrink-0 cursor-pointer checkerboard overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                        title="Clicca per modificare il colore (aggiorna tutto il personaggio!)"
                      >
                        <div
                          className="w-full h-full"
                          style={{
                            background:
                              pot.type === 'gradient' && pot.gradientEnd
                                ? `linear-gradient(90deg, ${pot.color}, ${pot.gradientEnd})`
                                : pot.color,
                            opacity: pot.alpha,
                          }}
                        />
                        <input
                          type="color"
                          value={pot.color}
                          onChange={(e) =>
                            onUpdateColorPot(activePalette.id, pot.id, {
                              color: e.target.value,
                            })
                          }
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                      </label>

                      <input
                        type="text"
                        value={pot.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateColorPot(activePalette.id, pot.id, {
                            name: e.target.value,
                          })
                        }
                        className="flex-1 min-w-0 bg-transparent text-[11px] text-[#e4e4e8] focus:bg-[#141416] focus:outline-none px-1 rounded"
                      />

                      <input
                        type="number"
                        min={0}
                        max={100}
                        title="Opacità %"
                        value={Math.round(pot.alpha * 100)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateColorPot(activePalette.id, pot.id, {
                            alpha: Math.max(0, Math.min(1, Number(e.target.value) / 100)),
                          })
                        }
                        className="w-10 bg-[#151518] border border-[#34343c] rounded px-1 text-[10px] text-right"
                      />

                      {activePalette.colors.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteColorPot(activePalette.id, pot.id);
                          }}
                          className="p-0.5 text-[#8c8c96] hover:text-[#f87171]"
                          title="Elimina colore"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* === TOOL PROPERTIES === */}
        {activeTab === 'tool' && (
          <div className="space-y-3">
            <div className="bg-[#232327] border border-[#3a3a42] rounded p-2 space-y-2">
              <div className="text-[11px] font-bold text-[#49a4ec] uppercase tracking-wider">
                Tool: {activeTool}
              </div>

              {(activeTool === 'brush' ||
                activeTool === 'pencil' ||
                activeTool === 'line' ||
                activeTool === 'rect' ||
                activeTool === 'ellipse') && (
                <>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>Spessore tratto</span>
                      <span className="font-mono">
                        {activeTool === 'brush'
                          ? toolSettings.brushSize
                          : toolSettings.pencilSize}{' '}
                        px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={60}
                      value={
                        activeTool === 'brush'
                          ? toolSettings.brushSize
                          : toolSettings.pencilSize
                      }
                      onChange={(e) =>
                        onChangeToolSettings(
                          activeTool === 'brush'
                            ? { brushSize: Number(e.target.value) }
                            : { pencilSize: Number(e.target.value) }
                        )
                      }
                      className="w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>Stabilizer (Fluidità)</span>
                      <span className="font-mono">{toolSettings.stabilizer}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      value={toolSettings.stabilizer}
                      onChange={(e) =>
                        onChangeToolSettings({ stabilizer: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>Opacità tratto</span>
                      <span className="font-mono">
                        {Math.round(toolSettings.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(toolSettings.opacity * 100)}
                      onChange={(e) =>
                        onChangeToolSettings({ opacity: Number(e.target.value) / 100 })
                      }
                      className="w-full"
                    />
                  </label>
                </>
              )}

              {(activeTool === 'rect' || activeTool === 'ellipse') && (
                <div className="flex items-center gap-3 pt-1">
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={toolSettings.strokeShape}
                      onChange={(e) =>
                        onChangeToolSettings({ strokeShape: e.target.checked })
                      }
                    />
                    Bordo
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={toolSettings.fillShape}
                      onChange={(e) =>
                        onChangeToolSettings({ fillShape: e.target.checked })
                      }
                    />
                    Riempimento
                  </label>
                </div>
              )}

              {activeTool === 'eraser' && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Raggio Gomma</span>
                    <span className="font-mono">{toolSettings.eraserSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={80}
                    value={toolSettings.eraserSize}
                    onChange={(e) =>
                      onChangeToolSettings({ eraserSize: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </label>
              )}

              {activeTool === 'text' && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Dimensione Testo</span>
                    <span className="font-mono">{toolSettings.fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={120}
                    value={toolSettings.fontSize}
                    onChange={(e) =>
                      onChangeToolSettings({ fontSize: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </label>
              )}

              {activeTool === 'gamebone' && (
                <div className="space-y-1.5 text-[11px]">
                  <p className="text-[#a6a6b0]">
                    Modalità Game Bone (Manuale p.11 — Linear Skinning compatibile Unity):
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => onChangeToolSettings({ boneEditMode: 'pose' })}
                      className={`py-1 rounded border ${
                        toolSettings.boneEditMode === 'pose'
                          ? 'bg-[#65a30d] border-[#84cc16] text-white font-semibold'
                          : 'bg-[#1e1e22] border-[#3d3d44]'
                      }`}
                    >
                      Pose (Ruota)
                    </button>
                    <button
                      onClick={() => onChangeToolSettings({ boneEditMode: 'rig' })}
                      className={`py-1 rounded border ${
                        toolSettings.boneEditMode === 'rig'
                          ? 'bg-[#7c3aed] border-[#a78bfa] text-white font-semibold'
                          : 'bg-[#1e1e22] border-[#3d3d44]'
                      }`}
                    >
                      Rig (Disegna)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Onion Skin Settings */}
            <div className="bg-[#232327] border border-[#3a3a42] rounded p-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold">Onion Skin</span>
                <input
                  type="checkbox"
                  checked={toolSettings.onionSkinEnabled}
                  onChange={(e) =>
                    onChangeToolSettings({ onionSkinEnabled: e.target.checked })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="space-y-0.5">
                  <span className="text-[#f87171]">Prec. (Rosso)</span>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={toolSettings.onionSkinPrev}
                    onChange={(e) =>
                      onChangeToolSettings({
                        onionSkinPrev: Math.max(0, Math.min(8, Number(e.target.value))),
                      })
                    }
                    className="w-full bg-[#1a1a1d] border border-[#3c3c44] rounded px-1.5 py-0.5"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[#4ade80]">Succ. (Verde)</span>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={toolSettings.onionSkinNext}
                    onChange={(e) =>
                      onChangeToolSettings({
                        onionSkinNext: Math.max(0, Math.min(8, Number(e.target.value))),
                      })
                    }
                    className="w-full bg-[#1a1a1d] border border-[#3c3c44] rounded px-1.5 py-0.5"
                  />
                </label>
              </div>
            </div>

            {/* Quick Transform Sliders */}
            {selectedLayer && selectedLayer.type !== 'audio' && (
              <div className="bg-[#232327] border border-[#3a3a42] rounded p-2 space-y-1.5">
                <div className="text-[11px] font-semibold text-[#c5c5ce]">
                  Transform ({selectedLayer.name})
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {(
                    [
                      ['Pos X', 'x', 1],
                      ['Pos Y', 'y', 1],
                      ['Pos Z', 'z', 0.05],
                      ['Angle °', 'rotation', 1],
                      ['Scale X', 'scaleX', 0.05],
                      ['Scale Y', 'scaleY', 0.05],
                      ['Skew °', 'skewX', 1],
                      ['Opacity', 'opacity', 0.05],
                    ] as Array<[string, keyof Transform2D, number]>
                  ).map(([lbl, key, step]) => (
                    <label key={key} className="space-y-0.5">
                      <span className="text-[10px] text-[#93939b]">{lbl}</span>
                      <input
                        type="number"
                        step={step}
                        value={Number(currentTransform[key].toFixed(2))}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) onChangeTransformField(key, v);
                        }}
                        className="w-full bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-0.5 text-[11px]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* === DRAWING SUBSTITUTIONS (Harmony Library Swapper!) === */}
        {activeTab === 'substitutions' && (
          <div className="space-y-2.5">
            {!drawingLayer ? (
              <p className="text-[11px] text-[#93939b] p-2">
                Seleziona un livello <strong>Drawing</strong> nella Timeline (es. <em>Eyes</em>) per vedere e scambiare i suoi disegni (Drawing Substitutions).
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-[#e4e4e8]">
                      {drawingLayer.name}
                    </div>
                    <div className="text-[10px] text-[#93939b]">
                      Frame {currentFrame} · Esposto:{' '}
                      <strong className="text-[#49a4ec]">
                        {exposedDrawingId
                          ? drawingLayer.drawings?.[exposedDrawingId]?.name ?? exposedDrawingId
                          : 'Vuoto'}
                      </strong>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={onCreateEmptyDrawing}
                      title="Crea nuovo disegno vuoto (Alt+Shift+R)"
                      className="px-1.5 py-1 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3e3e46] text-[10px]"
                    >
                      + Vuoto
                    </button>
                    <button
                      onClick={onDuplicateDrawing}
                      title="Duplica disegno corrente (Alt+Shift+D)"
                      className="px-1.5 py-1 rounded bg-[#222226] hover:bg-[#3a3a42] border border-[#3e3e46] text-[10px]"
                    >
                      Duplica
                    </button>
                  </div>
                </div>

                {/* Classic Harmony Drawing Substitution Scrubber */}
                {drawingLayer.drawingOrder && drawingLayer.drawingOrder.length > 0 && (
                  <div className="bg-[#222226] border border-[#3a3a42] rounded p-2">
                    <div className="flex justify-between text-[10px] text-[#9a9aa4] mb-1">
                      <span>Scrub Substitution ( [ / ] )</span>
                      <span>
                        {Math.max(
                          0,
                          drawingLayer.drawingOrder.indexOf(exposedDrawingId ?? '') + 1
                        )}{' '}
                        / {drawingLayer.drawingOrder.length}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={drawingLayer.drawingOrder.length}
                      value={
                        exposedDrawingId
                          ? drawingLayer.drawingOrder.indexOf(exposedDrawingId) + 1
                          : 0
                      }
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        if (idx === 0) onSwapDrawing(drawingLayer.id, '');
                        else onSwapDrawing(drawingLayer.id, drawingLayer.drawingOrder![idx - 1]);
                      }}
                      className="w-full"
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => onSwapDrawing(drawingLayer.id, '')}
                    className={`flex flex-col items-center justify-center p-1 rounded border h-[88px] text-[10px] ${
                      !exposedDrawingId
                        ? 'bg-[#2d82c7]/30 border-[#49a4ec] text-white'
                        : 'bg-[#1f1f23] border-[#3a3a42] text-[#8c8c96] hover:border-[#60606b]'
                    }`}
                  >
                    <span className="text-base">∅</span>
                    <span>Vuoto</span>
                  </button>
                  {(drawingLayer.drawingOrder ?? []).map((did) => {
                    const d = drawingLayer.drawings?.[did];
                    if (!d) return null;
                    return (
                      <DrawingThumb
                        key={did}
                        drawing={d}
                        project={project}
                        active={exposedDrawingId === did}
                        onClick={() => onSwapDrawing(drawingLayer.id, did)}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* === LAYER PROPERTIES (Manual p.11, 12, 14) === */}
        {activeTab === 'properties' && (
          <div className="space-y-3">
            {!selectedLayer ? (
              <p className="text-[11px] text-[#93939b]">
                Seleziona un livello nella Timeline o nella Node View.
              </p>
            ) : (
              <>
                <div className="bg-[#232327] border border-[#3a3a42] rounded p-2 space-y-2">
                  <div className="text-[11px] font-bold text-[#49a4ec] uppercase">
                    Layer Properties ({selectedLayer.type})
                  </div>

                  <label className="block space-y-0.5 text-[11px]">
                    <span className="text-[#93939b]">Nome Livello (usa bake_ per Bake Group)</span>
                    <input
                      type="text"
                      value={selectedLayer.name}
                      onChange={(e) =>
                        onUpdateLayerProps(selectedLayer.id, { name: e.target.value })
                      }
                      className="w-full bg-[#19191c] border border-[#3b3b42] rounded px-2 py-1 text-[11px]"
                    />
                  </label>

                  {/* Pivot Settings (Manual p.14!) */}
                  <div className="space-y-1 pt-1 border-t border-[#34343c]">
                    <div className="text-[11px] font-semibold text-[#c5c5ce]">
                      Pivot Point
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="text-[10px] text-[#93939b]">
                        Pivot X
                        <input
                          type="number"
                          value={Math.round(selectedLayer.pivot.x)}
                          onChange={(e) =>
                            onUpdateLayerProps(selectedLayer.id, {
                              pivot: { ...selectedLayer.pivot, x: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full mt-0.5 bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-0.5 text-[11px] text-white"
                        />
                      </label>
                      <label className="text-[10px] text-[#93939b]">
                        Pivot Y
                        <input
                          type="number"
                          value={Math.round(selectedLayer.pivot.y)}
                          onChange={(e) =>
                            onUpdateLayerProps(selectedLayer.id, {
                              pivot: { ...selectedLayer.pivot, y: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full mt-0.5 bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-0.5 text-[11px] text-white"
                        />
                      </label>
                    </div>
                    <label className="block text-[10px] text-[#93939b] pt-1">
                      Embedded Pivot Option (Manuale p.14)
                      <select
                        value={selectedLayer.pivotMode}
                        onChange={(e) =>
                          onUpdateLayerProps(selectedLayer.id, {
                            pivotMode: e.target.value as PivotMode,
                          })
                        }
                        className="w-full mt-0.5 bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-1 text-[11px] text-white"
                      >
                        <option value="dont_use">Don't Use Embedded Pivot</option>
                        <option value="drawing_layer">Apply Embedded Pivot on Drawing Layer</option>
                        <option value="parent_peg">Apply Embedded Pivot on Parent Peg</option>
                      </select>
                    </label>
                  </div>

                  {/* Separate Position & Anchor Toggle */}
                  <div className="space-y-1.5 pt-1 border-t border-[#34343c] text-[11px]">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedLayer.separatePosition}
                        onChange={(e) =>
                          onUpdateLayerProps(selectedLayer.id, {
                            separatePosition: e.target.checked,
                          })
                        }
                      />
                      <span>Separate Position (Consigliato sui Peg, p.11)</span>
                    </label>

                    <label className="flex items-center gap-2 text-[#fca5a5]">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedLayer.isAnchor)}
                        onChange={(e) =>
                          onUpdateLayerProps(selectedLayer.id, {
                            isAnchor: e.target.checked,
                          })
                        }
                      />
                      <Anchor className="w-3 h-3" />
                      <span>Anchor per Unity (evidenziato in rosso, p.14)</span>
                    </label>
                  </div>

                  {/* Skin Group */}
                  <label className="block text-[10px] text-[#93939b] pt-1 border-t border-[#34343c]">
                    Skin Group (es. Head, Shirt, Pants)
                    <input
                      type="text"
                      value={selectedLayer.skinGroup ?? ''}
                      placeholder="Nessuno"
                      onChange={(e) =>
                        onUpdateLayerProps(selectedLayer.id, { skinGroup: e.target.value })
                      }
                      className="w-full mt-0.5 bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-1 text-[11px] text-white"
                    />
                  </label>
                </div>

                {/* Cutter Options (Manual p.12!) */}
                {selectedLayer.type === 'cutter' && (
                  <div className="bg-[#2a221d] border border-[#c97d32]/60 rounded p-2 space-y-2 text-[11px]">
                    <div className="flex items-center gap-1.5 font-bold text-[#fdba74]">
                      <Scissors className="w-3.5 h-3.5" /> Game Cutter Settings
                    </div>
                    <label className="block text-[10px]">
                      Disegno da tagliare (Target)
                      <select
                        value={selectedLayer.targetLayerId ?? ''}
                        onChange={(e) =>
                          onUpdateLayerProps(selectedLayer.id, {
                            targetLayerId: e.target.value || null,
                          })
                        }
                        className="w-full mt-0.5 bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-1 text-[11px]"
                      >
                        <option value="">-- Seleziona --</option>
                        {project.layers
                          .filter((l) => l.type === 'drawing')
                          .map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block text-[10px]">
                      Maschera (Matte Drawing)
                      <select
                        value={selectedLayer.matteLayerId ?? ''}
                        onChange={(e) =>
                          onUpdateLayerProps(selectedLayer.id, {
                            matteLayerId: e.target.value || null,
                          })
                        }
                        className="w-full mt-0.5 bg-[#19191c] border border-[#3b3b42] rounded px-1.5 py-1 text-[11px]"
                      >
                        <option value="">-- Seleziona --</option>
                        {project.layers
                          .filter((l) => l.type === 'drawing')
                          .map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedLayer.invertedCutter)}
                        onChange={(e) =>
                          onUpdateLayerProps(selectedLayer.id, {
                            invertedCutter: e.target.checked,
                          })
                        }
                      />
                      <span>Inverted Cutter (taglia via la maschera)</span>
                    </label>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* === METADATA EDITOR (Manual p.12: Scene Metadata & Node Metadata with game. prefix) === */}
        {activeTab === 'metadata' && (
          <div className="space-y-3 text-[11px]">
            <p className="text-[10px] text-[#9a9aa6] leading-relaxed">
              <strong>Metadata Editor (Manuale p.12):</strong> usa il prefisso{' '}
              <code className="text-[#49a4ec]">game.</code> per le note esportate in Unity (es.{' '}
              <code>game.Armor001</code>).
            </p>

            {/* Scene Metadata */}
            <div className="bg-[#232327] border border-[#3a3a42] rounded p-2 space-y-2">
              <div className="font-semibold text-[#e4e4e8]">Scene Metadata</div>
              <div className="space-y-1">
                {project.sceneMetadata.map((m) => (
                  <div key={m.id} className="flex items-center gap-1">
                    <span
                      className={`text-[10px] font-mono px-1 rounded truncate max-w-[110px] ${
                        m.key.startsWith('game.')
                          ? 'bg-[#1e3a5f] text-[#93c5fd]'
                          : 'bg-[#323238] text-[#d6d6da]'
                      }`}
                      title={m.key}
                    >
                      {m.key}
                    </span>
                    <input
                      type="text"
                      value={m.value}
                      onChange={(e) => onUpdateSceneMetadata(m.id, e.target.value)}
                      className="flex-1 min-w-0 bg-[#18181b] border border-[#393942] rounded px-1.5 py-0.5 text-[11px]"
                    />
                    <button
                      onClick={() => onDeleteSceneMetadata(m.id)}
                      className="text-[#8e8e98] hover:text-[#f87171]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-1 pt-1">
                <input
                  type="text"
                  value={newSceneMetaKey}
                  onChange={(e) => setNewSceneMetaKey(e.target.value)}
                  placeholder="game.Key"
                  className="w-24 bg-[#18181b] border border-[#393942] rounded px-1.5 py-0.5 text-[10px]"
                />
                <input
                  type="text"
                  value={newSceneMetaVal}
                  onChange={(e) => setNewSceneMetaVal(e.target.value)}
                  placeholder="Valore"
                  className="flex-1 min-w-0 bg-[#18181b] border border-[#393942] rounded px-1.5 py-0.5 text-[10px]"
                />
                <button
                  onClick={() => {
                    if (!newSceneMetaKey.trim()) return;
                    onAddSceneMetadata(newSceneMetaKey.trim(), newSceneMetaVal.trim());
                    setNewSceneMetaKey('game.');
                    setNewSceneMetaVal('');
                  }}
                  className="px-2 py-0.5 rounded bg-[#2d82c7] hover:bg-[#3894df] text-white"
                >
                  +
                </button>
              </div>
            </div>

            {/* Node Metadata */}
            <div className="bg-[#232327] border border-[#3a3a42] rounded p-2 space-y-2">
              <div className="font-semibold text-[#e4e4e8]">
                Node Metadata:{' '}
                <span className="text-[#49a4ec]">
                  {selectedLayer ? selectedLayer.name : 'Nessun livello'}
                </span>
              </div>
              {selectedLayer && (
                <>
                  <div className="space-y-1">
                    {selectedLayer.metadata.map((m) => (
                      <div key={m.id} className="flex items-center gap-1">
                        <span
                          className={`text-[10px] font-mono px-1 rounded truncate max-w-[110px] ${
                            m.key.startsWith('game.')
                              ? 'bg-[#1e3a5f] text-[#93c5fd]'
                              : 'bg-[#323238] text-[#d6d6da]'
                          }`}
                          title={m.key}
                        >
                          {m.key}
                        </span>
                        <input
                          type="text"
                          value={m.value}
                          onChange={(e) =>
                            onUpdateNodeMetadata(selectedLayer.id, m.id, e.target.value)
                          }
                          className="flex-1 min-w-0 bg-[#18181b] border border-[#393942] rounded px-1.5 py-0.5 text-[11px]"
                        />
                        <button
                          onClick={() => onDeleteNodeMetadata(selectedLayer.id, m.id)}
                          className="text-[#8e8e98] hover:text-[#f87171]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1 pt-1">
                    <input
                      type="text"
                      value={newNodeMetaKey}
                      onChange={(e) => setNewNodeMetaKey(e.target.value)}
                      placeholder="game.Armor001"
                      className="w-24 bg-[#18181b] border border-[#393942] rounded px-1.5 py-0.5 text-[10px]"
                    />
                    <input
                      type="text"
                      value={newNodeMetaVal}
                      onChange={(e) => setNewNodeMetaVal(e.target.value)}
                      placeholder="Valore"
                      className="flex-1 min-w-0 bg-[#18181b] border border-[#393942] rounded px-1.5 py-0.5 text-[10px]"
                    />
                    <button
                      onClick={() => {
                        if (!newNodeMetaKey.trim()) return;
                        onAddNodeMetadata(
                          selectedLayer.id,
                          newNodeMetaKey.trim(),
                          newNodeMetaVal.trim()
                        );
                        setNewNodeMetaKey('game.');
                        setNewNodeMetaVal('');
                      }}
                      className="px-2 py-0.5 rounded bg-[#2d82c7] hover:bg-[#3894df] text-white"
                    >
                      +
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
