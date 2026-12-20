import {
  siAnthropic,
  siApple,
  siApplemusic,
  siAudacity,
  siBehance,
  siBlender,
  siBrave,
  siCloudflare,
  siDiscord,
  siDocker,
  siDribbble,
  siDropbox,
  siDuckduckgo,
  siFigma,
  siFirefox,
  siGimp,
  siGit,
  siGithub,
  siGitlab,
  siGmail,
  siGoogle,
  siGooglecalendar,
  siGooglechrome,
  siGoogledocs,
  siGoogledrive,
  siGooglegemini,
  siGooglemaps,
  siGooglemeet,
  siGooglesheets,
  siHuggingface,
  siInkscape,
  siInstagram,
  siKrita,
  siLinear,
  siNetflix,
  siNetlify,
  siNodedotjs,
  siObsidian,
  siObsstudio,
  siOpenai,
  siOpera,
  siPerplexity,
  siPinterest,
  siPostman,
  siPython,
  siReddit,
  siSoundcloud,
  siSpotify,
  siStackoverflow,
  siSteam,
  siTelegram,
  siTrello,
  siTwitch,
  siVercel,
  siVimeo,
  siVlcmediaplayer,
  siWhatsapp,
  siWikimediafoundation,
  siWikipedia,
  siX,
  siYoutube,
  siZoom,
} from 'simple-icons';

const CORE_SIMPLE_ICONS: Record<string, { path: string; hex: string; title: string }> = {
  siAnthropic,
  siApple,
  siApplemusic,
  siAudacity,
  siBehance,
  siBlender,
  siBrave,
  siCloudflare,
  siDiscord,
  siDocker,
  siDribbble,
  siDropbox,
  siDuckduckgo,
  siFigma,
  siFirefox,
  siGimp,
  siGit,
  siGithub,
  siGitlab,
  siGmail,
  siGoogle,
  siGooglecalendar,
  siGooglechrome,
  siGoogledocs,
  siGoogledrive,
  siGooglegemini,
  siGooglemaps,
  siGooglemeet,
  siGooglesheets,
  siHuggingface,
  siInkscape,
  siInstagram,
  siKrita,
  siLinear,
  siNetflix,
  siNetlify,
  siNodedotjs,
  siObsidian,
  siObsstudio,
  siOpenai,
  siOpera,
  siPerplexity,
  siPinterest,
  siPostman,
  siPython,
  siReddit,
  siSoundcloud,
  siSpotify,
  siStackoverflow,
  siSteam,
  siTelegram,
  siTrello,
  siTwitch,
  siVercel,
  siVimeo,
  siVlcmediaplayer,
  siWhatsapp,
  siWikimediafoundation,
  siWikipedia,
  siX,
  siYoutube,
  siZoom,
};
import { prefetchRemoteAssets } from './webStorage';
import {
  mdiApplication,
  mdiBookOpenPageVariant,
  mdiDoorOpen,
  mdiFileDocumentOutline,
  mdiFolder,
  mdiImage,
  mdiMicrosoftWindows,
  mdiMusic,
  mdiVideo,
  mdiWeb,
} from '@mdi/js';

export interface ResolvedBrandIcon {
  svgPath: string;
  hex: string;
  title: string;
}

