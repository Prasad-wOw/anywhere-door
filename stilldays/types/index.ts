export type MonthIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type MonthSlug =
  | "january"
  | "february"
  | "march"
  | "april"
  | "may"
  | "june"
  | "july"
  | "august"
  | "september"
  | "october"
  | "november"
  | "december";

export type LayoutPosition =
  | "left"
  | "right"
  | "center"
  | "upper-left"
  | "upper-right"
  | "bottom-left"
  | "bottom-right"
  | "bottom-horizontal"
  | "split"
  | "compact-portrait";

export type TypographyProfileId =
  | "editorial-serif"
  | "classic-serif"
  | "contemporary-sans"
  | "minimal-geometric"
  | "humanist-sans"
  | "expressive-display";

export type FontFamilyKey =
  | "cormorant"
  | "playfair"
  | "dmserif"
  | "baskerville"
  | "manrope"
  | "inter"
  | "space"
  | "notoserif";

export type DiffusionTreatment =
  | "directional-gradient"
  | "radial-wash"
  | "ambient-wash"
  | "vignette"
  | "feathered-shadow"
  | "subtle-highlight";

export type AmbientEffectType =
  | "none"
  | "leaves"
  | "snow"
  | "rain"
  | "dust"
  | "glow";

export type ViewportCategory = "mobile" | "tablet" | "desktop" | "ultrawide";

export interface AdaptiveTheme {
  dominantColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  foregroundColor: string;
  mutedTextColor: string;
  highlightColor: string;
  shadowColor: string;
  monthFont: FontFamilyKey;
  dateFont: FontFamilyKey;
  fontWeight: number;
  fontScale: number;
  letterSpacing: string;
  layoutPosition: LayoutPosition;
  textAlignment: "left" | "center" | "right";
  gradientCSS: string;
  diffusionIntensity: number;
  diffusionTreatment: DiffusionTreatment;
  shadowCSS: string;
  wallpaperFocalPoint: { x: number; y: number };
  contrastScore: number;
  isDarkBackground: boolean;
  temperature: "warm" | "cool" | "neutral";
  averageLuminance: number;
  analysisVersion: string;
}

export interface ThemeOverrides {
  layoutPosition?: LayoutPosition | "auto";
  monthFont?: FontFamilyKey | "auto";
  dateFont?: FontFamilyKey | "auto";
  fontSizeScale?: number;
  fontWeight?: number;
  foregroundColor?: string;
  accentColor?: string;
  gradientIntensity?: number;
  diffusionIntensity?: number;
  calendarScale?: number;
  dateSpacing?: number;
  wallpaperZoom?: number;
  focalPointX?: number;
  focalPointY?: number;
  vignetteStrength?: number;
  textShadowEnabled?: boolean;
  showWeekdays?: boolean;
  showHolidays?: boolean;
  showTaskIndicators?: boolean;
}

export type OverrideScope = "wallpaper" | "pack" | "global";

export interface ImageAsset {
  id: string;
  originalFilename: string;
  mimeType: string;
  imageBlob?: Blob;
  imageUrl?: string;
  cloudStoragePath?: string;
  thumbnailBlob?: Blob;
  thumbnailUrl?: string;
  width: number;
  height: number;
  size: number;
  contentHash: string;
  createdAt: string;
}

export interface MonthlyWallpaper {
  id: string;
  packId: string;
  month: MonthIndex;
  title?: string;
  caption?: string;
  imageAssetId: string;
  portraitImageAssetId?: string;
  imageUrl?: string;
  portraitImageUrl?: string;
  thumbnailUrl?: string;
  width: number;
  height: number;
  focalPointX: number; // 0..100
  focalPointY: number; // 0..100
  preferredLayout?: LayoutPosition;
  ambientEffect?: AmbientEffectType;
  isPlaceholder?: boolean;
  contentHash: string;
  adaptiveTheme?: AdaptiveTheme;
  manualOverrides?: ThemeOverrides;
  createdAt: string;
  updatedAt: string;
}

export type PackType = "default" | "custom";
export type PackStatus = "draft" | "complete";
export type PackCategory =
  | "cultural"
  | "nature"
  | "architecture"
  | "editorial"
  | "minimal"
  | "personal";

export interface WallpaperPack {
  id: string;
  name: string;
  description: string;
  creator: string;
  coverImageId?: string;
  coverImageUrl?: string;
  category: PackCategory;
  culturalTheme: string;
  type: PackType;
  status: PackStatus;
  wallpapers: Partial<Record<MonthIndex, MonthlyWallpaper>>;
  typographyProfile: TypographyProfileId;
  themeOverrides?: ThemeOverrides;
  preferredHolidayRegion?: string;
  isEditorialPlaceholder?: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export type TaskPriority = "low" | "medium" | "high";
export type RecurringFrequency = "none" | "daily" | "weekly" | "monthly" | "yearly";

export interface RecurringRule {
  frequency: RecurringFrequency;
  interval: number;
  endDate?: string; // YYYY-MM-DD
}

export interface Task {
  id: string;
  date: string; // Local date YYYY-MM-DD, never UTC shifted
  title: string;
  description?: string;
  completed: boolean;
  priority: TaskPriority;
  dueTime?: string; // HH:mm
  timezone?: string;
  subtasks: Subtask[];
  recurringRule?: RecurringRule;
  recurringSeriesId?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface CustomHoliday {
  id: string;
  date: string; // YYYY-MM-DD or MM-DD for annual
  annual: boolean;
  name: string;
  type: "holiday" | "anniversary" | "birthday" | "custom";
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
  region: string;
  type: "public" | "observance" | "cultural" | "custom";
}

export interface UserPreferences {
  id: string;
  activePackId: string;
  recentPackIds: string[];
  selectedMonth: MonthIndex;
  selectedYear: number;
  locale: string;
  firstDayOfWeek: 0 | 1; // 0 = Sunday, 1 = Monday
  holidayRegions: string[];
  showHolidays: boolean;
  showWeekNumbers: boolean;
  dateFormat: "iso" | "mdy" | "dmy";
  calendarScale: number;
  adaptiveThemeEnabled: boolean;
  animationEnabled: boolean;
  animationSpeed: "calm" | "snappy";
  reducedMotion: boolean;
  ambientEffectsEnabled: boolean;
  immersiveMode: boolean;
  pureWallpaperMode: boolean;
  taskIndicatorStyle: "dot" | "ring" | "bar";
  showCompletedTasks: boolean;
  defaultTaskPriority: TaskPriority;
  wallpaperQuality: "high" | "balanced";
  themeOverrides: ThemeOverrides;
  updatedAt: string;
}

export interface AnalysisCacheEntry {
  cacheKey: string; // contentHash:version:viewportCategory:focalX:focalY
  contentHash: string;
  analysisVersion: string;
  viewportCategory: ViewportCategory;
  theme: AdaptiveTheme;
  createdAt: string;
}

export interface PackManifest {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  creator: string;
  category: PackCategory;
  culturalTheme: string;
  typographyProfile: TypographyProfileId;
  preferredHolidayRegion?: string;
  coverPath?: string;
  themeOverrides?: ThemeOverrides;
  createdAt: string;
  updatedAt: string;
  version: number;
  months: Record<
    MonthSlug,
    {
      path: string;
      portraitPath?: string;
      title?: string;
      caption?: string;
      focalPointX: number;
      focalPointY: number;
      preferredLayout?: LayoutPosition;
      ambientEffect?: AmbientEffectType;
      manualOverrides?: ThemeOverrides;
    }
  >;
}
