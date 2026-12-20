import type {
  AmbientEffectType,
  LayoutPosition,
  MonthIndex,
  WallpaperPack,
} from "@/types";
import { MONTH_SLUGS } from "./dates";

interface MonthlySceneSpec {
  title: string;
  caption: string;
  focalPointX: number;
  focalPointY: number;
  preferredLayout: LayoutPosition;
  ambientEffect: AmbientEffectType;
}

function buildDefaultPack(config: {
  id: string;
  slug: string;
  name: string;
  description: string;
  culturalTheme: string;
  typographyProfile: WallpaperPack["typographyProfile"];
  preferredHolidayRegion: string;
  scenes: Record<MonthIndex, MonthlySceneSpec>;
}): WallpaperPack {
  const now = "2026-01-01T00:00:00.000Z";
  const wallpapers: WallpaperPack["wallpapers"] = {};

  for (let m = 0; m < 12; m++) {
    const month = m as MonthIndex;
    const monthSlug = MONTH_SLUGS[month];
    const spec = config.scenes[month];
    const imageUrl = `/packs/${config.slug}/${monthSlug}.webp`;

    wallpapers[month] = {
      id: `${config.id}-${monthSlug}`,
      packId: config.id,
      month,
      title: spec.title,
      caption: spec.caption,
      imageAssetId: `builtin:${config.slug}:${monthSlug}`,
      imageUrl,
      thumbnailUrl: imageUrl,
      width: 1920,
      height: 1080,
      focalPointX: spec.focalPointX,
      focalPointY: spec.focalPointY,
      preferredLayout: spec.preferredLayout,
      ambientEffect: spec.ambientEffect,
      isPlaceholder: true,
      contentHash: `builtin-${config.slug}-${monthSlug}-v1`,
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    id: config.id,
    name: config.name,
    description: config.description,
    creator: "Stilldays Editorial Atelier",
    coverImageId: `builtin:${config.slug}:october`,
    coverImageUrl: `/packs/${config.slug}/cover.webp`,
    category: "cultural",
    culturalTheme: config.culturalTheme,
    type: "default",
    status: "complete",
    wallpapers,
    typographyProfile: config.typographyProfile,
    preferredHolidayRegion: config.preferredHolidayRegion,
    isEditorialPlaceholder: true,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

export const DEFAULT_WALLPAPER_PACKS: WallpaperPack[] = [
  buildDefaultPack({
    id: "pack-indian-heritage",
    slug: "indian",
    name: "Indian Heritage",
    description:
      "Twelve luminous vignettes of Indian seasons, courtyards, monsoon reflections, festive diyas, and quiet everyday poetry.",
    culturalTheme: "Indian Seasonal & Folk Editorial",
    typographyProfile: "editorial-serif",
    preferredHolidayRegion: "IN",
    scenes: {
      0: {
        title: "Makar Sankranti Skies",
        caption: "Traditional kite flying against a warm golden winter sky.",
        focalPointX: 72,
        focalPointY: 48,
        preferredLayout: "left",
        ambientEffect: "dust",
      },
      1: {
        title: "Indigo Courtyard",
        caption: "Hand-dyed fabrics drying in the breeze of an old stone courtyard.",
        focalPointX: 30,
        focalPointY: 42,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      2: {
        title: "Palette of Spring",
        caption: "Vibrant Holi powders drifting through sunlit spring air.",
        focalPointX: 28,
        focalPointY: 48,
        preferredLayout: "right",
        ambientEffect: "dust",
      },
      3: {
        title: "Harvest Archway",
        caption: "Carved sandstone arches, blooming amaltas, and golden grain.",
        focalPointX: 72,
        focalPointY: 50,
        preferredLayout: "left",
        ambientEffect: "leaves",
      },
      4: {
        title: "Afternoon Shade",
        caption: "Songbirds resting beside an earthen clay water bowl in May heat.",
        focalPointX: 32,
        focalPointY: 54,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      5: {
        title: "Sherbet Cart",
        caption: "A street-side vendor with jewel-toned glass syrup bottles.",
        focalPointX: 28,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      6: {
        title: "Monsoon Reflections",
        caption: "Rain-slick cobblestones, shared umbrellas, and emerald mist.",
        focalPointX: 68,
        focalPointY: 48,
        preferredLayout: "left",
        ambientEffect: "rain",
      },
      7: {
        title: "Lotus Dawn",
        caption: "A wooden skiff gliding across a tranquil lotus-filled lake.",
        focalPointX: 70,
        focalPointY: 56,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      8: {
        title: "Folk Tapestry",
        caption: "Hand-painted motifs and adorned ceremonial folk craft.",
        focalPointX: 28,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      9: {
        title: "Festival of Lamps",
        caption: "Concentric clay diyas casting amber warmth into the autumn night.",
        focalPointX: 70,
        focalPointY: 58,
        preferredLayout: "left",
        ambientEffect: "glow",
      },
      10: {
        title: "Emerald Canopy",
        caption: "Rose-ringed parakeets perched in lush post-monsoon foliage.",
        focalPointX: 32,
        focalPointY: 50,
        preferredLayout: "right",
        ambientEffect: "leaves",
      },
      11: {
        title: "Winter Rooftops",
        caption: "Pigeons wheeling above warm terraces in crisp December sunlight.",
        focalPointX: 74,
        focalPointY: 52,
        preferredLayout: "left",
        ambientEffect: "dust",
      },
    },
  }),
  buildDefaultPack({
    id: "pack-american-heritage",
    slug: "american",
    name: "American Heritage",
    description:
      "Nostalgic Americana painted in warm film tones—timber cabins, neon diners, canyon horizons, coastal beacons, and snowbound towns.",
    culturalTheme: "Americana Landscape & Nostalgia",
    typographyProfile: "classic-serif",
    preferredHolidayRegion: "US",
    scenes: {
      0: {
        title: "Timberline Snow",
        caption: "Snow-covered cedar cabins nestled beneath towering evergreens.",
        focalPointX: 72,
        focalPointY: 54,
        preferredLayout: "left",
        ambientEffect: "snow",
      },
      1: {
        title: "Midnight Diner",
        caption: "Warm tungsten booths glowing softly along a quiet winter avenue.",
        focalPointX: 30,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "glow",
      },
      2: {
        title: "Prairie Bloom",
        caption: "Early spring wildflowers rippling across open golden grasslands.",
        focalPointX: 68,
        focalPointY: 58,
        preferredLayout: "left",
        ambientEffect: "dust",
      },
      3: {
        title: "Brownstone Morning",
        caption: "Historic brick stoops framed by budding street maples.",
        focalPointX: 28,
        focalPointY: 50,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      4: {
        title: "Granite Valley",
        caption: "Mist rising across sheer national park cliffs at first light.",
        focalPointX: 70,
        focalPointY: 48,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      5: {
        title: "Atlantic Beacon",
        caption: "A whitewashed coastal lighthouse standing over calm June tides.",
        focalPointX: 72,
        focalPointY: 46,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      6: {
        title: "Summer Harbor",
        caption: "Lantern strings and warm twilight reflections over a lakeside pier.",
        focalPointX: 30,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "glow",
      },
      7: {
        title: "Open Highway",
        caption: "Golden-hour desert mesas along an unhurried August road trip.",
        focalPointX: 68,
        focalPointY: 54,
        preferredLayout: "left",
        ambientEffect: "dust",
      },
      8: {
        title: "Orchard Harvest",
        caption: "Sun-dappled apple orchards and wooden bushel crates in September.",
        focalPointX: 30,
        focalPointY: 54,
        preferredLayout: "right",
        ambientEffect: "leaves",
      },
      9: {
        title: "October Barn",
        caption: "Copper maple leaves and pumpkins along a quiet country lane.",
        focalPointX: 70,
        focalPointY: 54,
        preferredLayout: "left",
        ambientEffect: "leaves",
      },
      10: {
        title: "Hearth & Harvest",
        caption: "A warm countryside farmhouse glowing at dusk in late November.",
        focalPointX: 28,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "glow",
      },
      11: {
        title: "Snowbound Main Street",
        caption: "Quiet winter storefronts draped in festive evergreen lights.",
        focalPointX: 70,
        focalPointY: 52,
        preferredLayout: "left",
        ambientEffect: "snow",
      },
    },
  }),
  buildDefaultPack({
    id: "pack-european-heritage",
    slug: "european",
    name: "European Heritage",
    description:
      "Regional portraits across Europe—Alpine snows, Parisian cafés, Dutch tulip rows, Aegean coastlines, lavender fields, and winter markets.",
    culturalTheme: "European Regional Editorial",
    typographyProfile: "editorial-serif",
    preferredHolidayRegion: "FR",
    scenes: {
      0: {
        title: "Alpine Sanctuary",
        caption: "Snow-laden chalets tucked below twilight mountain ridges.",
        focalPointX: 70,
        focalPointY: 50,
        preferredLayout: "left",
        ambientEffect: "snow",
      },
      1: {
        title: "Rue des Rosiers",
        caption: "Rain-kissed cobblestones and glowing corner bistro windows.",
        focalPointX: 30,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "glow",
      },
      2: {
        title: "Morning Flower Market",
        caption: "Buckets of early spring anemones and mimosa along a stone square.",
        focalPointX: 28,
        focalPointY: 54,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      3: {
        title: "Lowland Tulips",
        caption: "Windmills rising beyond vibrant geometric Dutch tulip rows.",
        focalPointX: 72,
        focalPointY: 52,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      4: {
        title: "Terracotta Coast",
        caption: "Sun-bleached stone steps descending toward a tranquil cove.",
        focalPointX: 70,
        focalPointY: 50,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      5: {
        title: "Tuscan Cypress",
        caption: "Golden June vineyards winding along rolling Italian hills.",
        focalPointX: 30,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "dust",
      },
      6: {
        title: "Aegean Blue",
        caption: "Whitewashed Cycladic arches framing crystalline turquoise water.",
        focalPointX: 72,
        focalPointY: 48,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      7: {
        title: "Provence Lavender",
        caption: "Sunlit purple rows stretching toward distant limestone hills.",
        focalPointX: 28,
        focalPointY: 54,
        preferredLayout: "right",
        ambientEffect: "dust",
      },
      8: {
        title: "Highland Viaduct",
        caption: "A classic stone railway arch winding through early autumn hills.",
        focalPointX: 70,
        focalPointY: 48,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      9: {
        title: "Medieval Spire",
        caption: "Amber forest canopies surrounding an ancient stone bell tower.",
        focalPointX: 30,
        focalPointY: 50,
        preferredLayout: "right",
        ambientEffect: "leaves",
      },
      10: {
        title: "November Fog",
        caption: "Gas lamps glowing through silver river mist on historic stones.",
        focalPointX: 70,
        focalPointY: 52,
        preferredLayout: "left",
        ambientEffect: "rain",
      },
      11: {
        title: "Winter Square",
        caption: "Timber market stalls aglow beneath a frost-rimmed cathedral spire.",
        focalPointX: 30,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "snow",
      },
    },
  }),
  buildDefaultPack({
    id: "pack-chinese-heritage",
    slug: "chinese",
    name: "Chinese Heritage",
    description:
      "Ink-wash serenity and seasonal poetry—snow-dusted eaves, lantern alleys, misty karst peaks, lotus gardens, golden ginkgos, and bamboo mist.",
    culturalTheme: "Chinese Ink & Architectural Poetry",
    typographyProfile: "classic-serif",
    preferredHolidayRegion: "CN",
    scenes: {
      0: {
        title: "Snow on Curved Eaves",
        caption: "Quiet snow settling across traditional upturned tiled rooftops.",
        focalPointX: 72,
        focalPointY: 50,
        preferredLayout: "left",
        ambientEffect: "snow",
      },
      1: {
        title: "Lantern Corridor",
        caption: "Warm crimson silk lanterns illuminating stone courtyard alleys.",
        focalPointX: 30,
        focalPointY: 50,
        preferredLayout: "right",
        ambientEffect: "glow",
      },
      2: {
        title: "Courtyard Peach Blossoms",
        caption: "Delicate pink blossoms framing a moon-gate courtyard wall.",
        focalPointX: 70,
        focalPointY: 48,
        preferredLayout: "left",
        ambientEffect: "leaves",
      },
      3: {
        title: "Misty Karst Temple",
        caption: "Layered ink-blue mountain peaks and pine-shrouded temple roofs.",
        focalPointX: 68,
        focalPointY: 52,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      4: {
        title: "Terraced Tea Hills",
        caption: "Emerald tea terraces curving softly through morning valley haze.",
        focalPointX: 30,
        focalPointY: 54,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      5: {
        title: "River Lantern Skiff",
        caption: "A wooden sampan drifting across jade waters at dusk.",
        focalPointX: 70,
        focalPointY: 56,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      6: {
        title: "Classical Lotus Pond",
        caption: "Broad jade lotus pads and blossoms beside a scholar's pavilion.",
        focalPointX: 30,
        focalPointY: 54,
        preferredLayout: "right",
        ambientEffect: "none",
      },
      7: {
        title: "Cloud Village",
        caption: "Whitewashed Huizhou gables nestled in serene summer valleys.",
        focalPointX: 70,
        focalPointY: 52,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      8: {
        title: "Mid-Autumn Moon",
        caption: "A luminous full moon suspended over classical wooden eaves.",
        focalPointX: 72,
        focalPointY: 42,
        preferredLayout: "left",
        ambientEffect: "glow",
      },
      9: {
        title: "Golden Ginkgo Alley",
        caption: "Fan-shaped amber leaves drifting past vermilion temple walls.",
        focalPointX: 30,
        focalPointY: 52,
        preferredLayout: "right",
        ambientEffect: "leaves",
      },
      10: {
        title: "Bamboo Mist",
        caption: "Slender green bamboo stalks fading into cool autumn mountain fog.",
        focalPointX: 72,
        focalPointY: 50,
        preferredLayout: "left",
        ambientEffect: "none",
      },
      11: {
        title: "Pagoda in Winter Stillness",
        caption: "A tranquil multi-tiered pagoda rising above snow-dusted pines.",
        focalPointX: 30,
        focalPointY: 48,
        preferredLayout: "right",
        ambientEffect: "snow",
      },
    },
  }),
];

export function getDefaultPackById(id: string): WallpaperPack | undefined {
  return DEFAULT_WALLPAPER_PACKS.find((p) => p.id === id);
}
