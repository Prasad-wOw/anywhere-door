export interface MonthlyWallpaper {
  month: string; // '01'..'12'
  monthIndex: number; // 0..11
  name: string;
  subject: string;
  accent: string;
  isDarkArtwork: boolean;
  dataUrl: string;
  remoteUrl: string;
}

export const MONTHLY_WALLPAPERS: MonthlyWallpaper[] = [
  {
    month: '01',
    monthIndex: 0,
    name: 'January',
    subject: 'Aurora over ice',
    accent: '#34d399',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-01.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/Aurora_Borealis_-_Iceland_-_2_Nov._2013.jpg/960px-Aurora_Borealis_-_Iceland_-_2_Nov._2013.jpg',
  },
  {
    month: '02',
    monthIndex: 1,
    name: 'February',
    subject: 'Camellia blooms',
    accent: '#e11d48',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-02.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c9/Pink_Camellia_%28249215873%29.jpeg/960px-Pink_Camellia_%28249215873%29.jpeg',
  },
  {
    month: '03',
    monthIndex: 2,
    name: 'March',
    subject: 'Spring sky kites',
    accent: '#f59e0b',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-03.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Sky_Full_of_Kites_at_Shakrain_Festival.jpg/960px-Sky_Full_of_Kites_at_Shakrain_Festival.jpg',
  },
  {
    month: '04',
    monthIndex: 3,
    name: 'April',
    subject: 'Rain on city streets',
    accent: '#38bdf8',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-04.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/%282005%29_Neon_Reflections_%285704607800%29.jpg/960px-%282005%29_Neon_Reflections_%285704607800%29.jpg',
  },
  {
    month: '05',
    monthIndex: 4,
    name: 'May',
    subject: 'Wisteria canopy',
    accent: '#9333ea',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-05.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b9/Wisteria_on_Wisteria_Tunnel_in_Kawachi_Wisteria_Garden_20150509.JPG/960px-Wisteria_on_Wisteria_Tunnel_in_Kawachi_Wisteria_Garden_20150509.JPG',
  },
  {
    month: '06',
    monthIndex: 5,
    name: 'June',
    subject: 'Desert sunrise',
    accent: '#f97316',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-06.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Flickr_on_Sahara_%282357823967%29.jpg/960px-Flickr_on_Sahara_%282357823967%29.jpg',
  },
  {
    month: '07',
    monthIndex: 6,
    name: 'July',
    subject: 'Ocean waves',
    accent: '#0284c7',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-07.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/2021-10-09_15_14_27_Waves_from_the_Pacific_Ocean_crashing_onto_cliffs_within_Hawaii_Volcanoes_National_Park_in_Hawaii_County%2C_Hawaii.jpg/960px-2021-10-09_15_14_27_Waves_from_the_Pacific_Ocean_crashing_onto_cliffs_within_Hawaii_Volcanoes_National_Park_in_Hawaii_County%2C_Hawaii.jpg',
  },
  {
    month: '08',
    monthIndex: 7,
    name: 'August',
    subject: 'Sunflowers in bloom',
    accent: '#eab308',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-08.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/e/eb/Young_sunflower_with_clear_sky_background.jpg/960px-Young_sunflower_with_clear_sky_background.jpg',
  },
  {
    month: '09',
    monthIndex: 8,
    name: 'September',
    subject: 'Golden harvest',
    accent: '#d97706',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-09.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/4/41/Wheat_field_-_geograph.org.uk_-_595780.jpg',
  },
  {
    month: '10',
    monthIndex: 9,
    name: 'October',
    subject: 'Maple canopy',
    accent: '#dc2626',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-10.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/ba/%E3%82%82%E3%81%BF%E3%81%98%E3%81%AE%E7%B4%85%E8%91%89_Autumn_Maple_Leaves_%288316665157%29.jpg/960px-%E3%82%82%E3%81%BF%E3%81%98%E3%81%AE%E7%B4%85%E8%91%89_Autumn_Maple_Leaves_%288316665157%29.jpg',
  },
  {
    month: '11',
    monthIndex: 10,
    name: 'November',
    subject: 'Floating lanterns',
    accent: '#fb923c',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-11.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Festival_Yi_Peng._ChiangMai%2C_Tailandia._%2816786888573%29.jpg/960px-Festival_Yi_Peng._ChiangMai%2C_Tailandia._%2816786888573%29.jpg',
  },
  {
    month: '12',
    monthIndex: 11,
    name: 'December',
    subject: 'Alpine winter village',
    accent: '#60a5fa',
    isDarkArtwork: false,
    dataUrl: './wallpapers/month-12.jpg',
    remoteUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/Serfaus-village-winter.jpg/960px-Serfaus-village-winter.jpg',
  },
];

export function getMonthlyWallpaper(monthKey?: string): MonthlyWallpaper {
  if (!monthKey) return MONTHLY_WALLPAPERS[new Date().getMonth()];
  const found = MONTHLY_WALLPAPERS.find((w) => w.month === monthKey);
  return found ?? MONTHLY_WALLPAPERS[new Date().getMonth()];
}