const DOMAIN_TO_SI_KEY: Array<[RegExp, string]> = [
  [/docs\.google\.com/i, 'siGoogledocs'],
  [/sheets\.google\.com/i, 'siGooglesheets'],
  [/calendar\.google\.com/i, 'siGooglecalendar'],
  [/maps\.google\.com|google\.[a-z.]+\/maps/i, 'siGooglemaps'],
  [/meet\.google\.com/i, 'siGooglemeet'],
  [/mail\.google\.com|gmail/i, 'siGmail'],
  [/drive\.google\.com/i, 'siGoogledrive'],
  [/gemini\.google\.com/i, 'siGooglegemini'],
  [/youtube\.com|youtu\.be|music\.youtube\.com/i, 'siYoutube'],
  [/google\./i, 'siGoogle'],
  [/github\.com/i, 'siGithub'],
  [/spotify\.com/i, 'siSpotify'],
  [/soundcloud\.com/i, 'siSoundcloud'],
  [/music\.apple\.com/i, 'siApplemusic'],
  [/apple\.com/i, 'siApple'],
  [/instagram\.com/i, 'siInstagram'],
  [/vimeo\.com/i, 'siVimeo'],
  [/notion\.so|notion\.site/i, 'siNotion'],
  [/figma\.com/i, 'siFigma'],
  [/discord\.com|discord\.gg/i, 'siDiscord'],
  [/reddit\.com/i, 'siReddit'],
  [/^(?:www\.)?(?:x\.com|twitter\.com)/i, 'siX'],
  [/wikipedia\.org/i, 'siWikipedia'],
  [/netflix\.com/i, 'siNetflix'],
  [/twitch\.tv/i, 'siTwitch'],
  [/steampowered\.com|store\.steampowered/i, 'siSteam'],
  [/mozilla\.org|firefox/i, 'siFirefox'],
  [/duckduckgo\.com/i, 'siDuckduckgo'],
  [/whatsapp\.com/i, 'siWhatsapp'],
  [/t\.me|telegram\.org/i, 'siTelegram'],
  [/openai\.com|chatgpt\.com/i, 'siOpenai'],
  [/claude\.ai|anthropic\.com/i, 'siAnthropic'],
  [/perplexity\.ai/i, 'siPerplexity'],
  [/huggingface\.co/i, 'siHuggingface'],
  [/behance\.net/i, 'siBehance'],
  [/obsidian\.md/i, 'siObsidian'],
  [/stackoverflow\.com/i, 'siStackoverflow'],
  [/dribbble\.com/i, 'siDribbble'],
  [/trello\.com/i, 'siTrello'],
  [/linear\.app/i, 'siLinear'],
  [/vercel\.com/i, 'siVercel'],
  [/netlify\.com/i, 'siNetlify'],
  [/cloudflare\.com/i, 'siCloudflare'],
  [/gitlab\.com/i, 'siGitlab'],
  [/dropbox\.com/i, 'siDropbox'],
  [/pinterest\.com/i, 'siPinterest'],
  [/wikimedia\.org/i, 'siWikimediafoundation'],
];

const APP_NAME_TO_SI_KEY: Array<[RegExp, string]> = [
  [/\bspotify\b/i, 'siSpotify'],
  [/\bdiscord\b/i, 'siDiscord'],
  [/\bfirefox\b/i, 'siFirefox'],
  [/\bchrome\b/i, 'siGooglechrome'],
  [/\bsteam\b/i, 'siSteam'],
  [/\bobs\b|obs studio/i, 'siObsstudio'],
  [/\bvlc\b/i, 'siVlcmediaplayer'],
  [/\bblender\b/i, 'siBlender'],
  [/\bfigma\b/i, 'siFigma'],
  [/\bnotion\b/i, 'siNotion'],
  [/\btelegram\b/i, 'siTelegram'],
  [/\bwhatsapp\b/i, 'siWhatsapp'],
  [/\bgit\b/i, 'siGit'],
  [/\bdocker\b/i, 'siDocker'],
  [/\bpython\b/i, 'siPython'],
  [/\bnode\b/i, 'siNodedotjs'],
  [/\bpostman\b/i, 'siPostman'],
  [/\bgimp\b/i, 'siGimp'],
  [/\binkscape\b/i, 'siInkscape'],
  [/\baudacity\b/i, 'siAudacity'],
  [/\bkrita\b/i, 'siKrita'],
  [/\bbrave\b/i, 'siBrave'],
  [/\bopera\b/i, 'siOpera'],
  [/\bzoom\b/i, 'siZoom'],
  [/\bobsidian\b/i, 'siObsidian'],
  [/\bchatgpt\b|\bopenai\b/i, 'siOpenai'],
  [/\bclaude\b/i, 'siAnthropic'],
  [/\bgemini\b/i, 'siGooglegemini'],
  [/\bperplexity\b/i, 'siPerplexity'],
];

