import React from 'react';
import {
  Undo2,
  Redo2,
  Save,
  Anchor,
  FileSpreadsheet,
  Code2,
  Gamepad2,
  Layers,
  PersonStanding,
  GitBranch,
  KeyRound,
  Square,
  Sliders,
} from 'lucide-react';
import { EasingType, Layer, ToolSettings, Transform2D } from '../types/harmony';

interface Props {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveProject: () => void;
  selectedLayer: Layer | null;
  currentFrame: number;
  currentTransform: Transform2D;
  currentEasing: EasingType;
  toolSettings: ToolSettings;
  showGameToolbar: boolean;
  onChangeToolSettings: (patch: Partial<ToolSettings>) => void;
  onChangeTransformField: (field: keyof Transform2D, value: number) => void;
  onToggleAnchor: () => void;
  onOpenExportSpriteSheet: () => void;
  onExportEaselJS: () => void;
  onOpenPreviewer: () => void;
  onToggleConstantKeyframe: () => void;
  onInsertKeyframe: () => void;
  onAddParentPeg: () => void;
}

export const TopToolbar: React.FC<Props> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSaveProject,
  selectedLayer,
  currentFrame,
  currentTransform,
  currentEasing,
  toolSettings,
  showGameToolbar,
  onChangeToolSettings,
  onChangeTransformField,
  onToggleAnchor,
  onOpenExportSpriteSheet,
  onExportEaselJS,
  onOpenPreviewer,
  onToggleConstantKeyframe,
  onInsertKeyframe,
  onAddParentPeg,
}) => {
  const numInput = (
    label: string,
    field: keyof Transform2D,
    step = 1,
    width = 'w-14'
  ) => (
    <label className="flex items-center gap-1 text-[11px] text-[#a6a6b0]">
      <span className="font-semibold text-[#c5c5cc]">{label}</span>
      <input
        type="number"
        step={step}
        disabled={!selectedLayer || selectedLayer.type === 'audio'}
        value={Number(currentTransform[field].toFixed(2))}
        onChange={(e) => {
          const val = parseFloat(e.target.value);
          if (!Number.isNaN(val)) onChangeTransformField(field, val);
        }}
        className={`${width} bg-[#1e1e21] border border-[#3d3d44] rounded px-1 py-0.5 text-[11px] text-[#e4e4e8] focus:outline-none focus:border-[#49a4ec] disabled:opacity-40`}
      />
    </label>
  );

  return (
    <div className="bg-[#2f2f33] border-b border-[#161618] flex flex-col shrink-0">
      {/* Row 1: Standard + Animate + Game Toolbar */}
      <div className="h-8 px-2 flex items-center gap-1.5 border-b border-[#222225] overflow-x-auto">
        {/* File / Undo-Redo */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-[#44444a]">
          <button
            onClick={onSaveProject}
            title="Salva Progetto (.mbh) — Cmd+S"
            className="p-1 rounded hover:bg-[#3e3e44] text-[#d6d6da]"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Annulla (Undo) — Cmd+Z"
            className="p-1 rounded hover:bg-[#3e3e44] text-[#d6d6da] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Ripeti (Redo) — Cmd+Shift+Z"
            className="p-1 rounded hover:bg-[#3e3e44] text-[#d6d6da] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Animate Mode Toggle (Harmony iconic yellow/red running person!) */}
        <div className="flex items-center gap-1 pr-2 border-r border-[#44444a]">
          <button
            onClick={() =>
              onChangeToolSettings({ animateMode: !toolSettings.animateMode })
            }
            title={
              toolSettings.animateMode
                ? 'Animate Mode ATTIVO (giallo/rosso): le modifiche con Transform creano Keyframe sul frame corrente'
                : 'Animate Mode SPENTO (blu): modifica la posa base (Rigging) senza creare nuovi Keyframe'
            }
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
              toolSettings.animateMode
                ? 'bg-[#c98b18] text-[#111] shadow-inner'
                : 'bg-[#2a4a6e] text-[#cfe8ff]'
            }`}
          >
            <PersonStanding className="w-3.5 h-3.5" />
            <span>{toolSettings.animateMode ? 'Animate' : 'Rig Off'}</span>
          </button>

          <button
            onClick={onAddParentPeg}
            disabled={!selectedLayer}
            title="Add Parent Peg (Ctrl+P): crea un Peg genitore per il livello selezionato"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-[#242428] hover:bg-[#3e3e44] border border-[#44444a] text-[#98d977] disabled:opacity-40"
          >
            <GitBranch className="w-3 h-3" />
            <span>+Peg</span>
          </button>

          <button
            onClick={onInsertKeyframe}
            disabled={!selectedLayer}
            title="Insert Keyframe (F6)"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-[#242428] hover:bg-[#3e3e44] border border-[#44444a] text-[#f87171] disabled:opacity-40"
          >
            <KeyRound className="w-3 h-3" />
            <span>KF</span>
          </button>

          <button
            onClick={() =>
              onChangeToolSettings({
                onionSkinEnabled: !toolSettings.onionSkinEnabled,
              })
            }
            title="Attiva/Disattiva Onion Skin (Alt+O)"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] border ${
              toolSettings.onionSkinEnabled
                ? 'bg-[#2d82c7] border-[#49a4ec] text-white'
                : 'bg-[#242428] border-[#44444a] text-[#c8c8ce] hover:bg-[#3e3e44]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Onion</span>
          </button>
        </div>

        {/* Stabilizer */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-[#44444a]">
          <Sliders className="w-3 h-3 text-[#93939b]" />
          <span className="text-[11px] text-[#a6a6b0]">Stabilizer</span>
          <input
            type="range"
            min={0}
            max={90}
            value={toolSettings.stabilizer}
            onChange={(e) =>
              onChangeToolSettings({ stabilizer: Number(e.target.value) })
            }
            className="w-16 h-1.5"
            title="Stabilizzatore tratto (0 = spento, 90 = molto fluido)"
          />
          <span className="text-[10px] w-6 text-right text-[#d6d6da]">
            {toolSettings.stabilizer}
          </span>
        </div>

        {/* Harmony 22 GAME TOOLBAR (Manual p.14, 15, 17, 19, 20) */}
        {showGameToolbar && (
          <div className="flex items-center gap-1 pl-1">
            <span className="text-[10px] uppercase tracking-wider text-[#8e8e98] font-bold mr-0.5">
              Game
            </span>
            <button
              onClick={onToggleAnchor}
              disabled={!selectedLayer}
              title="Toggle Anchor (Manuale p.14): evidenzia il livello in rosso per usarlo come punto di aggancio prop in Unity"
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border transition-colors disabled:opacity-40 ${
                selectedLayer?.isAnchor
                  ? 'bg-[#991b1b] border-[#ef4444] text-white'
                  : 'bg-[#242428] border-[#44444a] text-[#fca5a5] hover:bg-[#3e3e44]'
              }`}
            >
              <Anchor className="w-3 h-3" />
              <span>Anchor</span>
            </button>
            <button
              onClick={onOpenExportSpriteSheet}
              title="Export to Sprite Sheets / TBG / XML (Manuale p.15-19)"
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#242428] hover:bg-[#3e3e44] border border-[#44444a] text-[#60a5fa]"
            >
              <FileSpreadsheet className="w-3 h-3" />
              <span>Sprite Sheet / TBG</span>
            </button>
            <button
              onClick={onExportEaselJS}
              title="Export to Easel JS (Manuale p.9 & p.17)"
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#242428] hover:bg-[#3e3e44] border border-[#44444a] text-[#34d399]"
            >
              <Code2 className="w-3 h-3" />
              <span>EaselJS</span>
            </button>
            <button
              onClick={onOpenPreviewer}
              title="Harmony Game Previewer (Manuale p.20): testa clip, FPS, Stepped, Tint e Palette"
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#2d82c7]/25 hover:bg-[#2d82c7]/45 border border-[#49a4ec]/60 text-[#93c5fd]"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Previewer</span>
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Coordinate & Control Bar (matching Harmony 22 screenshot on Manual p.1!) */}
      <div className="h-7 px-2 flex items-center gap-2.5 bg-[#27272b] overflow-x-auto text-[11px]">
        <span className="text-[10px] uppercase tracking-wider text-[#80808a] font-semibold">
          Coords
        </span>
        {numInput('X', 'x', 1)}
        {numInput('Y', 'y', 1)}
        {numInput('Z', 'z', 0.05, 'w-12')}
        {numInput('Ang', 'rotation', 1, 'w-14')}
        {numInput('SX', 'scaleX', 0.05, 'w-12')}
        {numInput('SY', 'scaleY', 0.05, 'w-12')}
        {numInput('Skew', 'skewX', 1, 'w-12')}

        <div className="h-4 w-px bg-[#44444a] mx-0.5" />

        <div className="flex items-center gap-1.5">
          <span className="text-[#93939b]">Frame:</span>
          <span className="px-1.5 py-0.5 rounded bg-[#1d1d20] border border-[#3d3d44] font-mono text-[#49a4ec] font-bold">
            {currentFrame}
          </span>
        </div>

        <button
          onClick={onToggleConstantKeyframe}
          disabled={!selectedLayer}
          title="Commuta tra Motion Keyframe (interpolato) e Constant / Stop-Motion Keyframe (Ctrl+K / Ctrl+L)"
          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border disabled:opacity-40 ${
            currentEasing === 'constant'
              ? 'bg-[#1d4ed8]/40 border-[#60a5fa] text-[#bfdbfe]'
              : 'bg-[#222225] border-[#44444a] text-[#d6d6da] hover:bg-[#35353a]'
          }`}
        >
          <Square className="w-2.5 h-2.5" />
          <span>
            {currentEasing === 'constant' ? 'Constant (Stepped)' : `Motion (${currentEasing})`}
          </span>
        </button>

        {selectedLayer && (
          <div className="ml-auto flex items-center gap-1.5 text-[#a6a6b0] shrink-0">
            <span className="text-[10px] uppercase text-[#7a7a85]">Layer:</span>
            <span
              className={`font-semibold ${
                selectedLayer.isAnchor
                  ? 'text-[#f87171]'
                  : selectedLayer.type === 'peg'
                    ? 'text-[#86efac]'
                    : selectedLayer.type === 'gamebone'
                      ? 'text-[#d8b4fe]'
                      : 'text-[#93c5fd]'
              }`}
            >
              {selectedLayer.name}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
