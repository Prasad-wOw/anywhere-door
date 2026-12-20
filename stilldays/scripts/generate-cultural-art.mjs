/**
 * Stilldays Editorial Artwork Generator
 * Generates 48 bespoke 1920x1080 landscape WebP editorial illustrations
 * (+ 4 pack covers) across the four launch cultural collections:
 *   - indian/
 *   - american/
 *   - european/
 *   - chinese/
 *
 * Each scene preserves intentional negative space on either the left or right
 * side for seamless calendar integration, with multi-layered gradients,
 * painterly brushwork, atmospheric lighting, and subtle paper grain.
 */

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const OUTPUT_ROOT = path.resolve(process.cwd(), "public", "packs");
const WIDTH = 1920;
const HEIGHT = 1080;

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

// Scene specifications: bg stops, ambient mood, subject side ("left" | "right"), motif key
const PACK_SCENES = {
  indian: [
    { bg: ["#1f1914", "#47311d", "#8d5824"], glow: "#f3b155", accent: "#e86a3a", side: "right", motif: "kites" },
    { bg: ["#0d272c", "#144750", "#1e636d"], glow: "#f2a93b", accent: "#e85d3f", side: "left", motif: "courtyard_fabrics" },
    { bg: ["#241b25", "#3f2e3e", "#5b4156"], glow: "#f497c2", accent: "#ffd166", side: "left", motif: "holi_colors" },
    { bg: ["#233322", "#3a4f33", "#5c6d45"], glow: "#e6b84c", accent: "#c95838", side: "right", motif: "sandstone_arch" },
    { bg: ["#3a2812", "#67471e", "#8f652b"], glow: "#f4cb76", accent: "#b85d38", side: "left", motif: "clay_bowl_birds" },
    { bg: ["#3e2c11", "#6c4d19", "#976f27"], glow: "#ffe082", accent: "#39a9a9", side: "left", motif: "sherbet_cart" },
    { bg: ["#0b161a", "#172d34", "#274952"], glow: "#80cbc4", accent: "#d8b467", side: "right", motif: "monsoon_umbrella" },
    { bg: ["#141312", "#26231d", "#3d382a"], glow: "#e48ca5", accent: "#7da87b", side: "right", motif: "lotus_boat" },
    { bg: ["#261924", "#452a3f", "#663a57"], glow: "#f2b857", accent: "#e05a6d", side: "left", motif: "folk_camel" },
    { bg: ["#160c07", "#32180c", "#592b12"], glow: "#ffb74d", accent: "#ff7043", side: "right", motif: "diya_rangoli" },
    { bg: ["#1f2a17", "#364622", "#516332"], glow: "#9ccc65", accent: "#ef5350", side: "left", motif: "parrots_branch" },
    { bg: ["#131d29", "#243547", "#3e556b"], glow: "#f2c17d", accent: "#90a4ae", side: "right", motif: "winter_rooftop" },
  ],
  american: [
    { bg: ["#111b28", "#22364d", "#395673"], glow: "#ffe2b0", accent: "#7fa6c9", side: "right", motif: "snow_cabins" },
    { bg: ["#101420", "#1f273c", "#323a54"], glow: "#ff8a65", accent: "#4dd0e1", side: "left", motif: "neon_diner" },
    { bg: ["#2b3622", "#4b5b36", "#7a8955"], glow: "#f7d469", accent: "#e57373", side: "right", motif: "wildflowers" },
    { bg: ["#281d1a", "#4a332b", "#6e4c3f"], glow: "#f4b982", accent: "#7ca27a", side: "left", motif: "brownstone" },
    { bg: ["#18242b", "#2a414a", "#4a6b73"], glow: "#f8c98a", accent: "#8aa89a", side: "right", motif: "canyon_valley" },
    { bg: ["#132638", "#20435f", "#34688c"], glow: "#fff3c4", accent: "#e06d53", side: "right", motif: "lighthouse" },
    { bg: ["#101829", "#1d2c4a", "#324973"], glow: "#ffd54f", accent: "#ef5350", side: "left", motif: "harbor_lanterns" },
    { bg: ["#2b1915", "#5c3123", "#9c5234"], glow: "#ffca7a", accent: "#d47d56", side: "right", motif: "desert_highway" },
    { bg: ["#2b2517", "#4f4324", "#7b6533"], glow: "#f2c66d", accent: "#d9534f", side: "left", motif: "apple_orchard" },
    { bg: ["#261710", "#4d2a19", "#7d4525"], glow: "#ff9e44", accent: "#d84315", side: "right", motif: "autumn_barn" },
    { bg: ["#1f1814", "#3d2c22", "#5e4332"], glow: "#ffbe6b", accent: "#b86b43", side: "left", motif: "harvest_hearth" },
    { bg: ["#0e1824", "#1b2e42", "#2d4966"], glow: "#ffd98e", accent: "#e57373", side: "right", motif: "snowy_town" },
  ],
  european: [
    { bg: ["#d7e2ec", "#b5cadb", "#8eaec7"], glow: "#fff2d6", accent: "#395168", side: "right", motif: "alpine_village" },
    { bg: ["#1a1824", "#2f2a3d", "#493e54"], glow: "#ffbe76", accent: "#e77f67", side: "left", motif: "paris_cafe" },
    { bg: ["#dce3dc", "#b9cabd", "#8ea799"], glow: "#fff0b3", accent: "#d65a6f", side: "left", motif: "flower_market" },
    { bg: ["#dfe8ef", "#bad0df", "#8ab0c9"], glow: "#ffe082", accent: "#e55b5b", side: "right", motif: "dutch_tulips" },
    { bg: ["#1a2b36", "#2b4959", "#467082"], glow: "#ffd099", accent: "#d97b54", side: "right", motif: "mediterranean_cove" },
    { bg: ["#2e2b1b", "#544c2b", "#7d6f3d"], glow: "#ffe099", accent: "#526e45", side: "left", motif: "tuscan_vineyard" },
    { bg: ["#e3eff7", "#b5d8ee", "#7cb7dc"], glow: "#ffffff", accent: "#1b5e91", side: "right", motif: "greek_island" },
    { bg: ["#262033", "#433659", "#695487"], glow: "#f7cf92", accent: "#b388eb", side: "left", motif: "lavender_fields" },
    { bg: ["#242921", "#3f4a39", "#636e53"], glow: "#f4c87a", accent: "#b85c38", side: "right", motif: "stone_viaduct" },
    { bg: ["#261c15", "#4c3523", "#785332"], glow: "#ffb74d", accent: "#c64b2c", side: "left", motif: "medieval_spire" },
    { bg: ["#161a1e", "#272e36", "#3d4652"], glow: "#f6c978", accent: "#78909c", side: "right", motif: "foggy_cobblestone" },
    { bg: ["#141b26", "#253145", "#3a4c69"], glow: "#ffd180", accent: "#c94c4c", side: "left", motif: "winter_square" },
  ],
  chinese: [
    { bg: ["#d9e0e5", "#b8c5cf", "#93a6b5"], glow: "#f7efe2", accent: "#a83c32", side: "right", motif: "snow_eaves" },
    { bg: ["#1a0e10", "#38181b", "#592226"], glow: "#ff8a50", accent: "#e53935", side: "left", motif: "lantern_alley" },
    { bg: ["#ebdcdc", "#d4baba", "#b59195"], glow: "#fff3f3", accent: "#d4627e", side: "right", motif: "peach_blossoms" },
    { bg: ["#d4dfe0", "#adc2c4", "#7e9ca1"], glow: "#f4efe4", accent: "#354f52", side: "right", motif: "karst_mist" },
    { bg: ["#1b2920", "#2f4736", "#4b6b52"], glow: "#e6d89e", accent: "#81b29a", side: "left", motif: "tea_terraces" },
    { bg: ["#162426", "#273f42", "#3e6266"], glow: "#f3c785", accent: "#d16b4f", side: "right", motif: "river_sampan" },
    { bg: ["#1d2b24", "#2f473b", "#496957"], glow: "#f7b2c4", accent: "#74a57f", side: "left", motif: "lotus_pavilion" },
    { bg: ["#d9e2dc", "#b5c7bc", "#8aa395"], glow: "#faf6ee", accent: "#344e41", side: "right", motif: "cloud_village" },
    { bg: ["#111722", "#1e2a3d", "#324461"], glow: "#ffe9b3", accent: "#c98b4c", side: "right", motif: "autumn_moon" },
    { bg: ["#2b2114", "#4d3b1f", "#755a2c"], glow: "#ffd54f", accent: "#b83b2b", side: "left", motif: "ginkgo_alley" },
    { bg: ["#cad6ce", "#a2b5a8", "#778f7f"], glow: "#eef3ef", accent: "#2d4739", side: "right", motif: "bamboo_mist" },
    { bg: ["#dde4ea", "#b8c6d1", "#8ea2b3"], glow: "#ffffff", accent: "#37474f", side: "left", motif: "snow_pagoda" },
  ],
};

