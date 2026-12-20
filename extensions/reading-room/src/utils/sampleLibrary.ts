import JSZip from 'jszip';

interface SampleSpec {
  id: string;
  title: string;
  author: string;
  year: string;
  publisher: string;
  description: string;
  palette: [string, string];
  chapters: { title: string; paragraphs: string[] }[];
}

const SAMPLE_SPECS: SampleSpec[] = [
  {
    id: 'sample-meditations',
    title: 'Meditations (Curated Selections)',
    author: 'Marcus Aurelius',
    year: '180 AD',
    publisher: 'Reading Room Classic Press',
    description:
      'Timeless Stoic reflections on focus, inner stillness, clarity of perception, and deliberate action.',
    palette: ['#5b21b6', '#8b5cf6'],
    chapters: [
      {
        title: 'Book IV · Inner Citadel',
        paragraphs: [
          'Men seek retreats for themselves, houses in the country, sea-shores, and mountains; and thou too art wont to desire such things very much. But this is altogether a mark of the most common sort of men, for it is in thy power whenever thou shalt choose to retire into thyself.',
          'For nowhere either with more quiet or more freedom from trouble does a man retire than into his own soul, particularly when he has within him such thoughts that by looking into them he is immediately in perfect tranquility.',
          'Constantly then give to thyself this retreat, and renew thyself; and let thy principles be brief and fundamental, which, as soon as thou shalt recur to them, will be sufficient to cleanse the soul completely, and to send thee back free from all discontent with the things to which thou returnest.',
          'The universe is transformation: life is opinion. Everything we hear is an opinion, not a fact. Everything we see is a perspective, not the truth.',
        ],
      },
      {
        title: 'Book V · Morning Intention',
        paragraphs: [
          'In the morning when thou risest unwillingly, let this thought be present: I am rising to the work of a human being. Why then am I dissatisfied if I am going to do the things for which I exist and for which I was brought into the world?',
          'Or was I made for this, to lie in the bed-clothes and keep myself warm? Dost thou not see the little plants, the little birds, the ants, the spiders, the bees working together to put in order their several parts of the universe?',
          'Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts. Dye it then with a continuous series of such thoughts as these: where a man can live, there he can also live well.',
        ],
      },
      {
        title: 'Book VII · Attention & Kindness',
        paragraphs: [
          'Look within. Within is the fountain of good, and it will ever bubble up, if thou wilt ever dig.',
          'Think not so much of what thou hast not as of what thou hast: but of the things which thou hast select the best, and then reflect how eagerly they would have been sought, if thou hadst them not.',
          'Do not indulge in dreams of having what you have not, but reckon up the chief of the blessings you do possess, and then thankfully remember how you would crave for them if they were not yours.',
        ],
      },
    ],
  },
  {
    id: 'sample-time-machine',
    title: 'The Time Machine (Opening Chapters)',
    author: 'H. G. Wells',
    year: '1895',
    publisher: 'Reading Room Classic Press',
    description:
      'A Victorian scientist demonstrates his brass-and-quartz mechanism built to navigate the fourth dimension.',
    palette: ['#9a3412', '#d97706'],
    chapters: [
      {
        title: 'I · Introduction to the Fourth Dimension',
        paragraphs: [
          'The Time Traveller (for so it will be convenient to speak of him) was expounding a recondite matter to us. His grey eyes shone and twinkled, and his usually pale face was flushed and animated. The fire burned brightly, and the soft radiance of the incandescent lights in the lilies of silver caught the bubbles that flashed and passed in our glasses.',
          '“You must follow me carefully. I shall have to controvert one or two ideas that are almost universally accepted. The geometry, for instance, they taught you at school is founded on a misconception.”',
          '“Clearly,” the Time Traveller proceeded, “any real body must have extension in four directions: it must have Length, Breadth, Thickness, and—Duration. But through a natural infirmity of the flesh, which I will explain to you in a moment, we incline to overlook this fact. There are really four dimensions, three which we call the three planes of Space, and a fourth, Time.”',
        ],
      },
      {
        title: 'II · The Miniature Machine',
        paragraphs: [
          '“The thing the Time Traveller held in his hand was a glittering metallic framework, scarcely larger than a small clock, and very delicately made. There was ivory in it, and some transparent crystalline substance. And now I must be explicit, for this that follows—unless his explanation is to be accepted—is an absolutely unaccountable thing.”',
          'He took one of the small octagonal tables that were scattered about the room, and set it in front of the fire, with two legs on the hearthrug. On this table he placed the mechanism. Then he drew up a chair, and sat down.',
          'We all saw the lever turn. I am absolutely certain there was no trick. There was a breath of wind, and the lamp flame jumped. One of the candles on the mantel was blown out, and the little machine suddenly swung round, became indistinct, was seen as a ghost for a second perhaps, as an eddy of faintly glittering brass and ivory; and it was gone—vanished!',
        ],
      },
      {
        title: 'III · Into the Distant Future',
        paragraphs: [
          '“I took the starting lever in one hand and the stopping one in the other, pressed the first, and almost immediately the second. I seemed to reel; I felt a nightmare sensation of falling; and, looking round, I saw the laboratory exactly as before.”',
          'Then I noted the clock. A moment before, as it seemed, it had stood at a minute or so past ten; now it was nearly half-past three! I drew a breath, set my teeth, gripped the starting lever with both hands, and went off with a thud.',
          'Night followed day like the flapping of a black wing. The dim suggestion of the laboratory seemed presently to fall away from me, and I saw the sun hopping swiftly across the sky, leaping it every minute, and every minute marking a day.',
        ],
      },
    ],
  },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildCoverSvg(spec: SampleSpec): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 580" width="400" height="580">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${spec.palette[0]}"/>
      <stop offset="100%" stop-color="${spec.palette[1]}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="580" fill="url(#bg)"/>
  <rect x="26" y="26" width="348" height="528" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2" rx="6"/>
  <rect x="36" y="36" width="328" height="508" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1" rx="4"/>
  <circle cx="200" cy="140" r="36" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
  <path d="M184 140 h32 M200 124 v32" stroke="rgba(255,255,255,0.75)" stroke-width="2" stroke-linecap="round"/>
  <text x="200" y="255" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="25" font-weight="bold">${escapeXml(spec.title.split('(')[0].trim())}</text>
  <text x="200" y="302" text-anchor="middle" fill="rgba(255,255,255,0.82)" font-family="Georgia, serif" font-size="16" font-style="italic">${escapeXml(spec.author)}</text>
  <text x="200" y="505" text-anchor="middle" fill="rgba(255,255,255,0.62)" font-family="system-ui, sans-serif" font-size="11" letter-spacing="3">CLASSIC EDITION · ${escapeXml(spec.year)}</text>
</svg>`;
}

export async function buildSampleEpubBuffers(): Promise<
  { fileName: string; buffer: ArrayBuffer }[]
> {
  const results: { fileName: string; buffer: ArrayBuffer }[] = [];

  for (const spec of SAMPLE_SPECS) {
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
    );

    zip.file('OEBPS/cover.svg', buildCoverSvg(spec));

    const manifestItems: string[] = [
      `<item id="cover-img" href="cover.svg" media-type="image/svg+xml" properties="cover-image"/>`,
      `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    ];
    const spineItems: string[] = [];
    const navItems: string[] = [];

    spec.chapters.forEach((ch, idx) => {
      const file = `ch${idx + 1}.xhtml`;
      manifestItems.push(
        `<item id="ch${idx + 1}" href="${file}" media-type="application/xhtml+xml"/>`
      );
      spineItems.push(`<itemref idref="ch${idx + 1}"/>`);
      navItems.push(`<li><a href="${file}">${escapeXml(ch.title)}</a></li>`);
      const bodyParagraphs = ch.paragraphs
        .map((p) => `    <p>${escapeXml(p)}</p>`)
        .join('\n');
      zip.file(
        `OEBPS/${file}`,
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>${escapeXml(ch.title)}</title></head>
  <body>
    <h1>${escapeXml(ch.title)}</h1>
${bodyParagraphs}
  </body>
</html>`
      );
    });

    zip.file(
      'OEBPS/nav.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <head><title>Table of Contents</title></head>
  <body>
    <nav epub:type="toc">
      <h1>Contents</h1>
      <ol>
        ${navItems.join('\n        ')}
      </ol>
    </nav>
  </body>
</html>`
    );

    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${spec.id}</dc:identifier>
    <dc:title>${escapeXml(spec.title)}</dc:title>
    <dc:creator>${escapeXml(spec.author)}</dc:creator>
    <dc:publisher>${escapeXml(spec.publisher)}</dc:publisher>
    <dc:date>${escapeXml(spec.year)}</dc:date>
    <dc:language>en</dc:language>
    <dc:description>${escapeXml(spec.description)}</dc:description>
    <meta name="cover" content="cover-img"/>
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine>
    ${spineItems.join('\n    ')}
  </spine>
</package>`
    );

    const buffer = await zip.generateAsync({ type: 'arraybuffer' });
    results.push({
      fileName: `${spec.title}.epub`,
      buffer,
    });
  }

  return results;
}