// Curated crisp brand icons for engines/brands not in simple-icons v14
const CURATED_BRANDS: Record<string, ResolvedBrandIcon> = {
  bing: {
    title: 'Bing',
    hex: '008373',
    svgPath: 'M5 3v16.5l4.2 2.4 8.8-5.1v-4.7L10.3 9.4l1.6-4.1L5 3zm5.2 9.4l4.6 2.1-4.8 2.8V12.4z',
  },
  'anywhere-door': {
    title: 'Anywhere Door',
    hex: 'EC4899',
    svgPath: mdiDoorOpen,
  },
  microsoft: {
    title: 'Microsoft',
    hex: '00A4EF',
    svgPath: 'M3 3h8.5v8.5H3V3zm9.5 0H21v8.5h-8.5V3zM3 12.5h8.5V21H3v-8.5zm9.5 0H21V21h-8.5v-8.5z',
  },
  outlook: {
    title: 'Outlook',
    hex: '0078D4',
    svgPath: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm8 7.5L20 7.5H4l8 5z',
  },
  onedrive: {
    title: 'OneDrive',
    hex: '0364B8',
    svgPath: 'M6.5 18h11a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.6 9.3 4 4 0 0 0 6.5 18z',
  },
  teams: {
    title: 'Microsoft Teams',
    hex: '6264A7',
    svgPath: 'M15.5 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm6.5 1H13v8.5a3.5 3.5 0 0 0 7 0V11a2 2 0 0 0-2-2h-2.5zM3 10a2 2 0 0 1 2-2h7v10a4 4 0 0 1-8 0l-1-8z',
  },
  word: {
    title: 'Word',
    hex: '185ABD',
    svgPath: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm2.8 5l2 8h1.7l1.5-5.4L13.5 16h1.7l2-8h-1.8l-1.1 5.3L12.8 8h-1.6l-1.5 5.3L8.6 8H6.8z',
  },
  excel: {
    title: 'Excel',
    hex: '107C41',
    svgPath: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm4 5l3 4-3 4h2.2l1.9-2.7L14 16h2.2l-3-4 3-4H14l-1.9 2.7L10.2 8H8z',
  },
  powerpoint: {
    title: 'PowerPoint',
    hex: 'C43E1C',
    svgPath: 'M12 2a10 10 0 1 0 10 10h-9a1 1 0 0 1-1-1V2zm2 0v8h8a10 10 0 0 0-8-8z',
  },
  vscode: {
    title: 'VS Code',
    hex: '007ACC',
    svgPath: 'M17.5 2L8 10.6 4.2 7.7 2.5 8.8l3.8 3.2-3.8 3.2 1.7 1.1L8 13.4 17.5 22l4-1.9V3.9L17.5 2zm0 4.5v11L11.2 12l6.3-5.5z',
  },
  adobe: {
    title: 'Adobe',
    hex: 'FF0000',
    svgPath: 'M14.5 3H21v18L14.5 3zM9.5 3H3v18L9.5 3zm2.5 6.8L15.8 21h-2.7l-1.2-3.4H8.9L12 9.8z',
  },
  photoshop: {
    title: 'Photoshop',
    hex: '31A8FF',
    svgPath: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm3 5v8h1.8v-2.8h1.4c1.7 0 2.8-.9 2.8-2.6S11.9 8 10.2 8H7zm1.8 1.5h1.3c.8 0 1.2.4 1.2 1.1s-.4 1.1-1.2 1.1H8.8V9.5z',
  },
  acrobat: {
    title: 'Acrobat',
    hex: 'EC1C24',
    svgPath: 'M12 3c1.2 0 1.8 1.4 1.1 3-.6 1.4-1.4 3.2-2.2 4.8 1.7-.7 3.8-1.3 5.5-1.1 2 .2 2.4 1.9.8 2.7-1.4.7-3.8 0-6.1-1-1.3 2.5-2.7 5-3.8 6.4-1.3 1.7-3 1.4-3.1-.1-.1-1.4 1.7-3 4.3-4.6 1-2.1 2-4.6 2.6-6.5.5-1.6.1-3.6.9-3.6z',
  },
  deepseek: {
    title: 'DeepSeek',
    hex: '4D6BFE',
    svgPath: 'M12 3C7.2 3 3.5 6.8 3.5 11.5c0 4.3 3.1 7.9 7.3 8.4-.2-1.2.3-2.5 1.3-3.2 1-.7 2.4-.6 3.5.1.8.5 1.6.6 2.2.2 1.7-1.5 2.7-3.5 2.7-5.9C20.5 6.8 16.8 3 12 3z',
  },
  midjourney: {
    title: 'Midjourney',
    hex: '1E293B',
    svgPath: 'M4 17l4-10 3 6 4-8 5 12H4zm-1 2h18v1.5H3V19z',
  },
};

