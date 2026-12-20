import type { NotePaperStyle, ThemeMode } from '../types/anywhere';

export interface BackgroundPreset {
  id: string;
  name: string;
  mode: ThemeMode;
  canvasBg: string;
  dotColor: string;
  surfaceBg: string;
  textColor: string;
  accent: string;
  accentSoft: string;
  accentDarker: string;
  accentDarkest: string;
  accentHover: string;
}

export const LIGHT_PRESETS: BackgroundPreset[] = [
  { id: 'light-default', name: 'Warm Alabaster', mode: 'light', canvasBg: '#f6f4f0', dotColor: 'rgba(60, 52, 44, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#1f1d1b', accent: '#ec4899', accentSoft: 'rgba(236, 72, 153, 0.14)', accentDarker: '#db2777', accentDarkest: '#be185d', accentHover: '#f472b6' },
  { id: 'light-pastel-1', name: 'Soft Blush', mode: 'light', canvasBg: '#fbf1f2', dotColor: 'rgba(136, 56, 72, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#2b1b1e', accent: '#e11d48', accentSoft: 'rgba(225, 29, 72, 0.14)', accentDarker: '#be123c', accentDarkest: '#9f1239', accentHover: '#f43f5e' },
  { id: 'light-pastel-2', name: 'Apricot Mist', mode: 'light', canvasBg: '#fdf3ea', dotColor: 'rgba(148, 86, 42, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#2a1e15', accent: '#ea580c', accentSoft: 'rgba(234, 88, 12, 0.14)', accentDarker: '#c2410c', accentDarkest: '#9a3412', accentHover: '#f97316' },
  { id: 'light-pastel-3', name: 'Buttercream', mode: 'light', canvasBg: '#fbf7e7', dotColor: 'rgba(130, 108, 36, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#262214', accent: '#ca8a04', accentSoft: 'rgba(202, 138, 4, 0.15)', accentDarker: '#a16207', accentDarkest: '#854d0e', accentHover: '#eab308' },
  { id: 'light-pastel-4', name: 'Meadow Sage', mode: 'light', canvasBg: '#eff6f0', dotColor: 'rgba(54, 104, 68, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#17261c', accent: '#16a34a', accentSoft: 'rgba(22, 163, 74, 0.14)', accentDarker: '#15803d', accentDarkest: '#166534', accentHover: '#22c55e' },
  { id: 'light-pastel-5', name: 'Seafoam Mint', mode: 'light', canvasBg: '#edf6f5', dotColor: 'rgba(42, 106, 102, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#152625', accent: '#0d9488', accentSoft: 'rgba(13, 148, 136, 0.14)', accentDarker: '#0f766e', accentDarkest: '#115e59', accentHover: '#14b8a6' },
  { id: 'light-pastel-6', name: 'Sky Whisper', mode: 'light', canvasBg: '#eef4fb', dotColor: 'rgba(48, 88, 140, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#162130', accent: '#2563eb', accentSoft: 'rgba(37, 99, 235, 0.14)', accentDarker: '#1d4ed8', accentDarkest: '#1e40af', accentHover: '#3b82f6' },
  { id: 'light-pastel-7', name: 'Periwinkle', mode: 'light', canvasBg: '#f1f0fb', dotColor: 'rgba(72, 66, 140, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#1d1b31', accent: '#4f46e5', accentSoft: 'rgba(79, 70, 229, 0.14)', accentDarker: '#4338ca', accentDarkest: '#3730a3', accentHover: '#6366f1' },
  { id: 'light-pastel-8', name: 'Lavender Cloud', mode: 'light', canvasBg: '#f7f0fa', dotColor: 'rgba(112, 62, 134, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#28192e', accent: '#9333ea', accentSoft: 'rgba(147, 51, 234, 0.14)', accentDarker: '#7e22ce', accentDarkest: '#6b21a8', accentHover: '#a855f7' },
  { id: 'light-pastel-9', name: 'Warm Sand', mode: 'light', canvasBg: '#f4f0e8', dotColor: 'rgba(104, 88, 66, 0.14)', surfaceBg: 'rgba(255,255,255,0.88)', textColor: '#241f18', accent: '#b45309', accentSoft: 'rgba(180, 83, 9, 0.14)', accentDarker: '#92400e', accentDarkest: '#78350f', accentHover: '#d97706' },
];

