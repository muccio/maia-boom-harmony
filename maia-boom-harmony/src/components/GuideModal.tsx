import React from 'react';
import { X, BookOpen, Sparkles } from 'lucide-react';

interface Props {
  onClose: () => void;
}

export const GuideModal: React.FC<Props> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
      <div className="w-[700px] max-w-full bg-[#2a2a2e] border border-[#141416] rounded shadow-2xl flex flex-col max-h-[88vh] overflow-hidden">
        <div className="h-10 bg-[#212125] border-b border-[#141416] px-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#49a4ec]" />
            <span className="font-bold text-[13px] text-white">
              Guida Rapida — Maia Boom Harmony 22
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#3a3a42]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-[12px] text-[#d6d6dc] leading-relaxed">
          <div className="bg-[#212b38] border border-[#2d82c7]/60 rounded p-3 flex gap-2.5">
            <Sparkles className="w-5 h-5 text-[#facc15] shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Benvenuta in Maia Boom Harmony 22!</strong>
              <p className="text-[11px] text-[#bfd9f2] mt-0.5">
                Questa applicazione riproduce l'interfaccia, i nomi e il flusso di lavoro di{' '}
                <strong>Toon Boom Harmony 22</strong> (compreso il manuale <em>Harmony 22 Gaming</em>) così puoi esercitarti a casa con animazione Frame-by-Frame, Cut-Out Rigging, Game Bones, Palettes ed export per Unity.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-[#222226] border border-[#3a3a42] rounded p-3 space-y-1.5">
              <h3 className="font-bold text-[#49a4ec]">1. Disegno & Frame-by-Frame</h3>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                <li><strong>Brush (B)</strong> / <strong>Pencil (P)</strong>: disegna con mouse o tavoletta grafica (supporta pressione e <em>Stabilizer</em>).</li>
                <li><strong>Paint Bucket (G)</strong>: clicca su una forma chiusa per riempirla con il <em>Colour Pot</em> attivo.</li>
                <li><strong>Onion Skin</strong>: attiva nella toolbar per vedere i frame precedenti in <span className="text-[#f87171]">rosso</span> e i successivi in <span className="text-[#4ade80]">verde</span>.</li>
                <li><strong>Drawing Substitutions (Tab Subs)</strong>: crea più versioni di una parte (es. gli occhi <em>Open / HalfBlink / Blink</em>) e scambiale con <code>[</code> e <code>]</code>!</li>
              </ul>
            </div>

            <div className="bg-[#222226] border border-[#3a3a42] rounded p-3 space-y-1.5">
              <h3 className="font-bold text-[#86efac]">2. Rigging Cut-Out & Pegs</h3>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                <li><strong>Pegs & Gerarchia</strong>: crea un <em>Master Peg</em> e collega i Peg delle parti (<code>Ctrl+P</code> aggiunge un Parent Peg).</li>
                <li><strong>Rotate / Pivot (R)</strong>: sposta il perno blu su spalle, gomiti e anche prima di animare (Manuale p.10-11).</li>
                <li><strong>Transform (Shift+T)</strong>: sposta, ruota e scala i Peg nella Camera View. Con <strong>Animate</strong> attivo crea automaticamente i Keyframe!</li>
                <li><strong>Node View</strong>: guarda il grafo dei nodi (Peg verdi, Drawing blu, Cutter arancioni, Composite e Display).</li>
              </ul>
            </div>

            <div className="bg-[#222226] border border-[#3a3a42] rounded p-3 space-y-1.5">
              <h3 className="font-bold text-[#c084fc]">3. Funzioni Harmony 22 Gaming</h3>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                <li><strong>Palette Variations (Tab Colour)</strong>: clicca <em>Clone</em> su una palette (es. <code>Kitsune-Autumn</code>) e cambia colore a tutto il personaggio all'istante!</li>
                <li><strong>Game Bone (Alt+G)</strong>: anima la coda con deformazione lineare compatibile con Unity.</li>
                <li><strong>Cutter & bake_ Groups</strong>: maschere (es. <code>Blush_Cutter</code>) e gruppi con prefisso <code>bake_</code> per esportare effetti complessi.</li>
                <li><strong>Anchor & Metadata</strong>: evidenzia in rosso i punti di aggancio prop e usa il prefisso <code>game.</code> nel Metadata Editor.</li>
              </ul>
            </div>

            <div className="bg-[#222226] border border-[#3a3a42] rounded p-3 space-y-1.5">
              <h3 className="font-bold text-[#fcd34d]">4. Scorciatoie da Tastiera</h3>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                <span><code>Enter</code> Play / Stop</span>
                <span><code>,</code> / <code>.</code> Frame - / +</span>
                <span><code>F5</code> Extend Exposure</span>
                <span><code>F6</code> / <code>F7</code> + / - Keyframe</span>
                <span><code>B</code> / <code>P</code> / <code>E</code> Draw</span>
                <span><code>V</code> Select · <code>G</code> Fill</span>
                <span><code>Shift+T</code> Transform</span>
                <span><code>R</code> Pivot · <code>Alt+G</code> Bone</span>
                <span><code>[</code> / <code>]</code> Swap Drawing</span>
                <span><code>Spazio+Drag</code> Sposta vista</span>
                <span><code>Cmd+Z</code> Undo</span>
                <span><code>Cmd+S</code> Salva (.mbh)</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#9a9aa4] border-t border-[#3a3a42] pt-3">
            <strong>Salvataggio automatico:</strong> il tuo lavoro viene salvato automaticamente nel browser, ma puoi anche salvare file <code>.mbh</code> sul Mac dal menu <strong>File &gt; Salva Progetto</strong> o esportare in <strong>Video WebM</strong>, <strong>Sequenza PNG</strong>, <strong>EaselJS</strong> e <strong>.tbg / XML per Unity</strong>!
          </div>
        </div>

        <div className="h-11 bg-[#212125] border-t border-[#141416] px-4 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[#2d82c7] hover:bg-[#3895e0] text-white font-semibold text-[11px]"
          >
            Inizia ad Animare!
          </button>
        </div>
      </div>
    </div>
  );
};