export function findBrandIcon(hint?: string, target?: string): ResolvedBrandIcon | null {
  const combined = `${hint ?? ''} ${target ?? ''}`.trim();
  if (!combined) return null;

  if (/anywhere[- ]door/i.test(combined)) return CURATED_BRANDS['anywhere-door'];
  if (/\bbing\b/i.test(combined)) return CURATED_BRANDS.bing;
  if (/\boutlook\b|outlook\.live|outlook\.office/i.test(combined)) return CURATED_BRANDS.outlook;
  if (/\bonedrive\b/i.test(combined)) return CURATED_BRANDS.onedrive;
  if (/\bteams\b|teams\.microsoft/i.test(combined)) return CURATED_BRANDS.teams;
  if (/\bword\b|word\.cloud\.microsoft/i.test(combined)) return CURATED_BRANDS.word;
  if (/\bexcel\b|excel\.cloud\.microsoft/i.test(combined)) return CURATED_BRANDS.excel;
  if (/\bpowerpoint\b/i.test(combined)) return CURATED_BRANDS.powerpoint;
  if (/\bvscode\b|vscode\.dev|visual studio code/i.test(combined)) return CURATED_BRANDS.vscode;
  if (/\bmicrosoft\b|office\.com|microsoft365/i.test(combined)) return CURATED_BRANDS.microsoft;
  if (/\bphotoshop\b/i.test(combined)) return CURATED_BRANDS.photoshop;
  if (/\bacrobat\b/i.test(combined)) return CURATED_BRANDS.acrobat;
  if (/\badobe\b|firefly\.adobe|express\.adobe|lightroom\.adobe|stock\.adobe|fonts\.adobe/i.test(combined)) {
    return CURATED_BRANDS.adobe;
  }
  if (/\bdeepseek\b/i.test(combined)) return CURATED_BRANDS.deepseek;
  if (/\bmidjourney\b/i.test(combined)) return CURATED_BRANDS.midjourney;

  // Check URL domain
  if (target && /^https?:\/\//i.test(target)) {
    try {
      const host = new URL(target).hostname.replace(/^www\./, '');
      for (const [re, key] of DOMAIN_TO_SI_KEY) {
        if (re.test(host) || re.test(target)) {
          const icon = CORE_SIMPLE_ICONS[key];
          if (icon?.path) {
            return { svgPath: icon.path, hex: icon.hex || '6366f1', title: icon.title };
          }
        }
      }
      const slug = host.split('.')[0].replace(/[^a-z0-9]/gi, '').toLowerCase();
      if (slug.length >= 3) {
        const autoKey = `si${slug.charAt(0).toUpperCase()}${slug.slice(1)}`;
        const icon = CORE_SIMPLE_ICONS[autoKey];
        if (icon?.path) {
          return { svgPath: icon.path, hex: icon.hex || '6366f1', title: icon.title };
        }
      }
    } catch {
      // ignore invalid URL
    }
  }

  for (const [re, key] of APP_NAME_TO_SI_KEY) {
    if (re.test(combined)) {
      const icon = CORE_SIMPLE_ICONS[key];
      if (icon?.path) {
        return { svgPath: icon.path, hex: icon.hex || '6366f1', title: icon.title };
      }
    }
  }

  return null;
}