export const DARK_PRESETS: BackgroundPreset[] = [
  { id: 'dark-default', name: 'Obsidian Ink', mode: 'dark', canvasBg: '#13151a', dotColor: 'rgba(220, 226, 238, 0.13)', surfaceBg: 'rgba(24,27,34,0.88)', textColor: '#f1f3f8', accent: '#f472b6', accentSoft: 'rgba(244, 114, 182, 0.16)', accentDarker: '#ec4899', accentDarkest: '#db2777', accentHover: '#f9a8d4' },
  { id: 'dark-pastel-1', name: 'Muted Rose', mode: 'dark', canvasBg: '#23191d', dotColor: 'rgba(240, 190, 204, 0.13)', surfaceBg: 'rgba(42,30,35,0.88)', textColor: '#f6eaee', accent: '#fb7185', accentSoft: 'rgba(251, 113, 133, 0.16)', accentDarker: '#f43f5e', accentDarkest: '#e11d48', accentHover: '#fda4af' },
  { id: 'dark-pastel-2', name: 'Dusk Terracotta', mode: 'dark', canvasBg: '#241b17', dotColor: 'rgba(240, 198, 174, 0.13)', surfaceBg: 'rgba(43,33,28,0.88)', textColor: '#f6ece6', accent: '#fb923c', accentSoft: 'rgba(251, 146, 60, 0.16)', accentDarker: '#f97316', accentDarkest: '#ea580c', accentHover: '#fdba74' },
  { id: 'dark-pastel-3', name: 'Olive Umber', mode: 'dark', canvasBg: '#201e16', dotColor: 'rgba(232, 220, 170, 0.13)', surfaceBg: 'rgba(38,35,26,0.88)', textColor: '#f4f1e4', accent: '#eab308', accentSoft: 'rgba(234, 179, 8, 0.16)', accentDarker: '#ca8a04', accentDarkest: '#a16207', accentHover: '#facc15' },
  { id: 'dark-pastel-4', name: 'Pine Moss', mode: 'dark', canvasBg: '#16201a', dotColor: 'rgba(182, 226, 196, 0.13)', surfaceBg: 'rgba(27,39,32,0.88)', textColor: '#e9f4ec', accent: '#34d399', accentSoft: 'rgba(52, 211, 153, 0.16)', accentDarker: '#10b981', accentDarkest: '#059669', accentHover: '#6ee7b7' },
  { id: 'dark-pastel-5', name: 'Deep Teal', mode: 'dark', canvasBg: '#152021', dotColor: 'rgba(176, 224, 226, 0.13)', surfaceBg: 'rgba(25,38,40,0.88)', textColor: '#e8f3f4', accent: '#2dd4bf', accentSoft: 'rgba(45, 212, 191, 0.16)', accentDarker: '#14b8a6', accentDarkest: '#0d9488', accentHover: '#5eead4' },
  { id: 'dark-pastel-6', name: 'Slate Indigo', mode: 'dark', canvasBg: '#161c26', dotColor: 'rgba(182, 204, 240, 0.13)', surfaceBg: 'rgba(27,34,46,0.88)', textColor: '#ebf0f8', accent: '#60a5fa', accentSoft: 'rgba(96, 165, 250, 0.16)', accentDarker: '#3b82f6', accentDarkest: '#2563eb', accentHover: '#93c5fd' },
  { id: 'dark-pastel-7', name: 'Midnight Iris', mode: 'dark', canvasBg: '#1a1826', dotColor: 'rgba(198, 190, 242, 0.13)', surfaceBg: 'rgba(32,29,46,0.88)', textColor: '#eeecf8', accent: '#818cf8', accentSoft: 'rgba(129, 140, 248, 0.16)', accentDarker: '#6366f1', accentDarkest: '#4f46e5', accentHover: '#a5b4fc' },
  { id: 'dark-pastel-8', name: 'Plum Velvet', mode: 'dark', canvasBg: '#211824', dotColor: 'rgba(226, 188, 236, 0.13)', surfaceBg: 'rgba(40,29,44,0.88)', textColor: '#f4ebf6', accent: '#c084fc', accentSoft: 'rgba(192, 132, 252, 0.16)', accentDarker: '#a855f7', accentDarkest: '#9333ea', accentHover: '#d8b4fe' },
  { id: 'dark-pastel-9', name: 'Espresso Charcoal', mode: 'dark', canvasBg: '#1e1b18', dotColor: 'rgba(224, 212, 196, 0.13)', surfaceBg: 'rgba(36,33,29,0.88)', textColor: '#f3eee8', accent: '#f59e0b', accentSoft: 'rgba(245, 158, 11, 0.16)', accentDarker: '#d97706', accentDarkest: '#b45309', accentHover: '#fbbf24' },
];

export const ALL_PRESETS: BackgroundPreset[] = [...LIGHT_PRESETS, ...DARK_PRESETS];

