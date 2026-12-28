import React, { useState, useEffect, useRef } from 'react';
import { X, Download, Plus, Trash2, CheckCircle2, Film, Image, Code2 } from 'lucide-react';
import { ExportConfig, HarmonyProject } from '../types/harmony';
import {
  exportEaselJS,
  exportHarmonyGamingPackage,
  exportPngSequence,
  exportWebMVideo,
  packProjectSpriteSheet,
} from '../engine/exporter';

interface Props {
  project: HarmonyProject;
  onUpdateExportConfig: (config: ExportConfig) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type ExportTab = 'project' | 'sheet' | 'resolutions' | 'palettes';

export const ExportSpriteSheetModal: React.FC<Props> = ({
  project,
  onUpdateExportConfig,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<ExportTab>('project');
  const [config, setConfig] = useState<ExportConfig>(project.exportConfig);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [previewInfo, setPreviewInfo] = useState({ w: 0, h: 0, sprites: 0 });

  // Only palettes and their clones appear (Manual p.19: "Palette duplicates will not appear.")
  const exportablePalettes = project.palettes.filter((p) => !p.isDuplicate);

  const patchConfig = (patch: Partial<ExportConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    onUpdateExportConfig(next);
  };

  // Live Sprite Sheet Preview
  useEffect(() => {
    const c = previewCanvasRef.current;
    if (!c) return;
    const res = config.resolutions[0] ?? {
      id: 'tmp',
      name: 'Preview',
      width: 512,
      height: 512,
    };
    const palId = config.selectedPaletteIds[0] ?? project.activePaletteId;
    const packed = packProjectSpriteSheet(project, palId, res, config);
    c.width = packed.width;
    c.height = packed.height;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, packed.width, packed.height);
    ctx.drawImage(packed.canvas, 0, 0);
    // Draw subtle red bounding boxes around packed sprites
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1;
    for (const e of packed.entries) {
      ctx.strokeRect(e.x, e.y, e.w, e.h);
    }
    setPreviewInfo({
      w: packed.width,
      h: packed.height,
      sprites: packed.entries.length,
    });
  }, [project, config, tab]);

  const handleSaveAndExport = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await exportHarmonyGamingPackage(project, config);
      const msg = `Esportato ${res.filename} (${res.sheetCount} sprite sheet, ${res.spriteCount} sprite)!`;
      setStatusMsg(msg);
      onNotify(msg);
    } catch (err) {
      setStatusMsg(`Errore esportazione: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="w-[740px] max-w-full bg-[#2c2c30] border border-[#141416] rounded shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Title Bar */}
        <div className="h-9 bg-[#222226] border-b border-[#161618] px-3 flex items-center justify-between">
          <span className="font-semibold text-[12px] text-[#e8e8ee]">
            Export to Sprite Sheets — Harmony 22 Gaming Exporter
          </span>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#3a3a42]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Exact 4 Tabs from Manual p.16 Screenshot! */}
        <div className="bg-[#252529] border-b border-[#161618] px-3 pt-2 flex gap-1 text-[11px]">
          {(
            [
              ['project', 'Project Settings'],
              ['sheet', 'Sprite Sheet'],
              ['resolutions', 'Sprite Resolutions'],
              ['palettes', 'Palettes'],
            ] as Array<[ExportTab, string]>
          ).map(([id, lbl]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-t border-t border-x ${
                tab === id
                  ? 'bg-[#2c2c30] border-[#484852] text-white font-semibold'
                  : 'bg-[#202024] border-transparent text-[#9a9aa4] hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px]">
          {/* Left: Tab Controls */}
          <div className="space-y-3">
            {tab === 'project' && (
              <>
                <label className="block space-y-1">
                  <span className="text-[#b6b6c0] font-semibold">Asset Name</span>
                  <input
                    type="text"
                    value={config.assetName}
                    onChange={(e) => patchConfig({ assetName: e.target.value })}
                    className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1.5 text-white"
                  />
                </label>

                <label className="flex items-start gap-2 bg-[#232327] p-2.5 rounded border border-[#3a3a42]">
                  <input
                    type="checkbox"
                    checked={config.encodeAsTBG}
                    onChange={(e) => patchConfig({ encodeAsTBG: e.target.checked })}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-[#93c5fd]">
                      Encode as TBG (.tbg)
                    </div>
                    <div className="text-[10px] text-[#9a9aa4]">
                      Manuale p.4 & p.25: impacchetta XML, animazioni e sprite sheet in un file .tbg (ZIP) pronto per Unity. Deseleziona per esportare come cartella XML.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2 bg-[#232327] p-2.5 rounded border border-[#3a3a42]">
                  <input
                    type="checkbox"
                    checked={config.useSceneMarkers}
                    onChange={(e) => patchConfig({ useSceneMarkers: e.target.checked })}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-[#fcd34d]">
                      Use Scene Markers to Export Clips ({project.markers.length})
                    </div>
                    <div className="text-[10px] text-[#9a9aa4]">
                      Manuale p.13: suddivide automaticamente la timeline in clip separate (es. Idle, Walk) dentro <code>stage.xml</code>.
                    </div>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[#b6b6c0]">
                    Discretization Step (Game Bones Mesh, Manuale p.5)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={config.discretizationStep}
                    onChange={(e) =>
                      patchConfig({ discretizationStep: Number(e.target.value) || 4 })
                    }
                    className="w-24 bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
                  />
                </label>
              </>
            )}

            {tab === 'sheet' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[#b6b6c0]">Max Width (px)</span>
                    <select
                      value={config.maxSheetWidth}
                      onChange={(e) =>
                        patchConfig({ maxSheetWidth: Number(e.target.value) })
                      }
                      className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
                    >
                      {[512, 1024, 2048, 4096].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#b6b6c0]">Max Height (px)</span>
                    <select
                      value={config.maxSheetHeight}
                      onChange={(e) =>
                        patchConfig({ maxSheetHeight: Number(e.target.value) })
                      }
                      className="w-full bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
                    >
                      {[512, 1024, 2048, 4096].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[#b6b6c0]">Padding tra Sprite (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={32}
                    value={config.padding}
                    onChange={(e) => patchConfig({ padding: Number(e.target.value) || 0 })}
                    className="w-24 bg-[#1a1a1d] border border-[#3d3d45] rounded px-2 py-1"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.powerOfTwo}
                    onChange={(e) => patchConfig({ powerOfTwo: e.target.checked })}
                  />
                  <span>Forza dimensioni Potenza di 2 (Power of Two, ottimizzato GPU)</span>
                </label>
                <p className="text-[10px] text-[#9a9aa4]">
                  Solo i disegni esposti nella Timeline (e i frame unici dei gruppi{' '}
                  <code>bake_</code>) vengono inclusi nello Sprite Sheet, come in Harmony 22 (p.13 & p.17).
                </p>
              </>
            )}

            {tab === 'resolutions' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#b6b6c0] font-semibold">
                    Target Sprite Resolutions (Manuale p.16)
                  </span>
                  <button
                    onClick={() =>
                      patchConfig({
                        resolutions: [
                          ...config.resolutions,
                          {
                            id: `res_${Date.now()}`,
                            name: `Custom_${config.resolutions.length + 1}`,
                            width: 1024,
                            height: 1024,
                          },
                        ],
                      })
                    }
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2d82c7] text-white"
                  >
                    <Plus className="w-3 h-3" /> Aggiungi
                  </button>
                </div>

                <div className="bg-[#1b1b1e] border border-[#3b3b44] rounded overflow-hidden">
                  <div className="grid grid-cols-[1fr_72px_72px_28px] bg-[#242429] px-2 py-1 text-[10px] text-[#9a9aa4] font-semibold">
                    <span>Name</span>
                    <span>Width</span>
                    <span>Height</span>
                    <span />
                  </div>
                  {config.resolutions.map((r) => (
                    <div
                      key={r.id}
                      className="grid grid-cols-[1fr_72px_72px_28px] gap-1 px-2 py-1 border-t border-[#2a2a30] items-center"
                    >
                      <input
                        type="text"
                        value={r.name}
                        onChange={(e) =>
                          patchConfig({
                            resolutions: config.resolutions.map((x) =>
                              x.id === r.id ? { ...x, name: e.target.value } : x
                            ),
                          })
                        }
                        className="bg-[#141417] border border-[#34343c] rounded px-1.5 py-0.5 text-[11px]"
                      />
                      <input
                        type="number"
                        value={r.width}
                        onChange={(e) =>
                          patchConfig({
                            resolutions: config.resolutions.map((x) =>
                              x.id === r.id ? { ...x, width: Number(e.target.value) || 512 } : x
                            ),
                          })
                        }
                        className="bg-[#141417] border border-[#34343c] rounded px-1.5 py-0.5 text-[11px]"
                      />
                      <input
                        type="number"
                        value={r.height}
                        onChange={(e) =>
                          patchConfig({
                            resolutions: config.resolutions.map((x) =>
                              x.id === r.id ? { ...x, height: Number(e.target.value) || 512 } : x
                            ),
                          })
                        }
                        className="bg-[#141417] border border-[#34343c] rounded px-1.5 py-0.5 text-[11px]"
                      />
                      <button
                        disabled={config.resolutions.length <= 1}
                        onClick={() =>
                          patchConfig({
                            resolutions: config.resolutions.filter((x) => x.id !== r.id),
                          })
                        }
                        className="text-[#8e8e98] hover:text-[#f87171] disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'palettes' && (
              <div className="space-y-2">
                <span className="text-[#b6b6c0] font-semibold block">
                  Palette Variations da esportare (Manuale p.18-19)
                </span>
                <p className="text-[10px] text-[#9a9aa4]">
                  Solo le Palette principali e i loro <strong>Clone</strong> compaiono qui (i Duplicate sono esclusi, come in Harmony 22). Ogni palette selezionata genera il proprio Sprite Sheet.
                </p>
                <div className="bg-[#1b1b1e] border border-[#3b3b44] rounded divide-y divide-[#28282f]">
                  {exportablePalettes.map((pal) => {
                    const checked = config.selectedPaletteIds.includes(pal.id);
                    return (
                      <label
                        key={pal.id}
                        className="flex items-center justify-between px-2.5 py-1.5 hover:bg-[#26262c] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const nextIds = e.target.checked
                                ? [...config.selectedPaletteIds, pal.id]
                                : config.selectedPaletteIds.filter((x) => x !== pal.id);
                              patchConfig({ selectedPaletteIds: nextIds });
                            }}
                          />
                          <span className="font-medium text-white">{pal.name}</span>
                        </span>
                        <div className="flex gap-0.5">
                          {pal.colors.slice(0, 6).map((c) => (
                            <span
                              key={c.id}
                              className="w-3 h-3 rounded-xs border border-black/50"
                              style={{ backgroundColor: c.color }}
                            />
                          ))}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Extra Student Exports: EaselJS, PNG Sequence, WebM Video */}
            <div className="pt-2 border-t border-[#3b3b44] space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#8c8c96] font-semibold">
                Altri Formati di Esportazione
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const r = await exportEaselJS(project);
                    setStatusMsg(`Esportato ${r.filename} (${r.frameCount} frame)!`);
                    setBusy(false);
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#222227] hover:bg-[#35353d] border border-[#3e3e46] text-[#34d399]"
                >
                  <Code2 className="w-3.5 h-3.5" /> EaselJS
                </button>
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const f = await exportPngSequence(project);
                    setStatusMsg(`Esportata sequenza PNG: ${f}`);
                    setBusy(false);
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#222227] hover:bg-[#35353d] border border-[#3e3e46] text-[#93c5fd]"
                >
                  <Image className="w-3.5 h-3.5" /> PNG Seq
                </button>
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setStatusMsg('Registrazione video WebM in corso...');
                    const f = await exportWebMVideo(project);
                    setStatusMsg(`Esportato video: ${f}`);
                    setBusy(false);
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#222227] hover:bg-[#35353d] border border-[#3e3e46] text-[#f472b6]"
                >
                  <Film className="w-3.5 h-3.5" /> Video WebM
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live Packed Sprite Sheet Preview */}
          <div className="flex flex-col bg-[#1b1b1e] border border-[#3b3b44] rounded p-2">
            <div className="flex items-center justify-between text-[10px] text-[#9a9aa4] mb-1.5">
              <span>Anteprima Sprite Sheet Atlas</span>
              <span className="font-mono text-[#49a4ec]">
                {previewInfo.w}×{previewInfo.h}px · {previewInfo.sprites} sprite
              </span>
            </div>
            <div className="flex-1 checkerboard rounded flex items-center justify-center overflow-auto min-h-[240px] max-h-[320px] p-2">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-[300px] object-contain border border-[#49a4ec]/40"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="h-11 bg-[#222226] border-t border-[#161618] px-4 flex items-center justify-between">
          <div className="text-[11px] flex items-center gap-1.5 text-[#4ade80] truncate">
            {statusMsg && (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{statusMsg}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-[#34343c] hover:bg-[#43434d] text-[11px]"
            >
              Chiudi
            </button>
            <button
              disabled={busy}
              onClick={handleSaveAndExport}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#2d82c7] hover:bg-[#3895e0] text-white font-semibold text-[11px] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {busy
                  ? 'Esportazione...'
                  : config.encodeAsTBG
                    ? 'Save & Export (.tbg)'
                    : 'Save & Export (XML ZIP)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