const THESVG_BRAND_SLUGS: Array<[RegExp, string, boolean?]> = [
  [/docs\.google\.com\/presentation|google\s*slides/i, 'google-slides'],
  [/docs\.google\.com\/forms|google\s*forms/i, 'google-forms'],
  [/docs\.google\.com\/videos|google\s*vids/i, 'google-drive'],
  [/docs\.google\.com|google\s*docs/i, 'google-docs'],
  [/sheets\.google\.com|google\s*sheets/i, 'google-sheets'],
  [/calendar\.google\.com|google\s*calendar/i, 'google-calendar'],
  [/maps\.google\.com|google\.[a-z.]+\/maps|google\s*maps/i, 'google-maps'],
  [/meet\.google\.com|google\s*meet/i, 'google-meet'],
  [/chat\.google\.com|google\s*chat/i, 'google-chat'],
  [/keep\.google\.com|google\s*keep/i, 'google-keep'],
  [/tasks\.google\.com|google\s*tasks/i, 'google-tasks'],
  [/sites\.google\.com|google\s*sites/i, 'google'],
  [/contacts\.google\.com|google\s*contacts/i, 'google'],
  [/photos\.google\.com|google\s*photos/i, 'google-photos'],
  [/translate\.google\.com|google\s*translate/i, 'google-translate'],
  [/classroom\.google\.com|google\s*classroom/i, 'google-classroom'],
  [/groups\.google\.com|google\s*groups/i, 'google'],
  [/notebooklm\.google\.com|notebooklm/i, 'gemini'],
  [/mail\.google\.com|\bgmail\b/i, 'gmail'],
  [/drive\.google\.com|google\s*drive/i, 'google-drive'],
  [/gemini\.google\.com|\bgemini\b/i, 'gemini'],
  [/music\.youtube\.com|youtube\s*music/i, 'youtube-music'],
  [/youtube\.com|youtu\.be|\byoutube\b/i, 'youtube'],
  [/google\.|^\s*google\s*$/i, 'google'],
  [/\boutlook\b|outlook\.(live|office)/i, 'microsoft-outlook'],
  [/\bonedrive\b/i, 'microsoft-onedrive'],
  [/\bteams\b|teams\.microsoft/i, 'microsoft-teams'],
  [/\bword\b|word\.cloud\.microsoft/i, 'microsoft-word'],
  [/\bexcel\b|excel\.cloud\.microsoft/i, 'microsoft-excel'],
  [/\bpowerpoint\b|powerpoint\.cloud\.microsoft/i, 'microsoft-powerpoint'],
  [/\bbing\b|bing\.com/i, 'microsoft-bing'],
  [/github\.com|\bgithub\b/i, 'github', true],
  [/\bvscode\b|vscode\.dev|visual\s*studio\s*code/i, 'visual-studio-code'],
  [/microsoft\.com|microsoft365|\bmicrosoft\b|office\.com/i, 'microsoft'],
  [/photoshop\.adobe|\bphotoshop\b/i, 'photoshop'],
  [/firefly\.adobe|\bfirefly\b/i, 'firefly-adobe'],
  [/acrobat\.adobe|\bacrobat\b/i, 'acrobat-reader'],
  [/lightroom\.adobe|\blightroom\b/i, 'lightroom'],
  [/behance\.net|\bbehance\b/i, 'behance'],
  [/fonts\.adobe|adobe\s*fonts/i, 'adobe-fonts', true],
  [/express\.adobe|adobe\s*express/i, 'adobe-creative-cloud'],
  [/adobe\.com|\badobe\b/i, 'adobe'],
  [/chatgpt\.com|openai\.com|\bchatgpt\b|\bopenai\b/i, 'openai-chatgpt', true],
  [/claude\.ai|anthropic\.com|\bclaude\b/i, 'claude-ai'],
  [/perplexity\.ai|\bperplexity\b/i, 'perplexity'],
  [/midjourney\.com|\bmidjourney\b/i, 'midjourney'],
  [/huggingface\.co|hugging\s*face/i, 'hugging-face'],
  [/deepseek\.com|\bdeepseek\b/i, 'deepseek'],
  [/spotify\.com|\bspotify\b/i, 'spotify'],
  [/soundcloud\.com|\bsoundcloud\b/i, 'soundcloud'],
  [/music\.apple\.com|apple\s*music/i, 'apple-music'],
  [/apple\.com|\bapple\b/i, 'apple', true],
  [/instagram\.com|\binstagram\b/i, 'instagram'],
  [/vimeo\.com|\bvimeo\b/i, 'vimeo'],
  [/notion\.so|notion\.site|\bnotion\b/i, 'notion', true],
  [/figma\.com|\bfigma\b/i, 'figma'],
  [/discord\.com|discord\.gg|\bdiscord\b/i, 'discord'],
  [/reddit\.com|\breddit\b/i, 'reddit'],
  [/^(?:www\.)?(?:x\.com|twitter\.com)/i, 'x', true],
  [/wikipedia\.org|\bwikipedia\b/i, 'wikipedia', true],
  [/netflix\.com|\bnetflix\b/i, 'netflix'],
  [/twitch\.tv|\btwitch\b/i, 'twitch'],
  [/steampowered\.com|\bsteam\b/i, 'steam'],
  [/mozilla\.org|\bfirefox\b/i, 'firefox'],
  [/\bchrome\b|google\s*chrome/i, 'google-chrome'],
  [/whatsapp\.com|\bwhatsapp\b/i, 'whatsapp'],
  [/t\.me|telegram\.org|\btelegram\b/i, 'telegram'],
  [/obsidian\.md|\bobsidian\b/i, 'obsidian'],
  [/slack\.com|\bslack\b/i, 'slack'],
  [/zoom\.us|\bzoom\b/i, 'zoom'],
  [/dropbox\.com|\bdropbox\b/i, 'dropbox'],
  [/linear\.app|\blinear\b/i, 'linear', true],
  [/vercel\.com|\bvercel\b/i, 'vercel', true],
  [/cloudflare\.com|\bcloudflare\b/i, 'cloudflare'],
  [/gitlab\.com|\bgitlab\b/i, 'gitlab'],
  [/postman\.com|\bpostman\b/i, 'postman'],
  [/blender\.org|\bblender\b/i, 'blender'],
  [/docker\.com|\bdocker\b/i, 'docker'],
  [/python\.org|\bpython\b/i, 'python'],
  [/facebook\.com|\bfacebook\b/i, 'facebook'],
  [/x\.com|twitter\.com/i, 'x', true],
  [/tiktok\.com|\btiktok\b/i, 'tiktok', true],
  [/amazon\.com|\bamazon\b/i, 'amazon'],
  [/linkedin\.com|\blinkedin\b/i, 'linkedin'],
  [/pinterest\.com|\bpinterest\b/i, 'pinterest'],
  [/stackoverflow\.com|stack\s*overflow/i, 'stack-overflow'],
  [/duckduckgo\.com|duckduckgo/i, 'duckduckgo'],
  [/canva\.com|\bcanva\b/i, 'canva'],
  [/quora\.com|\bquora\b/i, 'quora'],
  [/ebay\.com|\bebay\b/i, 'ebay'],
  [/walmart\.com|\bwalmart\b/i, 'walmart'],
  [/aliexpress\.com|\baliexpress\b/i, 'aliexpress'],
  [/etsy\.com|\betsy\b/i, 'etsy'],
  [/airbnb\.com|\bairbnb\b/i, 'airbnb'],
  [/uber\.com|\buber\b/i, 'uber', true],
  [/paypal\.com|\bpaypal\b/i, 'paypal'],
  [/stripe\.com|\bstripe\b/i, 'stripe'],
  [/bbc\.com|\bbbc\b/i, 'bbc', true],
  [/cnn\.com|\bcnn\b/i, 'cnn'],
  [/nytimes\.com|ny\s*times/i, 'new-york-times', true],
  [/imdb\.com|\bimdb\b/i, 'imdb'],
  [/medium\.com|\bmedium\b/i, 'medium', true],
  [/roblox\.com|\broblox\b/i, 'roblox', true],
  [/coursera\.org|\bcoursera\b/i, 'coursera'],
  [/baidu\.com|\bbaidu\b/i, 'baidu'],
];

