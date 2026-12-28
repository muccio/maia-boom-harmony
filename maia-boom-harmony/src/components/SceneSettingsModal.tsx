import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CameraType, DisplayMode, SceneSettings } from '../types/harmony';

interface Props {
  projectName: string;
  settings: SceneSettings;
  onSave: (name: string, settings: SceneSettings) => void;
  onClose: () => void;
}

const PRESETS = [
  { label: 'Gaming Square 1024×1024 (Consigliato Unity, p.10)', w: 1024, h: 1024, cam: 'orthographic' as CameraType },
  { label: 'Gaming Mobile 512×512', w: 512, h: 512, cam: 'orthographic' as CameraType },
  { label: 'HDTV 1080p (1920×1080)', w: 1920, h: 1080, cam: 'perspective' as CameraType },
  { label: 'HD 720p (1280×720)', w: 1280, h: 720, cam: 'orthographic' as CameraType },
];

export const SceneSettingsModal: React.FC<Props> = ({
  projectName,
  settings,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(projectName);
  const [s, setS] = useState<SceneSettings>({ ...settings });

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="w-[460px] max-w-full bg-[#2b2b2f] border border-[#141416] rounded shadow-2xl overflow-hidden text-[11px]">
        <div className="h-9 bg-[#212125] border-b border-[#141416] px-3 flex items-center justify-between">
          <span className="font-semibold text-[12px] text-white">
            Scene Settings (Manuale p.10 & p.14)
          </span>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#3a3a42]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <label className="block space-y-1">
            <span className="text-[#b8b8c2] font-semibold">Nome Scena</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1.5 text-white"
            />
          </label>

          <div className="space-y-1">
            <span className="text-[#b8b8c2] font-semibold block">Preset Risoluzione</span>
            <div className="grid grid-cols-1 gap-1">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => setS({ ...s, width: p.w, height: p.h, cameraType: p.cam })}
                  className="text-left px-2 py-1 rounded bg-[#212126] hover:bg-[#2d82c7]/40 border border-[#3a3a44]"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[#93939b]">Width (px)</span>
              <input
                type="number"
                min={128}
                max={4096}
                value={s.width}
                onChange={(e) => setS({ ...s, width: Number(e.target.value) || 1024 })}
                className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#93939b]">Height (px)</span>
              <input
                type="number"
                min={128}
                max={4096}
                value={s.height}
                onChange={(e) => setS({ ...s, height: Number(e.target.value) || 1024 })}
                className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#93939b]">Frame Rate</span>
              <input
                type="number"
                min={6}
                max={60}
                value={s.fps}
                onChange={(e) => setS({ ...s, fps: Number(e.target.value) || 24 })}
                className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[#93939b]">Totale Frame</span>
              <input
                type="number"
                min={12}
                max={600}
                value={s.totalFrames}
                onChange={(e) => {
                  const tf = Math.max(12, Math.min(600, Number(e.target.value) || 60));
                  setS({ ...s, totalFrames: tf, stopFrame: Math.min(s.stopFrame, tf) });
                }}
                className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#93939b]">Display Mode (p.14)</span>
              <select
                value={s.displayMode}
                onChange={(e) => setS({ ...s, displayMode: e.target.value as DisplayMode })}
                className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
              >
                <option value="Display">Display (Consigliato Export)</option>
                <option value="Display All">Display All</option>
              </select>
            </label>
          </div>

          {/* Orthographic vs Perspective Camera (Manual p.14) */}
          <div className="space-y-1">
            <span className="text-[#b8b8c2] font-semibold block">
              Camera Type (Manuale p.14)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setS({ ...s, cameraType: 'orthographic' })}
                className={`p-2 rounded border text-left ${
                  s.cameraType === 'orthographic'
                    ? 'bg-[#2d82c7]/35 border-[#49a4ec] text-white'
                    : 'bg-[#202024] border-[#3a3a42] text-[#a6a6b0]'
                }`}
              >
                <div className="font-semibold">Orthographic</div>
                <div className="text-[10px] opacity-80">
                  Nessuna prospettiva: lo spostamento in Z cambia solo l'ordine, non la scala.
                </div>
              </button>
              <button
                onClick={() => setS({ ...s, cameraType: 'perspective' })}
                className={`p-2 rounded border text-left ${
                  s.cameraType === 'perspective'
                    ? 'bg-[#2d82c7]/35 border-[#49a4ec] text-white'
                    : 'bg-[#202024] border-[#3a3a42] text-[#a6a6b0]'
                }`}
              >
                <div className="font-semibold">Perspective</div>
                <div className="text-[10px] opacity-80">
                  Telecamera 2.5D: gli oggetti più vicini in Z appaiono più grandi.
                </div>
              </button>
            </div>
          </div>

          {/* Background */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[#b8b8c2]">Sfondo Camera</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setS({ ...s, backgroundColor: 'transparent' })}
                className={`px-2 py-0.5 rounded border ${
                  s.backgroundColor === 'transparent'
                    ? 'bg-[#2d82c7] border-[#49a4ec] text-white'
                    : 'bg-[#1e1e22] border-[#3c3c44]'
                }`}
              >
                Trasparente
              </button>
              <button
                onClick={() => setS({ ...s, backgroundColor: '#ffffff' })}
                className={`px-2 py-0.5 rounded border ${
                  s.backgroundColor === '#ffffff'
                    ? 'bg-[#2d82c7] border-[#49a4ec] text-white'
                    : 'bg-[#1e1e22] border-[#3c3c44]'
                }`}
              >
                Bianco
              </button>
              <input
                type="color"
                value={s.backgroundColor === 'transparent' ? '#f3f4f6' : s.backgroundColor}
                onChange={(e) => setS({ ...s, backgroundColor: e.target.value })}
                className="w-7 h-5 cursor-pointer bg-transparent"
              />
            </div>
          </div>
        </div>

        <div className="h-11 bg-[#212125] border-t border-[#141416] px-4 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3 py-1 rounded bg-[#34343c] hover:bg-[#43434d]"
          >
            Annulla
          </button>
          <button
            onClick={() => {
              onSave(name.trim() || projectName, s);
              onClose();
            }}
            className="px-4 py-1 rounded bg-[#2d82c7] hover:bg-[#3895e0] text-white font-semibold"
          >
            Applica
          </button>
        </div>
      </div>
    </div>
  );
};