function renderCanvasScript() {
  return `
  window.renderScene = function(scene, width, height, seedIndex) {
    const canvas = document.getElementById('art');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Deterministic PRNG
    let seed = (seedIndex + 1) * 9301 + 49297;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    const isLight = (function() {
      const hex = scene.bg[0].replace('#', '');
      const r = parseInt(hex.slice(0,2),16);
      const g = parseInt(hex.slice(2,4),16);
      const b = parseInt(hex.slice(4,6),16);
      return (0.299*r + 0.587*g + 0.114*b) > 155;
    })();

    const cx = scene.side === 'right' ? width * 0.72 : width * 0.28;
    const cy = height * 0.54;

    // 1. Atmospheric base gradient
    const baseGrad = ctx.createLinearGradient(0, 0, width, height);
    baseGrad.addColorStop(0, scene.bg[0]);
    baseGrad.addColorStop(0.55, scene.bg[1]);
    baseGrad.addColorStop(1, scene.bg[2]);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Ambient focal glow behind subject side
    const radial = ctx.createRadialGradient(cx, cy * 0.88, 20, cx, cy * 0.88, width * 0.52);
    radial.addColorStop(0, scene.glow + (isLight ? '88' : '44'));
    radial.addColorStop(0.45, scene.glow + (isLight ? '33' : '1c'));
    radial.addColorStop(1, 'transparent');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, width, height);

    // 3. Soft horizon & distant atmospheric bands
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const baseH = height * (0.58 + i * 0.08);
      ctx.moveTo(0, height);
      ctx.lineTo(0, baseH);
      for (let x = 0; x <= width; x += 60) {
        const wave = Math.sin(x * 0.003 + i * 1.6 + seedIndex) * (34 - i * 5) + Math.cos(x * 0.007 - i) * 14;
        ctx.lineTo(x, baseH + wave);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = isLight
        ? \`rgba(35, 52, 68, \${0.06 + i * 0.04})\`
        : \`rgba(10, 14, 18, \${0.14 + i * 0.1})\`;
      ctx.fill();
    }

    // 4. Motif artwork concentrated around cx, cy (leaving opposite side calm for calendar)
    ctx.save();
    const ink = isLight ? '#23303d' : '#14171c';
    const warmInk = isLight ? '#382c25' : '#1d1612';

    const m = scene.motif;

    if (m === 'kites') {
      // Sun disc + flying kites & delicate strings
      ctx.fillStyle = scene.glow + 'cc';
      ctx.beginPath(); ctx.arc(cx + 80, height * 0.32, 96, 0, Math.PI * 2); ctx.fill();
      const kiteColors = ['#e86a3a', '#f3b155', '#4db6ac', '#e55b6f', '#ffd54f'];
      for (let k = 0; k < 9; k++) {
        const kx = cx - 220 + rand() * 480;
        const ky = height * 0.16 + rand() * 440;
        const ks = 22 + rand() * 26;
        ctx.save();
        ctx.translate(kx, ky);
        ctx.rotate((rand() - 0.5) * 0.7);
        ctx.fillStyle = kiteColors[k % kiteColors.length];
        ctx.beginPath();
        ctx.moveTo(0, -ks); ctx.lineTo(ks * 0.75, 0); ctx.lineTo(0, ks); ctx.lineTo(-ks * 0.75, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, ks); ctx.quadraticCurveTo(25, ks + 45, -18, ks + 90); ctx.stroke();
        ctx.restore();
      }
      // Rooftop silhouette
      ctx.fillStyle = warmInk;
      ctx.fillRect(cx - 260, height * 0.76, 560, height * 0.25);
      ctx.beginPath(); ctx.arc(cx - 40, height * 0.72, 26, 0, Math.PI * 2); ctx.fill();
    } else if (m === 'courtyard_fabrics') {
      // Clothesline + glowing draped saris/fabrics
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx - 340, height * 0.18); ctx.quadraticCurveTo(cx, height * 0.24, cx + 360, height * 0.16); ctx.stroke();
      const drapes = [
        { x: cx - 220, w: 120, h: 240, c: '#d87c3a' },
        { x: cx - 60, w: 160, h: 360, c: '#f2a93b' },
        { x: cx + 140, w: 130, h: 250, c: '#c94338' },
      ];
      for (const d of drapes) {
        const g = ctx.createLinearGradient(d.x, height * 0.2, d.x + d.w, height * 0.2 + d.h);
        g.addColorStop(0, d.c); g.addColorStop(1, '#591d14');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(d.x, height * 0.2);
        ctx.quadraticCurveTo(d.x + d.w * 0.5, height * 0.22, d.x + d.w, height * 0.19);
        ctx.lineTo(d.x + d.w - 10, height * 0.2 + d.h);
        ctx.quadraticCurveTo(d.x + d.w * 0.5, height * 0.2 + d.h + 18, d.x + 8, height * 0.2 + d.h - 8);
        ctx.closePath(); ctx.fill();
      }
    } else if (m === 'holi_colors' || m === 'flower_market' || m === 'wildflowers') {
      // Luminous floral / color clouds
      const cols = m === 'holi_colors'
        ? ['#f06292', '#ffb74d', '#4dd0e1', '#ba68c8', '#fff176']
        : m === 'flower_market'
          ? ['#e57373', '#f06292', '#ffd54f', '#ffffff', '#ba68c8']
          : ['#ffd54f', '#ff8a65', '#e57373', '#fff59d', '#81c784'];
      for (let i = 0; i < 65; i++) {
        const bx = cx + (rand() - 0.5) * 580;
        const by = cy + (rand() - 0.45) * 440;
        const br = 12 + rand() * 52;
        ctx.fillStyle = cols[i % cols.length] + (i % 3 === 0 ? 'aa' : '66');
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
    } else if (m === 'diya_rangoli') {
      // Concentric glowing diyas
      const rings = [60, 125, 195, 265];
      rings.forEach((rad, rIdx) => {
        const count = 8 + rIdx * 6;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          const dx = cx + Math.cos(ang) * rad;
          const dy = height * 0.68 + Math.sin(ang) * rad * 0.42;
          const fg = ctx.createRadialGradient(dx, dy - 6, 1, dx, dy, 28);
          fg.addColorStop(0, '#fff8e1');
          fg.addColorStop(0.4, '#ffb74d');
          fg.addColorStop(1, 'transparent');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(dx, dy, 28, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff59d';
          ctx.beginPath(); ctx.ellipse(dx, dy - 5, 4, 8, 0, 0, Math.PI * 2); ctx.fill();
        }
      });
      // Graceful kneeling silhouette lighting a diya
      ctx.fillStyle = '#2d100a';
      ctx.beginPath(); ctx.arc(cx - 24, height * 0.36, 28, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 42, height * 0.39);
      ctx.quadraticCurveTo(cx - 10, height * 0.42, cx + 16, height * 0.56);
      ctx.quadraticCurveTo(cx - 28, height * 0.59, cx - 64, height * 0.54);
      ctx.closePath(); ctx.fill();
      // Extended arm toward flame
      ctx.strokeStyle = '#2d100a'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 18, height * 0.44); ctx.lineTo(cx + 22, height * 0.50); ctx.stroke();
    } else if (m === 'monsoon_umbrella') {
      // Diagonal rain streaks + umbrella silhouette + street reflection
      ctx.strokeStyle = 'rgba(200, 235, 240, 0.22)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 160; i++) {
        const rx = rand() * width;
        const ry = rand() * height;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 22, ry + 56); ctx.stroke();
      }
      ctx.fillStyle = '#265c66';
      ctx.beginPath(); ctx.arc(cx, height * 0.42, 130, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0c161a';
      ctx.fillRect(cx - 28, height * 0.45, 56, 260);
      // Warm street reflection
      const refG = ctx.createRadialGradient(cx, height * 0.85, 10, cx, height * 0.85, 240);
      refG.addColorStop(0, 'rgba(128, 203, 196, 0.32)');
      refG.addColorStop(1, 'transparent');
      ctx.fillStyle = refG;
      ctx.fillRect(cx - 260, height * 0.72, 520, 260);
    } else if (m === 'lotus_boat' || m === 'river_sampan' || m === 'lotus_pavilion') {
      // Tranquil water + wooden boat + glowing lotus blossoms
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let i = 0; i < 18; i++) {
        ctx.fillRect(cx - 280 + rand() * 520, height * 0.68 + rand() * 240, 60 + rand() * 140, 2);
      }
      // Boat
      ctx.fillStyle = warmInk;
      ctx.beginPath();
      ctx.moveTo(cx - 180, height * 0.68);
      ctx.quadraticCurveTo(cx, height * 0.76, cx + 190, height * 0.67);
      ctx.lineTo(cx + 150, height * 0.72);
      ctx.quadraticCurveTo(cx, height * 0.79, cx - 140, height * 0.72);
      ctx.closePath(); ctx.fill();
      // Lotuses
      for (let i = 0; i < 14; i++) {
        const lx = cx - 320 + rand() * 640;
        const ly = height * 0.72 + rand() * 190;
        ctx.fillStyle = '#3b5c42';
        ctx.beginPath(); ctx.ellipse(lx, ly + 8, 28, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = scene.glow;
        ctx.beginPath(); ctx.arc(lx, ly, 10, 0, Math.PI * 2); ctx.fill();
      }
    } else if (m === 'lantern_alley' || m === 'harbor_lanterns' || m === 'paris_cafe' || m === 'neon_diner' || m === 'winter_square') {
      // Warm glowing lanterns / lit arches & windows
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 260, height * 0.25, 520, height * 0.75);
      for (let i = 0; i < 7; i++) {
        const lx = cx - 210 + i * 70;
        const ly = height * 0.34 + Math.sin(i * 0.9) * 36;
        const lg = ctx.createRadialGradient(lx, ly, 4, lx, ly, 72);
        lg.addColorStop(0, '#fff5cc');
        lg.addColorStop(0.35, scene.glow + 'cc');
        lg.addColorStop(1, 'transparent');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 72, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = scene.accent;
        ctx.beginPath(); ctx.ellipse(lx, ly, 16, 22, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (m === 'snow_cabins' || m === 'alpine_village' || m === 'snowy_town' || m === 'snow_eaves' || m === 'snow_pagoda') {
      // Architectural silhouettes + warm glowing windows + snowfall
      ctx.fillStyle = ink;
      // Roof / pagoda / chalet tiers
      for (let t = 0; t < 3; t++) {
        const w = 320 - t * 65;
        const y = height * (0.64 - t * 0.12);
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.55, y);
        ctx.quadraticCurveTo(cx, y - 56, cx + w * 0.55, y);
        ctx.lineTo(cx + w * 0.42, y + 64);
        ctx.lineTo(cx - w * 0.42, y + 64);
        ctx.closePath(); ctx.fill();
        // Snow trim
        ctx.fillStyle = '#f4f7fa';
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.56, y);
        ctx.quadraticCurveTo(cx, y - 60, cx + w * 0.56, y);
        ctx.quadraticCurveTo(cx, y - 44, cx - w * 0.56, y);
        ctx.fill();
        ctx.fillStyle = ink;
      }
      // Warm windows
      ctx.fillStyle = '#ffd180';
      ctx.fillRect(cx - 48, height * 0.58, 32, 42);
      ctx.fillRect(cx + 16, height * 0.58, 32, 42);
      // Snowflakes
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      for (let s = 0; s < 130; s++) {
        ctx.beginPath();
        ctx.arc(rand() * width, rand() * height, 1.2 + rand() * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (m === 'lighthouse') {
      // Coastal lighthouse tower + sweeping beam
      ctx.fillStyle = 'rgba(255, 243, 196, 0.26)';
      ctx.beginPath();
      ctx.moveTo(cx, height * 0.26);
      ctx.lineTo(cx - 560, height * 0.1);
      ctx.lineTo(cx - 560, height * 0.44);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f5f2eb';
      ctx.beginPath();
      ctx.moveTo(cx - 34, height * 0.72);
      ctx.lineTo(cx - 18, height * 0.28);
      ctx.lineTo(cx + 18, height * 0.28);
      ctx.lineTo(cx + 34, height * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = scene.accent;
      ctx.fillRect(cx - 24, height * 0.44, 48, 38);
      ctx.fillStyle = '#fff59d';
      ctx.beginPath(); ctx.arc(cx, height * 0.26, 16, 0, Math.PI * 2); ctx.fill();
    } else if (m === 'greek_island') {
      // Cycladic white domes + azure sea
      ctx.fillStyle = '#1b5e91';
      ctx.fillRect(0, height * 0.68, width, height * 0.32);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 200, height * 0.48, 360, height * 0.26);
      ctx.fillStyle = '#1e73be';
      ctx.beginPath(); ctx.arc(cx - 40, height * 0.48, 78, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 95, height * 0.53, 52, Math.PI, 0); ctx.fill();
    } else if (m === 'dutch_tulips' || m === 'lavender_fields' || m === 'tea_terraces' || m === 'tuscan_vineyard') {
      // Sweeping perspective rows + iconic silhouette (windmill / cypress / tea pickers)
      const rowCols = m === 'dutch_tulips'
        ? ['#e55b5b', '#ffd54f', '#f06292', '#ff8a65']
        : m === 'lavender_fields'
          ? ['#7e57c2', '#9575cd', '#5e35b1', '#b39ddb']
          : ['#4b6b52', '#618264', '#38543e', '#799c7b'];
      for (let r = 0; r < 8; r++) {
        ctx.fillStyle = rowCols[r % rowCols.length] + 'cc';
        ctx.beginPath();
        ctx.moveTo(cx - 320 + r * 85, height);
        ctx.lineTo(cx - 40 + r * 14, height * 0.54);
        ctx.lineTo(cx - 20 + r * 14, height * 0.54);
        ctx.lineTo(cx - 250 + r * 85, height);
        ctx.closePath(); ctx.fill();
      }
      // Windmill or Cypress focal
      ctx.fillStyle = ink;
      if (m === 'dutch_tulips') {
        ctx.fillRect(cx - 22, height * 0.32, 44, 160);
        ctx.strokeStyle = ink; ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(cx - 95, height * 0.26); ctx.lineTo(cx + 95, height * 0.44);
        ctx.moveTo(cx + 95, height * 0.26); ctx.lineTo(cx - 95, height * 0.44);
        ctx.stroke();
      } else {
        for (let t = 0; t < 4; t++) {
          ctx.beginPath();
          ctx.ellipse(cx - 90 + t * 65, height * 0.42, 18, 92, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (m === 'bamboo_mist' || m === 'parrots_branch' || m === 'ginkgo_alley' || m === 'autumn_barn' || m === 'apple_orchard' || m === 'peach_blossoms') {
      // Botanical branches / bamboo stalks + drifting leaves or birds
      ctx.strokeStyle = ink;
      for (let b = 0; b < 7; b++) {
        const bx = cx - 220 + b * 75 + (rand() - 0.5) * 30;
        ctx.lineWidth = 6 + rand() * 8;
        ctx.beginPath();
        ctx.moveTo(bx, height);
        ctx.quadraticCurveTo(bx + (rand() - 0.5) * 40, height * 0.5, bx + (rand() - 0.5) * 50, height * 0.12);
        ctx.stroke();
      }
      for (let l = 0; l < 55; l++) {
        const lx = cx + (rand() - 0.5) * 620;
        const ly = height * 0.15 + rand() * 680;
        ctx.fillStyle = (l % 2 === 0 ? scene.accent : scene.glow) + 'cc';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 10 + rand() * 14, 5 + rand() * 7, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (m === 'winter_rooftop') {
      // Golden winter sun + terraced rooftops + wheeling pigeons
      const sunG = ctx.createRadialGradient(cx + 60, height * 0.34, 12, cx + 60, height * 0.34, 180);
      sunG.addColorStop(0, '#ffe3a8');
      sunG.addColorStop(0.45, scene.glow + '88');
      sunG.addColorStop(1, 'transparent');
      ctx.fillStyle = sunG;
      ctx.beginPath(); ctx.arc(cx + 60, height * 0.34, 180, 0, Math.PI * 2); ctx.fill();
      // Stepped sunlit terrace & parapet
      ctx.fillStyle = '#18212b';
      ctx.beginPath();
      ctx.moveTo(cx - 360, height);
      ctx.lineTo(cx - 360, height * 0.72);
      ctx.lineTo(cx - 40, height * 0.64);
      ctx.lineTo(cx + 340, height * 0.74);
      ctx.lineTo(cx + 340, height);
      ctx.closePath(); ctx.fill();
      // Standing figure watching birds
      ctx.fillStyle = '#121820';
      ctx.beginPath(); ctx.arc(cx + 120, height * 0.54, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx + 105, height * 0.56, 30, 120);
      // Wheeling birds across twilight sky
      ctx.strokeStyle = 'rgba(235, 240, 246, 0.65)';
      ctx.lineWidth = 2.2;
      for (let b = 0; b < 14; b++) {
        const bx = cx - 210 + rand() * 440;
        const by = height * 0.24 + rand() * 240;
        const bw = 10 + rand() * 10;
        ctx.beginPath();
        ctx.moveTo(bx - bw, by + 4);
        ctx.quadraticCurveTo(bx - bw * 0.4, by - 6, bx, by);
        ctx.quadraticCurveTo(bx + bw * 0.4, by - 6, bx + bw, by + 4);
        ctx.stroke();
      }
    } else {
      // Architectural arches / bridges / moon / desert road / rooftops
      ctx.fillStyle = scene.glow + 'dd';
      ctx.beginPath(); ctx.arc(cx + 40, height * 0.34, 84, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(cx - 320, height * 0.78);
      ctx.quadraticCurveTo(cx - 120, height * 0.46, cx + 60, height * 0.58);
      ctx.quadraticCurveTo(cx + 220, height * 0.68, cx + 340, height * 0.78);
      ctx.lineTo(cx + 340, height);
      ctx.lineTo(cx - 320, height);
      ctx.closePath(); ctx.fill();
      // Archway or viaduct piers
      ctx.fillStyle = scene.accent + 'aa';
      for (let p = 0; p < 4; p++) {
        ctx.fillRect(cx - 190 + p * 110, height * 0.56, 28, 220);
      }
    }
    ctx.restore();

    // 5. Soft calming wash on the calendar side so negative space stays clean
    const calmX = scene.side === 'right' ? 0 : width;
    const targetX = scene.side === 'right' ? width * 0.52 : width * 0.48;
    const calmGrad = ctx.createLinearGradient(calmX, 0, targetX, 0);
    calmGrad.addColorStop(0, scene.bg[0] + 'dd');
    calmGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = calmGrad;
    ctx.fillRect(0, 0, width, height);

    // 6. Subtle tactile paper grain overlay
    const grainCanvas = document.createElement('canvas');
    grainCanvas.width = 256;
    grainCanvas.height = 256;
    const gctx = grainCanvas.getContext('2d');
    const imgData = gctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
      const v = 128 + (rand() - 0.5) * 44;
      imgData.data[i] = v;
      imgData.data[i+1] = v;
      imgData.data[i+2] = v;
      imgData.data[i+3] = 14;
    }
    gctx.putImageData(imgData, 0, 0);
    const pat = ctx.createPattern(grainCanvas, 'repeat');
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, width, height);
  };
  `;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;overflow:hidden;background:#000;">
        <canvas id="art" width="${WIDTH}" height="${HEIGHT}"></canvas>
        <script>${renderCanvasScript()}</script>
      </body>
    </html>
  `);

  let generatedCount = 0;
  for (const [packSlug, scenes] of Object.entries(PACK_SCENES)) {
    const packDir = path.join(OUTPUT_ROOT, packSlug);
    fs.mkdirSync(packDir, { recursive: true });

    for (let m = 0; m < 12; m++) {
      const monthSlug = MONTHS[m];
      const scene = scenes[m];
      await page.evaluate(
        ({ s, w, h, idx }) => window.renderScene(s, w, h, idx),
        { s: scene, w: WIDTH, h: HEIGHT, idx: generatedCount }
      );
      const canvasEl = await page.$("#art");
      const outPath = path.join(packDir, `${monthSlug}.webp`);
      const pngBuffer = await canvasEl.screenshot({ type: "png" });

      // Convert PNG buffer to WebP inside browser canvas for true .webp assets
      const webpBase64 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = "data:image/png;base64," + b64;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        c.getContext("2d").drawImage(img, 0, 0);
        return c.toDataURL("image/webp", 0.88).split(",")[1];
      }, pngBuffer.toString("base64"));

      fs.writeFileSync(outPath, Buffer.from(webpBase64, "base64"));
      if (m === 9) {
        // Use October hero artwork as cover.webp
        fs.writeFileSync(path.join(packDir, "cover.webp"), Buffer.from(webpBase64, "base64"));
      }
      generatedCount++;
      process.stdout.write(`\rGenerated ${generatedCount}/48: ${packSlug}/${monthSlug}.webp`);
    }
  }

  console.log("\nAll 48 editorial pack artworks + 4 covers generated.");
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
