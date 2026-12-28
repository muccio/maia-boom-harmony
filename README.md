# Maia Boom Harmony 22

Studio gratuito e offline di **animazione 2D, Cut-Out Rigging, Game Bones e Sprite Sheet Export** ispirato a **Toon Boom Harmony 22**, realizzato per esercitarsi a casa con gli stessi concetti, pannelli e scorciatoie del corso di animazione.

## Funzionalità principali

- **Viste Harmony**: `Camera View`, `Drawing View` (con *Light Table*) e `Node View` interattiva (*Peg*, *Drawing `[tvg]`*, *Cutter*, *Game Bone*, *`bake_` Group*, *Composite*, *Display*).
- **16 strumenti vettoriali & animazione**: *Select*, *Contour Editor*, *Brush* (con supporto pressione tavoletta e *Stabilizer*), *Pencil*, *Eraser*, *Paint/Fill*, forme geometriche, *Text*, *Eyedropper*, *Transform*, *Rotate/Pivot*, *Game Bone Rigging*, *Hand*, *Zoom*.
- **Timeline completa**: gerarchia Peg/Drawing, *Onion Skin* (rosso/verde), *Keyframe* interpolati e *Constant/Stop-Motion*, *Exposure* (`F5`, `Alt+Shift+D`, `Alt+Shift+R`), **Scene Markers** per clip multiple (*Idle*, *Walk*, *Jump*), **Save As New Version** e importazione tracce **Audio**.
- **Colour View & Palette Variations**: *Scene Palettes* con **Clone** collegato agli stessi Color ID per cambiare i colori dell'intero personaggio in tempo reale, più **Drawing Substitutions** (`[` / `]`).
- **Pipeline Gaming & Export**:
  - **Export to Sprite Sheets** (4 schede: *Project Settings*, *Sprite Sheet*, *Sprite Resolutions*, *Palettes*) con generazione pacchetti **`.tbg`**, **XML Folder ZIP**, **EaselJS**, **Sequenza PNG** e **Video MP4/WebM**.
  - **Harmony Game Previewer** integrato per testare clip, FPS, *Stepped*, *Tint*, *Palette Variations* e *Skin Groups*.
  - **Anchors** (evidenziati in rosso) e **Metadata Editor** con prefisso `game.`.
- **Progetti pronti per esercitarsi**: rig cut-out completo *Kitsune Runner*, esercizio frame-by-frame *Palla Rimbalzante* e scene vuote `1024×1024 (Orthographic)` / `1920×1080 (Perspective)`.

## Download App Standalone macOS

Scarica l'ultima release (`Maia-Boom-Harmony-22-macOS-arm64.zip`) dalla sezione **Releases**, decomprimi lo ZIP e sposta **`Maia Boom Harmony 22.app`** nella cartella **Applicazioni**.

## Sviluppo e compilazione da sorgente

```bash
cd maia-boom-harmony
npm install

# Avvio in modalità sviluppo (browser)
npm run dev

# Compilazione app standalone nativa macOS (.app)
npm run build:macos
```
