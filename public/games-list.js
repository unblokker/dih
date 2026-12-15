export const CONSOLE_SOURCES = [
  {
    id: 'nes',
    label: 'Nintendo NES',
    core: 'nes',
    baseUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/nes-games@master/',
    exts: ['.nes', '.unf', '.zip']
  },
  {
    id: 'snes',
    label: 'Super Nintendo',
    core: 'snes',
    baseUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/snes-games@master/',
    exts: ['.sfc', '.smc', '.fig', '.zip']
  },
  {
    id: 'gba',
    label: 'Game Boy Advance',
    core: 'gba',
    baseUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/',
    exts: ['.gba', '.zip']
  },
  {
    id: 'gb',
    label: 'Game Boy / Color',
    core: 'gb',
    baseUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/',
    exts: ['.gb', '.gbc', '.zip']
  },
  {
    id: 'segaMD',
    label: 'Sega Genesis',
    core: 'segaMD',
    baseUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/md-games@master/',
    exts: ['.md', '.bin', '.gen', '.zip']
  }
];

const romUrl = (file) => new URL(`/roms/${file}`, window.location.origin).href;

// Self-hosted ROM entries: place your own legally obtained ROM files in public/roms/
export const LOCAL_GAMES = [
  {
    title: 'Super Mario 64',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sm64.z64)',
    core: 'n64',
    romUrl: romUrl('sm64.z64'),
    imgUrl: ''
  },
  {
    title: 'Mario Kart 64',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Racing',
    desc: 'Self-hosted ROM (/roms/mk64.z64)',
    core: 'n64',
    romUrl: romUrl('mk64.z64'),
    imgUrl: ''
  },
  {
    title: 'Super Mario World',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smw.sfc)',
    core: 'snes',
    romUrl: romUrl('smw.sfc'),
    imgUrl: ''
  },
  {
    title: 'Super Mario Kart',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Racing',
    desc: 'Self-hosted ROM (/roms/smk.sfc)',
    core: 'snes',
    romUrl: romUrl('smk.sfc'),
    imgUrl: ''
  },
  {
    title: 'Super Mario Bros.',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smb.nes)',
    core: 'nes',
    romUrl: romUrl('smb.nes'),
    imgUrl: ''
  },
  {
    title: 'Super Mario Bros. 3',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smb3.nes)',
    core: 'nes',
    romUrl: romUrl('smb3.nes'),
    imgUrl: ''
  },
  {
    title: 'Mario Kart: Super Circuit',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'Racing',
    desc: 'Self-hosted ROM (/roms/mksc.gba)',
    core: 'gba',
    romUrl: romUrl('mksc.gba'),
    imgUrl: ''
  }
];

export const FALLBACK_GAMES = [
  { title: 'Astrohawk', consoleId: 'snes', consoleLabel: 'Super Nintendo', genre: 'Shooter', core: 'snes', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/snes-games@master/astrohawk.smc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/snes-games@master/astrohawk.png' },
  { title: 'Hilda', consoleId: 'snes', consoleLabel: 'Super Nintendo', genre: 'Adventure', core: 'snes', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/snes-games@master/hilda.sfc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/snes-games@master/hilda.png' },
  { title: '3 Weeks in Paradise', consoleId: 'gba', consoleLabel: 'Game Boy Advance', genre: 'Puzzle', core: 'gba', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/3weeksinparadise.gba', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/3weeksinparadise.png' },
  { title: 'A Werewolf Tale', consoleId: 'gba', consoleLabel: 'Game Boy Advance', genre: 'Platformer', core: 'gba', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/awerewolftale.gba', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/awerewolftale.png' },
  { title: 'Memory Muncha', consoleId: 'gba', consoleLabel: 'Game Boy Advance', genre: 'Puzzle', core: 'gba', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/memorymuncha.gba', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gba-games@master/memorymuncha.png' },
  { title: 'Blastah', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Arcade', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/blastah.gb', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/blastah.png' },
  { title: 'Brickster', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Arcade', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/brickster.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/brickster.png' },
  { title: 'Burly Bear', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Action', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/burly.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/burly.png' },
  { title: 'Combat Soccer', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Sports', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/combatsoccer.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/combatsoccer.png' },
  { title: 'Geometrix', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Puzzle', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/geometrix.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/geometrix.png' },
  { title: 'Initial D', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Racing', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/initiald.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/initiald.png' },
  { title: 'Klondike', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Card', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/klondike.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/klondike.png' },
  { title: 'Poke Da Mon', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Arcade', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/pokedamon.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/pokedamon.png' },
  { title: 'uCity', consoleId: 'gb', consoleLabel: 'Game Boy / Color', genre: 'Simulation', core: 'gb', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/ucity.gbc', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/gbc-games@master/ucity.png' },
  { title: 'GenPoker', consoleId: 'segaMD', consoleLabel: 'Sega Genesis', genre: 'Card', core: 'segaMD', romUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/md-games@master/genpoker.bin', imgUrl: 'https://cdn.jsdelivr.net/gh/retrobrews/md-games@master/genpoker.png' }
];

let cachedCatalog = null;

export async function fetchConsoleGames() {
  if (cachedCatalog) return cachedCatalog;
  const parser = new DOMParser();
  const all = [];

  const results = await Promise.allSettled(
    CONSOLE_SOURCES.map(async (src) => {
      const r = await fetch(src.baseUrl + 'gamelist.xml');
      if (!r.ok) return [];
      const xmlText = await r.text();
      const doc = parser.parseFromString(xmlText, 'text/xml');
      const items = [];
      doc.querySelectorAll('game').forEach((node) => {
        const rawPath = (node.querySelector('path')?.textContent || '').trim().replace(/^\.\//, '');
        const lower = rawPath.toLowerCase();
        if (!rawPath || !src.exts.some((e) => lower.endsWith(e))) return;
        const name = (node.querySelector('name')?.textContent || rawPath).trim();
        const rawImg = (node.querySelector('image')?.textContent || '').trim().replace(/^\.\//, '');
        const rawGenre = (node.querySelector('genre')?.textContent || '').trim();
        const genre = rawGenre && rawGenre.toLowerCase() !== name.toLowerCase() ? rawGenre : 'Homebrew';
        const desc = (node.querySelector('desc')?.textContent || '').trim();
        items.push({
          title: name,
          consoleId: src.id,
          consoleLabel: src.label,
          genre,
          desc,
          core: src.core,
          romUrl: src.baseUrl + encodeURI(rawPath),
          imgUrl: rawImg ? src.baseUrl + encodeURI(rawImg) : '',
        });
      });
      return items;
    })
  );

  for (const res of results) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      all.push(...res.value);
    }
  }

  const baseList = all.length > 0 ? all : FALLBACK_GAMES;
  cachedCatalog = [...LOCAL_GAMES, ...baseList].sort((a, b) => a.title.localeCompare(b.title));
  return cachedCatalog;
}