export function getPresetById(id?: string, fallbackMode: ThemeMode = 'light'): BackgroundPreset {
  const found = ALL_PRESETS.find((p) => p.id === id);
  if (found) return found;
  return fallbackMode === 'dark' ? DARK_PRESETS[0] : LIGHT_PRESETS[0];
}

export const NOTE_PAPER_STYLES: Record<
  NotePaperStyle,
  { label: string; bg: string; text: string; border: string; muted: string; swatch: string }
> = {
  dark: {
    label: 'Dark',
    bg: '#191c22',
    text: '#eef1f6',
    border: 'rgba(255,255,255,0.1)',
    muted: '#9ca3af',
    swatch: '#1f242d',
  },
  ivory: {
    label: 'Ivory',
    bg: '#fcf9f2',
    text: '#23201b',
    border: 'rgba(120,100,70,0.16)',
    muted: '#736b5e',
    swatch: '#f7f1e3',
  },
  sage: {
    label: 'Sage',
    bg: '#eef5ee',
    text: '#1c2a1f',
    border: 'rgba(60,105,68,0.18)',
    muted: '#536e58',
    swatch: '#dcebdd',
  },
  lilac: {
    label: 'Lilac',
    bg: '#f4effa',
    text: '#251c31',
    border: 'rgba(110,76,154,0.18)',
    muted: '#6b5785',
    swatch: '#e8dcf7',
  },
  peach: {
    label: 'Peach',
    bg: '#fdf2eb',
    text: '#2e1e15',
    border: 'rgba(170,98,62,0.18)',
    muted: '#875f4a',
    swatch: '#fae1d1',
  },
  blue: {
    label: 'Blue',
    bg: '#eef4fc',
    text: '#192436',
    border: 'rgba(62,102,165,0.18)',
    muted: '#52688a',
    swatch: '#dce9fa',
  },
};

export const STREAK_COLORS = [
  { id: 'coral', name: 'Coral', hex: '#ef6c57' },
  { id: 'amber', name: 'Amber', hex: '#e59934' },
  { id: 'emerald', name: 'Emerald', hex: '#2fb076' },
  { id: 'teal', name: 'Teal', hex: '#1ea8a8' },
  { id: 'sky', name: 'Sky', hex: '#3b82f6' },
  { id: 'indigo', name: 'Indigo', hex: '#6366f1' },
  { id: 'violet', name: 'Violet', hex: '#9355e8' },
  { id: 'rose', name: 'Rose', hex: '#ec4899' },
  { id: 'slate', name: 'Slate', hex: '#64748b' },
];

export interface ClockGradientPreset {
  id: string;
  name: string;
  css: string;
}

export const CLOCK_DARK_GRADIENTS: ClockGradientPreset[] = [
  { id: 'midnight-fjord', name: 'Midnight Fjord', css: 'linear-gradient(135deg, #0b132b 0%, #1c2541 55%, #3a506b 100%)' },
  { id: 'deep-pine', name: 'Deep Pine', css: 'linear-gradient(135deg, #081c15 0%, #1b4332 60%, #2d6a4f 100%)' },
  { id: 'obsidian-plum', name: 'Obsidian Plum', css: 'linear-gradient(135deg, #160f29 0%, #2b193d 55%, #482c5c 100%)' },
  { id: 'arctic-dusk', name: 'Arctic Dusk', css: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #334155 100%)' },
  { id: 'abyssal-teal', name: 'Abyssal Teal', css: 'linear-gradient(135deg, #041f25 0%, #0b3948 55%, #165b6d 100%)' },
  { id: 'volcanic-ash', name: 'Volcanic Ember', css: 'linear-gradient(135deg, #1a1110 0%, #3a1c1a 55%, #5c2c24 100%)' },
  { id: 'cedar-shadow', name: 'Cedar Shadow', css: 'linear-gradient(135deg, #1b1612 0%, #342921 55%, #524033 100%)' },
  { id: 'storm-indigo', name: 'Storm Indigo', css: 'linear-gradient(135deg, #0f1021 0%, #1d2244 55%, #323b70 100%)' },
  { id: 'nocturne-moss', name: 'Nocturne Moss', css: 'linear-gradient(135deg, #111a14 0%, #233326 55%, #384f3c 100%)' },
  { id: 'slate-rain', name: 'Slate Rain', css: 'linear-gradient(135deg, #131820 0%, #222b38 55%, #374558 100%)' },
  { id: 'velvet-wine', name: 'Velvet Wine', css: 'linear-gradient(135deg, #1c0d16 0%, #3b172c 55%, #592341 100%)' },
  { id: 'aurora-night', name: 'Aurora Night', css: 'linear-gradient(135deg, #07141f 0%, #0e2c3c 50%, #1b4852 100%)' },
];