export interface TheSvgMatch {
  urls: string[];
  monoInk: boolean;
}

/** Resolve real SVG icon URLs from thesvg.org (and jsDelivr mirror). */
export function resolveTheSvgIcon(hint?: string, target?: string, kind?: string): TheSvgMatch {
  const combined = `${hint ?? ''} ${target ?? ''}`.trim();
  if (!combined || /anywhere[- ]door/i.test(combined)) {
    return { urls: [], monoInk: false };
  }

  for (const [re, slug, monoInk] of THESVG_BRAND_SLUGS) {
    if (re.test(combined)) {
      return {
        urls: [
          `https://thesvg.org/icons/${slug}/default.svg`,
          `https://cdn.jsdelivr.net/gh/glincker/thesvg@main/public/icons/${slug}/default.svg`,
        ],
        monoInk: Boolean(monoInk),
      };
    }
  }

  // Skip guessing brand slugs for local uploaded files / folders (they use MDI document icons)
  const isLocalDoc =
    kind === 'file' ||
    kind === 'folder' ||
    Boolean(target && target.startsWith('webfile://')) ||
    /\.(pdf|epub|docx?|xlsx?|pptx?|txt|md|markdown|rtf|mp3|wav|flac|m4a|mp4|webm|mkv|mov|png|jpe?g|webp|gif)$/i.test(
      `${hint ?? ''} ${target ?? ''}`
    );
  if (isLocalDoc) {
    return { urls: [], monoInk: false };
  }

  // Skip guessing brand slugs on thesvg.org when site isn't in its catalog (falls back cleanly to Google/DDG favicon)
  if (/yahoo\.com|booking\.com/i.test(combined)) {
    return { urls: [], monoInk: false };
  }

  const candidates: string[] = [];
  if (target && /^https?:\/\//i.test(target)) {
    try {
      const host = new URL(target).hostname.replace(/^www\./, '');
      const mainSeg = host.split('.')[0].toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (mainSeg.length >= 2) {
        candidates.push(`https://thesvg.org/icons/${mainSeg}/default.svg`);
      }
    } catch {
      // ignore invalid URL
    }
  }

  if (hint) {
    const titleSlug = hint
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    if (titleSlug.length >= 2) {
      const u = `https://thesvg.org/icons/${titleSlug}/default.svg`;
      if (!candidates.includes(u)) candidates.push(u);
    }
  }

  return { urls: candidates, monoInk: false };
}

