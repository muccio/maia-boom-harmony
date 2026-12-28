import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle, Sparkles } from 'lucide-react';
import { HarmonyProject } from '../types/harmony';

interface MenuItem {
  label: string;
  shortcut?: string;
  action?: () => void;
  divider?: boolean;
  checked?: boolean;
}

interface Props {
  project: HarmonyProject;
  showGameToolbar: boolean;
  onToggleGameToolbar: () => void;
  onNewTemplate: (tpl: 'kitsune' | 'ball' | 'gaming_square' | 'hd_animation') => void;
  onSaveProjectFile: () => void;
  onLoadProjectFile: (file: File) => void;
  onSaveAsNewVersion: () => void;
  onSwitchVersion: (versionId: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSceneSettings: () => void;
  onOpenExportSpriteSheet: () => void;
  onExportEaselJS: () => void;
  onExportPngSequence: () => void;
  onExportWebM: () => void;
  onOpenPreviewer: () => void;
  onOpenGuide: () => void;
  onAddLayer: (type: 'drawing' | 'peg' | 'cutter' | 'gamebone' | 'bake_group') => void;
  onAddParentPeg: () => void;
  onDuplicateDrawing: () => void;
  onCreateEmptyDrawing: () => void;
  onExtendExposure: () => void;
  onInsertKeyframe: () => void;
  onRemoveKeyframe: () => void;
  onSwitchRightTab: (tab: 'colour' | 'tool' | 'substitutions' | 'properties' | 'metadata') => void;
  onSwitchCenterTab: (tab: 'camera' | 'drawing' | 'node') => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

export const MenuBar: React.FC<Props> = ({
  project,
  showGameToolbar,
  onToggleGameToolbar,
  onNewTemplate,
  onSaveProjectFile,
  onLoadProjectFile,
  onSaveAsNewVersion,
  onSwitchVersion,
  onUndo,
  onRedo,
  onOpenSceneSettings,
  onOpenExportSpriteSheet,
  onExportEaselJS,
  onExportPngSequence,
  onExportWebM,
  onOpenPreviewer,
  onOpenGuide,
  onAddLayer,
  onAddParentPeg,
  onDuplicateDrawing,
  onCreateEmptyDrawing,
  onExtendExposure,
  onInsertKeyframe,
  onRemoveKeyframe,
  onSwitchRightTab,
  onSwitchCenterTab,
  isPlaying,
  onTogglePlay,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const menus: Record<string, MenuItem[]> = {
    File: [
      { label: 'Nuovo: Kitsune Rig Demo (Cut-Out + Gaming)', action: () => onNewTemplate('kitsune') },
      { label: 'Nuovo: Palla Rimbalzante (Frame-by-Frame)', action: () => onNewTemplate('ball') },
      { label: 'Nuova Scena Vuota 1024×1024 (Gaming)', action: () => onNewTemplate('gaming_square') },
      { label: 'Nuova Scena Vuota 1920×1080 (Animazione 2D)', action: () => onNewTemplate('hd_animation') },
      { divider: true, label: '' },
      { label: 'Apri Progetto (.mbh)...', shortcut: 'Cmd+O', action: () => fileInputRef.current?.click() },
      { label: 'Salva Progetto (.mbh)', shortcut: 'Cmd+S', action: onSaveProjectFile },
      { label: 'Save As New Version... (Workflow 1)', action: onSaveAsNewVersion },
      ...(project.versions.length > 0
        ? [
            { divider: true, label: '' },
            ...project.versions.map((v) => ({
              label: `Carica Versione: ${v.name}`,
              action: () => onSwitchVersion(v.id),
            })),
          ]
        : []),
      { divider: true, label: '' },
      { label: 'Export to Sprite Sheets / TBG / XML...', action: onOpenExportSpriteSheet },
      { label: 'Export to Easel JS (.zip)...', action: onExportEaselJS },
      { label: 'Export PNG Image Sequence (.zip)...', action: onExportPngSequence },
      { label: 'Export Video (.webm)...', action: onExportWebM },
    ],
    Edit: [
      { label: 'Undo (Annulla)', shortcut: 'Cmd+Z', action: onUndo },
      { label: 'Redo (Ripeti)', shortcut: 'Cmd+Shift+Z', action: onRedo },
    ],
    View: [
      { label: 'Camera View', action: () => onSwitchCenterTab('camera') },
      { label: 'Drawing View', action: () => onSwitchCenterTab('drawing') },
      { label: 'Node View', action: () => onSwitchCenterTab('node') },
    ],
    Play: [
      { label: isPlaying ? 'Stop Playback' : 'Play Animation', shortcut: 'Enter', action: onTogglePlay },
      { label: 'Apri Harmony Game Previewer', action: onOpenPreviewer },
    ],
    Insert: [
      { label: 'Drawing Layer', shortcut: 'Cmd+R', action: () => onAddLayer('drawing') },
      { label: 'Peg Layer', action: () => onAddLayer('peg') },
      { label: 'Add Parent Peg', shortcut: 'Ctrl+P', action: onAddParentPeg },
      { divider: true, label: '' },
      { label: 'Cutter (Mask) Node', action: () => onAddLayer('cutter') },
      { label: 'Game Bone Deformer', action: () => onAddLayer('gamebone') },
      { label: 'Bake_Group (bake_)', action: () => onAddLayer('bake_group') },
      { divider: true, label: '' },
      { label: 'Insert Keyframe', shortcut: 'F6', action: onInsertKeyframe },
    ],
    Scene: [
      { label: 'Scene Settings... (Risoluzione, FPS, Camera)', action: onOpenSceneSettings },
      { label: 'Metadata Editor (Scene & Node)', action: () => onSwitchRightTab('metadata') },
    ],
    Drawing: [
      { label: 'Duplicate Drawing', shortcut: 'Alt+Shift+D', action: onDuplicateDrawing },
      { label: 'Create Empty Drawing', shortcut: 'Alt+Shift+R', action: onCreateEmptyDrawing },
      { label: 'Extend Exposure', shortcut: 'F5', action: onExtendExposure },
    ],
    Animation: [
      { label: 'Insert Keyframe', shortcut: 'F6', action: onInsertKeyframe },
      { label: 'Delete Keyframe', shortcut: 'F7', action: onRemoveKeyframe },
    ],
    Windows: [
      { label: 'Toolbars > Game Toolbar', checked: showGameToolbar, action: onToggleGameToolbar },
      { divider: true, label: '' },
      { label: 'Colour View (Palettes)', action: () => onSwitchRightTab('colour') },
      { label: 'Tool Properties', action: () => onSwitchRightTab('tool') },
      { label: 'Drawing Substitutions (Library)', action: () => onSwitchRightTab('substitutions') },
      { label: 'Layer Properties', action: () => onSwitchRightTab('properties') },
      { label: 'Metadata Editor', action: () => onSwitchRightTab('metadata') },
      { label: 'Node View', action: () => onSwitchCenterTab('node') },
    ],
    Help: [
      { label: 'Guida Rapida Harmony 22 per Maia', action: onOpenGuide },
    ],
  };

  return (
    <header
      ref={barRef}
      className="h-7 bg-[#222225] border-b border-[#141416] px-2 flex items-center justify-between text-[11px] select-none shrink-0 z-30"
    >
      <div className="flex items-center gap-0.5">
        {/* Brand Badge */}
        <div className="flex items-center gap-1.5 mr-2.5 pl-0.5">
          <span className="w-4 h-4 rounded-[3px] bg-gradient-to-br from-[#38bdf8] to-[#2563eb] text-white font-black text-[10px] flex items-center justify-center shadow">
            M
          </span>
          <span className="font-semibold text-[#e5e5ea] tracking-tight">
            Maia Boom Harmony <span className="text-[#49a4ec]">22</span>
          </span>
        </div>

        {Object.entries(menus).map(([name, items]) => (
          <div key={name} className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === name ? null : name)}
              onMouseEnter={() => openMenu && setOpenMenu(name)}
              className={`px-2 py-0.5 rounded-[2px] ${
                openMenu === name
                  ? 'bg-[#2d82c7] text-white'
                  : 'text-[#d0d0d6] hover:bg-[#35353a]'
              }`}
            >
              {name}
            </button>
            {openMenu === name && (
              <div className="absolute left-0 top-full mt-0.5 min-w-[260px] bg-[#2a2a2e] border border-[#141416] shadow-2xl rounded-[3px] py-1 z-50">
                {items.map((item, idx) =>
                  item.divider ? (
                    <div key={idx} className="h-px bg-[#3e3e45] my-1" />
                  ) : (
                    <button
                      key={idx}
                      onClick={() => {
                        setOpenMenu(null);
                        item.action?.();
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#2d82c7] hover:text-white text-[#dadadf]"
                    >
                      <span className="flex items-center gap-2">
                        {item.checked !== undefined && (
                          <span className="w-3 text-[#49a4ec]">
                            {item.checked ? '✓' : ''}
                          </span>
                        )}
                        {item.label}
                      </span>
                      {item.shortcut && (
                        <span className="text-[10px] text-[#9a9aa4] ml-4">
                          {item.shortcut}
                        </span>
                      )}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Right Scene Status & Quick Guide */}
      <div className="flex items-center gap-2">
        <span className="text-[#93939b] hidden sm:inline">
          Scena: <strong className="text-[#d6d6da]">{project.name}</strong>
          <span className="text-[#69a54a] ml-1">[{project.versionName}]</span>
          <span className="ml-2 text-[#80808a]">
            {project.settings.width}×{project.settings.height} · {project.settings.fps}fps ·{' '}
            {project.settings.cameraType === 'orthographic' ? 'Ortho' : 'Persp'}
          </span>
        </span>
        <button
          onClick={onOpenGuide}
          className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2d82c7]/25 hover:bg-[#2d82c7]/45 border border-[#49a4ec]/50 text-[#93c5fd] font-medium"
        >
          <HelpCircle className="w-3 h-3" />
          <span>Guida Maia</span>
        </button>
        <button
          onClick={() => onNewTemplate('kitsune')}
          title="Ricarica demo Kitsune Rig"
          className="hidden md:flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#333338] hover:bg-[#44444c] text-[#d6d6da]"
        >
          <Sparkles className="w-3 h-3 text-[#facc15]" />
          <span>Demo</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".mbh,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onLoadProjectFile(f);
          e.target.value = '';
        }}
      />
    </header>
  );
};
