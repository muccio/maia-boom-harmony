export type CameraType = 'orthographic' | 'perspective';
export type DisplayMode = 'Display' | 'Display All';
export type LayerType = 'peg' | 'drawing' | 'cutter' | 'gamebone' | 'bake_group' | 'audio';
export type PivotMode = 'dont_use' | 'drawing_layer' | 'parent_peg';
export type EasingType = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'constant';

export type ToolType =
  | 'select'
  | 'contour'
  | 'brush'
  | 'pencil'
  | 'eraser'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'fill'
  | 'eyedropper'
  | 'text'
  | 'transform'
  | 'pivot'
  | 'gamebone'
  | 'hand'
  | 'zoom';

export interface SceneSettings {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  startFrame: number;
  stopFrame: number;
  cameraType: CameraType;
  displayMode: DisplayMode;
  backgroundColor: string; // 'transparent' or hex
}

export interface ColorPot {
  id: string;
  name: string;
  color: string; // hex #rrggbb
  alpha: number; // 0..1
  type: 'solid' | 'gradient';
  gradientEnd?: string;
}

export interface Palette {
  id: string;
  name: string;
  clonedFromId?: string;
  isDuplicate?: boolean;
  colors: ColorPot[];
}

export interface VectorPoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface VectorStroke {
  id: string;
  type: 'brush' | 'pencil' | 'line' | 'rect' | 'ellipse' | 'fill' | 'text';
  points: VectorPoint[];
  strokeColorId?: string;
  fillColorId?: string;
  strokeWidth: number;
  closed?: boolean;
  text?: string;
  fontSize?: number;
  opacity?: number;
}

export interface Drawing {
  id: string;
  name: string;
  strokes: VectorStroke[];
  pivot?: { x: number; y: number };
}

export interface Transform2D {
  x: number;
  y: number;
  z: number;
  rotation: number; // degrees
  scaleX: number;
  scaleY: number;
  skewX: number; // degrees
  opacity: number; // 0..1
}

export interface BonePoseEntry {
  angle: number; // delta angle in degrees relative to restAngle
  lengthScale?: number;
}

export interface Keyframe {
  frame: number;
  transform: Transform2D;
  easing: EasingType;
  bonePose?: Record<string, BonePoseEntry>;
}

export interface GameBone {
  id: string;
  name: string;
  parentBoneId: string | null;
  restX: number;
  restY: number;
  restAngle: number; // degrees
  length: number;
  radius: number;
}

export interface MetadataEntry {
  id: string;
  key: string;
  value: string;
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  parentId: string | null;
  order: number;
  visible: boolean;
  locked: boolean;
  onionSkin: boolean;
  collapsed: boolean;
  isAnchor?: boolean;
  pivot: { x: number; y: number };
  pivotMode: PivotMode;
  separatePosition: boolean;
  keyframes: Keyframe[];
  // Drawing layer fields
  drawings?: Record<string, Drawing>;
  drawingOrder?: string[];
  exposure?: Record<number, string>; // frame -> drawingId
  // Cutter layer fields
  matteLayerId?: string | null;
  targetLayerId?: string | null;
  invertedCutter?: boolean;
  // Game Bone layer fields
  bones?: GameBone[];
  // Audio layer fields
  audioName?: string;
  audioDataUrl?: string;
  audioStartFrame?: number;
  audioWaveform?: number[];
  // Node view position
  nodePos: { x: number; y: number };
  // Node metadata (manual p.12)
  metadata: MetadataEntry[];
  // Skin group name (manual p.1, p.21-22)
  skinGroup?: string;
}

export interface SceneMarker {
  id: string;
  name: string;
  startFrame: number;
  endFrame: number;
  color: string;
  notes?: string;
}

export interface SpriteResolution {
  id: string;
  name: string;
  width: number;
  height: number;
}

export interface ExportConfig {
  assetName: string;
  encodeAsTBG: boolean;
  useSceneMarkers: boolean;
  discretizationStep: number;
  maxSheetWidth: number;
  maxSheetHeight: number;
  padding: number;
  powerOfTwo: boolean;
  resolutions: SpriteResolution[];
  selectedPaletteIds: string[];
  stripPrefix: string;
}

export interface SceneVersionSnapshot {
  id: string;
  name: string;
  createdAt: string;
  layers: Layer[];
  markers: SceneMarker[];
  settings: SceneSettings;
}

export interface HarmonyProject {
  id: string;
  name: string;
  versionName: string;
  settings: SceneSettings;
  palettes: Palette[];
  activePaletteId: string;
  activeColorId: string;
  layers: Layer[];
  markers: SceneMarker[];
  sceneMetadata: MetadataEntry[];
  exportConfig: ExportConfig;
  versions: SceneVersionSnapshot[];
}

export interface ToolSettings {
  brushSize: number;
  pencilSize: number;
  eraserSize: number;
  stabilizer: number; // 0..100
  opacity: number; // 0..1
  fillShape: boolean;
  strokeShape: boolean;
  fillColorId: string | null;
  fontSize: number;
  keyframeEasing: EasingType;
  animateMode: boolean; // Harmony yellow/red Animate button (auto-keyframe vs rig setup)
  boneEditMode: 'rig' | 'pose';
  onionSkinEnabled: boolean;
  onionSkinPrev: number;
  onionSkinNext: number;
  lightTable: boolean;
  showFieldChart: boolean;
  showCameraMask: boolean;
  showPivots: boolean;
  showBones: boolean;
  showAnchors: boolean;
  steppedPreview: boolean;
}

export const DEFAULT_TRANSFORM: Transform2D = {
  x: 0,
  y: 0,
  z: 0,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  skewX: 0,
  opacity: 1,
};