export function getWebsiteFaviconCandidates(url: string, _titleHint?: string): string[] {
  const list: string[] = [];
  if (!url) return list;

  // 1. Chrome Extension native bookmark favicon cache API (same source Chrome bookmarks use)
  try {
    const cr = (globalThis as { chrome?: { runtime?: { id?: string; getURL?: (p: string) => string } } }).chrome;
    if (cr?.runtime?.id && typeof cr.runtime.getURL === 'function' && /^https?:\/\//i.test(url)) {
      list.push(cr.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=64`));
    }
  } catch {
    // ignore outside Chrome extension context
  }

  // 2. Chrome favicon service & standard website favicon endpoints (primary web-app bookmark source)
  if (/^https?:\/\//i.test(url)) {
    try {
      const u = new URL(url);
      const origin = u.origin;
      const host = u.hostname;
      list.push(
        `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(url)}&sz=128`,
        `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`,
        `${origin}/favicon.ico`,
        `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`
      );
    } catch {
      // ignore invalid URL
    }
  }
  return list;
}

/** Prefetch fallback SVG icons quietly in bounded batches (CORS-safe remote assets only). */
export async function prefetchWebsiteIcons(
  items: Array<{ title?: string; url?: string; target?: string; customIconUrl?: string }>
): Promise<void> {
  const urls: string[] = [];
  for (const item of items) {
    if (item.customIconUrl && /^https?:\/\//i.test(item.customIconUrl)) {
      urls.push(item.customIconUrl);
      continue;
    }
    const resolved = resolveTheSvgIcon(item.title, item.url || item.target);
    if (resolved.urls[0]) urls.push(resolved.urls[0]);
  }
  await prefetchRemoteAssets(urls, 4);
}

export function getMdiFallbackPath(kind?: string, ext?: string): string {
  const e = (ext ?? '').toLowerCase();
  if (kind === 'folder') return mdiFolder;
  if (kind === 'link' || kind === 'web') return mdiWeb;
  if (kind === 'app' || kind === 'system-shortcut') return mdiMicrosoftWindows;
  if (kind === 'music' || ['.mp3', '.flac', '.wav', '.m4a', '.ogg'].includes(e)) return mdiMusic;
  if (kind === 'video' || ['.mp4', '.webm', '.mkv', '.mov', '.avi'].includes(e)) return mdiVideo;
  if (kind === 'photo' || ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(e)) return mdiImage;
  if (['.pdf', '.epub', '.md', '.txt', '.docx'].includes(e)) return mdiBookOpenPageVariant;
  if (kind === 'file') return mdiFileDocumentOutline;
  return mdiApplication;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
