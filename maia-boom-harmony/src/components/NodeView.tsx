import React, { useRef, useState } from 'react';
import { Plus, Anchor, Box, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { HarmonyProject, Layer, LayerType } from '../types/harmony';

interface Props {
  project: HarmonyProject;
  selectedLayerId: string | null;
  onSelectLayer: (id: string) => void;
  onMoveNode: (layerId: string, pos: { x: number; y: number }) => void;
  onAddLayer: (type: LayerType) => void;
  onWrapInBakeGroup: () => void;
  onToggleAnchor: () => void;
}

const NODE_W = 152;
const NODE_H = 34;

function nodeColors(layer: Layer) {
  if (layer.isAnchor) {
    return { bg: '#7f1d1d', border: '#ef4444', dot: '#fca5a5', tag: 'ANCHOR' };
  }
  switch (layer.type) {
    case 'peg':
      return { bg: '#5a8f3d', border: '#95cf74', dot: '#d9f99d', tag: 'PEG' };
    case 'drawing':
      return { bg: '#4576ad', border: '#87b7eb', dot: '#bfdbfe', tag: '[tvg]' };
    case 'cutter':
      return { bg: '#b46522', border: '#f5a962', dot: '#fed7aa', tag: 'CUT' };
    case 'gamebone':
      return { bg: '#7448a8', border: '#c09bf0', dot: '#e9d5ff', tag: 'BONE' };
    case 'bake_group':
      return { bg: '#2f827c', border: '#6ee7df', dot: '#99f6e4', tag: 'BAKE' };
    case 'audio':
      return { bg: '#8a3b64', border: '#f472b6', dot: '#fbcfe8', tag: 'SFX' };
  }
}

export const NodeView: React.FC<Props> = ({
  project,
  selectedLayerId,
  onSelectLayer,
  onMoveNode,
  onAddLayer,
  onWrapInBakeGroup,
  onToggleAnchor,
}) => {
  const [zoom, setZoom] = useState(0.68);
  const [pan, setPan] = useState({ x: 18, y: 12 });
  const dragRef = useRef<{
    mode: 'none' | 'pan' | 'node';
    layerId?: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ mode: 'none', startX: 0, startY: 0, origX: 0, origY: 0 });

  const compositePos = { x: 540, y: 455 };
  const displayPos = { x: 540, y: 525 };

  const visibleLayers = project.layers.filter((l) => l.type !== 'audio');
  const byId = new Map(visibleLayers.map((l) => [l.id, l]));

  // Build wires: parent -> child, drawing -> Composite, Composite -> Display
  const wires: Array<{ x1: number; y1: number; x2: number; y2: number; color: string; dashed?: boolean }> = [];

  for (const l of visibleLayers) {
    if (l.parentId && byId.has(l.parentId)) {
      const parent = byId.get(l.parentId)!;
      wires.push({
        x1: parent.nodePos.x + NODE_W / 2,
        y1: parent.nodePos.y + NODE_H,
        x2: l.nodePos.x + NODE_W / 2,
        y2: l.nodePos.y,
        color: parent.type === 'peg' ? '#84cc16' : parent.type === 'gamebone' ? '#c084fc' : '#60a5fa',
      });
    }
    if (l.type === 'cutter') {
      if (l.matteLayerId && byId.has(l.matteLayerId)) {
        const m = byId.get(l.matteLayerId)!;
        wires.push({
          x1: m.nodePos.x + NODE_W / 2,
          y1: m.nodePos.y + NODE_H,
          x2: l.nodePos.x + 26,
          y2: l.nodePos.y,
          color: '#fb923c',
          dashed: true,
        });
      }
      if (l.targetLayerId && byId.has(l.targetLayerId)) {
        const t = byId.get(l.targetLayerId)!;
        wires.push({
          x1: t.nodePos.x + NODE_W / 2,
          y1: t.nodePos.y + NODE_H,
          x2: l.nodePos.x + NODE_W - 26,
          y2: l.nodePos.y,
          color: '#60a5fa',
        });
      }
      wires.push({
        x1: l.nodePos.x + NODE_W / 2,
        y1: l.nodePos.y + NODE_H,
        x2: compositePos.x + NODE_W / 2,
        y2: compositePos.y,
        color: '#818cf8',
      });
    } else if (l.type === 'drawing') {
      const isCutTarget = visibleLayers.some((c) => c.type === 'cutter' && c.targetLayerId === l.id);
      if (!isCutTarget) {
        wires.push({
          x1: l.nodePos.x + NODE_W / 2,
          y1: l.nodePos.y + NODE_H,
          x2: compositePos.x + NODE_W / 2,
          y2: compositePos.y,
          color: '#60a5fa',
        });
      }
    }
  }

  // Composite -> Display
  wires.push({
    x1: compositePos.x + NODE_W / 2,
    y1: compositePos.y + NODE_H,
    x2: displayPos.x + NODE_W / 2,
    y2: displayPos.y,
    color: '#94a3b8',
  });

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).dataset.nodeid) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const onNodePointerDown = (e: React.PointerEvent, layer: Layer) => {
    e.stopPropagation();
    onSelectLayer(layer.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode: 'node',
      layerId: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.nodePos.x,
      origY: layer.nodePos.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (d.mode === 'none') return;
    if (d.mode === 'pan') {
      setPan({
        x: d.origX + (e.clientX - d.startX),
        y: d.origY + (e.clientY - d.startY),
      });
    } else if (d.mode === 'node' && d.layerId) {
      onMoveNode(d.layerId, {
        x: Math.round(d.origX + (e.clientX - d.startX) / zoom),
        y: Math.round(d.origY + (e.clientY - d.startY) / zoom),
      });
    }
  };

  const onPointerUp = () => {
    dragRef.current.mode = 'none';
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#56565c] relative overflow-hidden">
      {/* Node View Toolbar */}
      <div className="h-7 bg-[#2a2a2e] border-b border-[#161618] px-2 flex items-center gap-1.5 text-[11px] shrink-0 z-10">
        <span className="text-[#93939b] font-semibold mr-1">Node View</span>
        <button
          onClick={() => onAddLayer('peg')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#232327] hover:bg-[#383840] border border-[#44444a] text-[#98d977]"
        >
          <Plus className="w-3 h-3" /> Peg
        </button>
        <button
          onClick={() => onAddLayer('drawing')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#232327] hover:bg-[#383840] border border-[#44444a] text-[#93c5fd]"
        >
          <Plus className="w-3 h-3" /> Drawing
        </button>
        <button
          onClick={() => onAddLayer('cutter')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#232327] hover:bg-[#383840] border border-[#44444a] text-[#fdba74]"
        >
          <Plus className="w-3 h-3" /> Cutter
        </button>
        <button
          onClick={() => onAddLayer('gamebone')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#232327] hover:bg-[#383840] border border-[#44444a] text-[#d8b4fe]"
        >
          <Plus className="w-3 h-3" /> Game Bone
        </button>
        <button
          onClick={onWrapInBakeGroup}
          disabled={!selectedLayerId}
          title="Raggruppa il nodo selezionato in un bake_ Group (Manuale p.17)"
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#232327] hover:bg-[#383840] border border-[#44444a] text-[#5eead4] disabled:opacity-40"
        >
          <Box className="w-3 h-3" /> Group as bake_
        </button>
        <button
          onClick={onToggleAnchor}
          disabled={!selectedLayerId}
          title="Toggle Anchor sul nodo selezionato (Manuale p.14)"
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#232327] hover:bg-[#383840] border border-[#44444a] text-[#fca5a5] disabled:opacity-40"
        >
          <Anchor className="w-3 h-3" /> Anchor
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.35, z - 0.1))}
            className="p-1 rounded hover:bg-[#3b3b42]"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}
            className="p-1 rounded hover:bg-[#3b3b42]"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              setZoom(0.68);
              setPan({ x: 18, y: 12 });
            }}
            className="p-1 rounded hover:bg-[#3b3b42]"
            title="Reset vista nodi"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Node Graph Surface (Harmony grey-slate background from Manual p.17!) */}
      <div
        className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div
          className="absolute inset-0 origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {/* SVG Cables */}
          <svg
            className="absolute top-0 left-0 overflow-visible pointer-events-none"
            width="2000"
            height="1200"
          >
            {wires.map((w, idx) => {
              const midY = (w.y1 + w.y2) / 2;
              const d = `M ${w.x1} ${w.y1} C ${w.x1} ${midY}, ${w.x2} ${midY}, ${w.x2} ${w.y2}`;
              return (
                <path
                  key={idx}
                  d={d}
                  fill="none"
                  stroke={w.color}
                  strokeWidth={2}
                  strokeOpacity={0.8}
                  strokeDasharray={w.dashed ? '5 4' : undefined}
                />
              );
            })}
          </svg>

          {/* Layer Nodes */}
          {visibleLayers.map((layer) => {
            const c = nodeColors(layer);
            const isSel = layer.id === selectedLayerId;
            return (
              <div
                key={layer.id}
                data-nodeid={layer.id}
                onPointerDown={(e) => onNodePointerDown(e, layer)}
                style={{
                  left: layer.nodePos.x,
                  top: layer.nodePos.y,
                  width: NODE_W,
                  height: NODE_H,
                  backgroundColor: c.bg,
                  borderColor: isSel ? '#facc15' : c.border,
                }}
                className={`absolute rounded-[3px] border-2 px-2 flex items-center justify-between text-white shadow-md cursor-move select-none ${
                  isSel ? 'ring-2 ring-[#facc15]/60 z-20' : 'z-10'
                } ${!layer.visible ? 'opacity-45' : ''}`}
              >
                {/* Top input port */}
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#1e1e22] border border-white/70" />
                {/* Bottom output port */}
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#1e1e22] border border-white/70" />

                <span className="flex items-center gap-1.5 truncate text-[11px] font-semibold">
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: c.dot }}
                  />
                  <span className="truncate">{layer.name}</span>
                </span>
                <span className="text-[9px] font-mono opacity-85 ml-1 shrink-0">
                  {c.tag}
                </span>
              </div>
            );
          })}

          {/* Composite Node (Manual p.10 & p.17!) */}
          <div
            style={{
              left: compositePos.x,
              top: compositePos.y,
              width: NODE_W,
              height: NODE_H,
            }}
            className="absolute rounded-[4px] bg-[#4b5ca5] border-2 border-[#93a7f5] px-2 flex items-center justify-between text-white shadow-md"
          >
            <span className="text-[11px] font-bold">Composite</span>
            <span className="text-[9px] font-mono opacity-80">COMP</span>
          </div>

          {/* Display Node (Manual p.10 & p.14: "Be sure to have a Display at the end of your hierarchy") */}
          <div
            style={{
              left: displayPos.x,
              top: displayPos.y,
              width: NODE_W,
              height: NODE_H,
            }}
            className="absolute rounded-[4px] bg-[#3f3f46] border-2 border-[#a1a1aa] px-2 flex items-center justify-between text-white shadow-md"
          >
            <span className="text-[11px] font-bold">
              {project.settings.displayMode}
            </span>
            <span className="text-[9px] font-mono text-[#4ade80]">OUT</span>
          </div>
        </div>
      </div>
    </div>
  );
};
