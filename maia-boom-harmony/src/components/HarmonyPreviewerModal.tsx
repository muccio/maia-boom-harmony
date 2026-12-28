import React, { useState, useEffect, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Play, Square, Gamepad2 } from 'lucide-react';
import { HarmonyProject } from '../types/harmony';
import { renderFrameToCanvas } from '../engine/animationEngine';

interface Props {
  project: HarmonyProject;
  onClose: () => void;
}

// Faithful Harmony Game Previewer (Manual p.20-22: Prev/Next clip, FPS, Tint, Stepped, Palette, Skin toggles)
export const HarmonyPreviewerModal: React.FC<Props> = ({ project, onClose }) => {
  const clips =
    project.markers.length > 0
      ? project.markers
      : [
          {
            id: 'all',
            name: project.versionName || 'Scene_Full',
            startFrame: project.settings.startFrame,
            endFrame: project.settings.stopFrame,
            color: '#3b82f6',
          },
        ];

  const [clipIdx, setClipIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fps, setFps] = useState(project.settings.fps);
  const [stepped, setStepped] = useState(false);
  const [tintColor, setTintColor] = useState('#ffffff');
  const [paletteId, setPaletteId] = useState(project.activePaletteId);
  const [frame, setFrame] = useState(clips[0].startFrame);

  // Collect unique Skin Groups (Manual p.21-22)
  const skinGroups = Array.from(
    new Set(project.layers.map((l) => l.skinGroup).filter(Boolean) as string[])
  );
  const [hiddenSkins, setHiddenSkins] = useState<Set<string>>(new Set());

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeClip = clips[clipIdx] ?? clips[0];

  useEffect(() => {
    setFrame(activeClip.startFrame);
  }, [activeClip.startFrame, activeClip.id]);

  // Playback loop (supports smooth fractional sub-frames when Stepped=false, or integer frames when Stepped=true — Manual p.22!)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setFrame((prev) => {
        const next = prev + dt * fps;
        if (next > activeClip.endFrame) return activeClip.startFrame;
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, fps, activeClip.startFrame, activeClip.endFrame]);

  // Render preview frame
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const allowedIds = new Set(
      project.layers
        .filter((l) => !l.skinGroup || !hiddenSkins.has(l.skinGroup))
        .map((l) => l.id)
    );
    renderFrameToCanvas(ctx, project, {
      frame: stepped ? Math.floor(frame) : frame,
      paletteId,
      stepped,
      tintColor,
      backgroundColor: '#1c1d22',
      onlyLayerIds: allowedIds,
    });
  }, [project, frame, paletteId, stepped, tintColor, hiddenSkins]);

  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
      <div className="w-[760px] max-w-full bg-[#26262a] border border-[#141416] rounded shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="h-9 bg-[#1f1f23] border-b border-[#141416] px-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-[#49a4ec]" />
            <span className="font-semibold text-[12px] text-white">
              Harmony Game Previewer (Manuale p.20)
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#3a3a42]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 md:grid-cols-[230px_1fr]">
          {/* Left Controls (Manual p.20-22 TBG / XML Renderer Inspector) */}
          <div className="bg-[#222226] border-r border-[#161618] p-3 space-y-3 text-[11px]">
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-[#93939b] font-semibold">
                Animation Clip
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setClipIdx((i) => (i - 1 + clips.length) % clips.length)}
                  className="p-1.5 rounded bg-[#2d2d34] hover:bg-[#3c3c46]"
                  title="Prev Clip"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex-1 text-center font-semibold bg-[#18181b] border border-[#3a3a44] rounded py-1 truncate px-1">
                  {activeClip.name}
                </div>
                <button
                  onClick={() => setClipIdx((i) => (i + 1) % clips.length)}
                  className="p-1.5 rounded bg-[#2d2d34] hover:bg-[#3c3c46]"
                  title="Next Clip"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex justify-between text-[10px] text-[#93939b]">
                <span>
                  Frames {activeClip.startFrame}–{activeClip.endFrame}
                </span>
                <span className="font-mono text-[#49a4ec]">
                  Fr {frame.toFixed(stepped ? 0 : 1)}
                </span>
              </div>
            </div>

            <button
              onClick={() => setPlaying(!playing)}
              className={`w-full py-1.5 rounded font-semibold flex items-center justify-center gap-1.5 ${
                playing ? 'bg-[#dc2626] text-white' : 'bg-[#2d82c7] text-white'
              }`}
            >
              {playing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pausa' : 'Riproduci'}
            </button>

            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Frame Rate (FPS)</span>
                <span className="font-mono text-[#49a4ec]">{fps}</span>
              </div>
              <input
                type="range"
                min={6}
                max={60}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <label className="flex items-center justify-between">
              <span>Stepped (No Sub-Frame Interp.)</span>
              <input
                type="checkbox"
                checked={stepped}
                onChange={(e) => setStepped(e.target.checked)}
              />
            </label>

            <label className="block space-y-1">
              <span>Palette Variation</span>
              <select
                value={paletteId}
                onChange={(e) => setPaletteId(e.target.value)}
                className="w-full bg-[#18181b] border border-[#3a3a44] rounded px-2 py-1"
              >
                {project.palettes
                  .filter((p) => !p.isDuplicate)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>

            <label className="flex items-center justify-between">
              <span>Color Tint</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={tintColor}
                  onChange={(e) => setTintColor(e.target.value)}
                  className="w-7 h-5 cursor-pointer bg-transparent"
                />
                {tintColor !== '#ffffff' && (
                  <button
                    onClick={() => setTintColor('#ffffff')}
                    className="text-[10px] text-[#93c5fd] underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </label>

            {/* Skin Groups Toggle (Manual p.21-22) */}
            {skinGroups.length > 0 && (
              <div className="pt-2 border-t border-[#34343c] space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#93939b] font-semibold">
                  Skin Groups
                </div>
                {skinGroups.map((sg) => {
                  const visible = !hiddenSkins.has(sg);
                  return (
                    <label key={sg} className="flex items-center justify-between">
                      <span>{sg}</span>
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => {
                          const next = new Set(hiddenSkins);
                          if (e.target.checked) next.delete(sg);
                          else next.add(sg);
                          setHiddenSkins(next);
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Live Preview Stage */}
          <div className="bg-[#18191e] p-4 flex items-center justify-center min-h-[380px]">
            <canvas
              ref={canvasRef}
              width={project.settings.width}
              height={project.settings.height}
              className="max-w-full max-h-[420px] rounded border border-[#34343e] shadow-xl"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
