import React from 'react';
import {
  MousePointer2,
  Spline,
  Paintbrush,
  Pencil,
  Eraser,
  Minus,
  Square,
  Circle,
  PaintBucket,
  Pipette,
  Type,
  Move,
  Crosshair,
  Bone,
  Hand,
  ZoomIn,
} from 'lucide-react';
import { ToolType } from '../types/harmony';

interface ToolDef {
  id: ToolType;
  label: string;
  shortcut: string;
  itDesc: string;
  icon: React.ReactNode;
  group: 'draw' | 'anim' | 'nav';
}

const TOOLS: ToolDef[] = [
  {
    id: 'select',
    label: 'Select',
    shortcut: 'Alt+S / V',
    itDesc: 'Seleziona, sposta e scala tratti vettoriali sul disegno (senza creare keyframe)',
    icon: <MousePointer2 className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'contour',
    label: 'Contour Editor',
    shortcut: 'Alt+Q',
    itDesc: 'Modifica i singoli punti dei contorni vettoriali',
    icon: <Spline className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'brush',
    label: 'Brush',
    shortcut: 'Alt+B / B',
    itDesc: 'Pennello vettoriale sensibile alla pressione con stabilizzatore',
    icon: <Paintbrush className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'pencil',
    label: 'Pencil',
    shortcut: 'Alt+/ / P',
    itDesc: 'Matita vettoriale a linea uniforme (ideale per clean-up)',
    icon: <Pencil className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'Alt+E / E',
    itDesc: 'Gomma per cancellare tratti dal disegno corrente',
    icon: <Eraser className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'fill',
    label: 'Paint (Fill)',
    shortcut: 'Alt+I / G',
    itDesc: 'Secchiello: colora forme chiuse usando il Colour Pot attivo',
    icon: <PaintBucket className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'line',
    label: 'Line',
    shortcut: 'Alt+L',
    itDesc: 'Disegna una linea retta vettoriale',
    icon: <Minus className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'rect',
    label: 'Rectangle',
    shortcut: 'Alt+R',
    itDesc: 'Disegna un rettangolo vettoriale',
    icon: <Square className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    shortcut: 'Alt+O',
    itDesc: 'Disegna un cerchio o ellisse vettoriale',
    icon: <Circle className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'text',
    label: 'Text',
    shortcut: 'T',
    itDesc: 'Inserisce testo vettoriale nel disegno',
    icon: <Type className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'eyedropper',
    label: 'Dropper',
    shortcut: 'Alt+D / I',
    itDesc: 'Campiona un colore dalla tela',
    icon: <Pipette className="w-4 h-4" />,
    group: 'draw',
  },
  {
    id: 'transform',
    label: 'Transform',
    shortcut: 'Shift+T',
    itDesc: 'Anima posizione, rotazione e scala di Peg e Drawing con keyframe',
    icon: <Move className="w-4 h-4" />,
    group: 'anim',
  },
  {
    id: 'pivot',
    label: 'Rotate / Pivot',
    shortcut: 'Alt+3 / R',
    itDesc: 'Imposta il punto di Pivot (perno di rotazione) su Peg o Drawing',
    icon: <Crosshair className="w-4 h-4" />,
    group: 'anim',
  },
  {
    id: 'gamebone',
    label: 'Game Bone Rigging',
    shortcut: 'Alt+G',
    itDesc: 'Crea o muove ossa Game Bone per deformare i disegni (compatibile Unity)',
    icon: <Bone className="w-4 h-4" />,
    group: 'anim',
  },
  {
    id: 'hand',
    label: 'Hand (Pan)',
    shortcut: 'Space',
    itDesc: 'Sposta la vista della telecamera (anche tenendo premuto Spazio)',
    icon: <Hand className="w-4 h-4" />,
    group: 'nav',
  },
  {
    id: 'zoom',
    label: 'Zoom',
    shortcut: 'Z',
    itDesc: 'Ingrandisci o rimpicciolisci la vista (click / Alt+click)',
    icon: <ZoomIn className="w-4 h-4" />,
    group: 'nav',
  },
];

interface Props {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  activeColorHex: string;
}

export const ToolsBar: React.FC<Props> = ({
  activeTool,
  onSelectTool,
  activeColorHex,
}) => {
  const renderGroup = (group: ToolDef['group']) =>
    TOOLS.filter((t) => t.group === group).map((tool) => {
      const isActive = activeTool === tool.id;
      return (
        <button
          key={tool.id}
          onClick={() => onSelectTool(tool.id)}
          title={`${tool.label} (${tool.shortcut})\n${tool.itDesc}`}
          className={`relative w-8 h-8 flex items-center justify-center rounded-[3px] transition-colors ${
            isActive
              ? 'bg-[#2d82c7] text-white shadow-inner ring-1 ring-[#66b8ff]/60'
              : 'text-[#c8c8ce] hover:bg-[#3e3e44] hover:text-white'
          }`}
        >
          {tool.icon}
          {tool.group === 'anim' && (
            <span
              className={`absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                tool.id === 'gamebone'
                  ? 'bg-[#b37feb]'
                  : tool.id === 'pivot'
                    ? 'bg-[#f59e0b]'
                    : 'bg-[#69a54a]'
              }`}
            />
          )}
        </button>
      );
    });

  return (
    <aside className="w-10 bg-[#2b2b2e] border-r border-[#161618] flex flex-col items-center py-1.5 gap-0.5 shrink-0 z-10 overflow-y-auto">
      {renderGroup('draw')}
      <div className="w-6 h-px bg-[#44444a] my-1" />
      {renderGroup('anim')}
      <div className="w-6 h-px bg-[#44444a] my-1" />
      {renderGroup('nav')}
      <div className="mt-auto pt-2 flex flex-col items-center gap-1">
        <div
          title="Colore attivo (Colour Pot)"
          className="w-6 h-6 rounded-sm border border-[#111] ring-1 ring-[#555] shadow"
          style={{ backgroundColor: activeColorHex }}
        />
      </div>
    </aside>
  );
};
