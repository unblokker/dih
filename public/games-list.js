const INCLUDE_RETROBREWS = false; // Set to true if you also want the remote retrobrews homebrew list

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
    id: 'n64',
    label: 'Nintendo 64',
    core: 'n64',
    baseUrl: '',
    exts: ['.z64', '.n64', '.v64', '.zip']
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
const boxArt = (sys, file, alt = '') =>
  `/api/boxart?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}${alt ? `&alt=${encodeURIComponent(alt)}` : ''}`;

// Curated game library: place matching ROM files in public/roms/
export const LOCAL_GAMES = [
  {
    title: 'Super Mario 64',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sm64.z64)',
    core: 'n64',
    romUrl: romUrl('sm64.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Super Mario 64 (USA).png')
  },
  {
    title: 'Mario Kart 64',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Racing',
    desc: 'Self-hosted ROM (/roms/mk64.z64)',
    core: 'n64',
    romUrl: romUrl('mk64.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Mario Kart 64 (USA).png')
  },
  {
    title: 'Paper Mario',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/papermario.z64)',
    core: 'n64',
    romUrl: romUrl('papermario.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Paper Mario (USA).png')
  },
  {
    title: 'Mario Party',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Party',
    desc: 'Self-hosted ROM (/roms/marioparty.z64)',
    core: 'n64',
    romUrl: romUrl('marioparty.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Mario Party (USA).png')
  },
  {
    title: 'Mario Party 2',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Party',
    desc: 'Self-hosted ROM (/roms/marioparty2.z64)',
    core: 'n64',
    romUrl: romUrl('marioparty2.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Mario Party 2 (USA).png')
  },
  {
    title: 'Mario Party 3',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Party',
    desc: 'Self-hosted ROM (/roms/marioparty3.z64)',
    core: 'n64',
    romUrl: romUrl('marioparty3.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Mario Party 3 (USA).png')
  },
  {
    title: 'Mario Golf',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Sports',
    desc: 'Self-hosted ROM (/roms/mariogolf.z64)',
    core: 'n64',
    romUrl: romUrl('mariogolf.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Mario Golf (USA).png')
  },
  {
    title: 'Mario Tennis',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Sports',
    desc: 'Self-hosted ROM (/roms/mariotennis.z64)',
    core: 'n64',
    romUrl: romUrl('mariotennis.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Mario Tennis (USA).png')
  },
  {
    title: 'Dr. Mario 64',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Puzzle',
    desc: 'Self-hosted ROM (/roms/drmario64.z64)',
    core: 'n64',
    romUrl: romUrl('drmario64.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Dr. Mario 64 (USA).png')
  },
  {
    title: 'Super Mario World',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smw.sfc)',
    core: 'snes',
    romUrl: romUrl('smw.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'Super Mario World (USA).png')
  },
  {
    title: "Super Mario World 2: Yoshi's Island",
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/yoshisisland.sfc)',
    core: 'snes',
    romUrl: romUrl('yoshisisland.sfc'),
    imgUrl: boxArt(
      'Nintendo - Super Nintendo Entertainment System',
      "Super Mario World 2 - Yoshi's Island (USA).png",
      "Super Mario World 2 - Yoshi's Island (USA) (Rev 1).png"
    )
  },
  {
    title: 'Super Mario Kart',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Racing',
    desc: 'Self-hosted ROM (/roms/smk.sfc)',
    core: 'snes',
    romUrl: romUrl('smk.sfc'),
    imgUrl: boxArt(
      'Nintendo - Super Nintendo Entertainment System',
      'Super Mario Kart (USA).png',
      'Super Mario Kart (Europe).png'
    )
  },
  {
    title: 'Super Mario All-Stars + Super Mario World',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smas_smw.sfc)',
    core: 'snes',
    romUrl: romUrl('smas_smw.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'Super Mario All-Stars + Super Mario World (USA).png')
  },
  {
    title: 'Super Mario RPG: Legend of the Seven Stars',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/smrpg.sfc)',
    core: 'snes',
    romUrl: romUrl('smrpg.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'Super Mario RPG - Legend of the Seven Stars (USA).png')
  },
  {
    title: 'Super Mario Bros.',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smb.nes)',
    core: 'nes',
    romUrl: romUrl('smb.nes'),
    imgUrl: boxArt('Nintendo - Nintendo Entertainment System', 'Super Mario Bros. (World).png')
  },
  {
    title: 'Super Mario Bros. 2',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smb2.nes)',
    core: 'nes',
    romUrl: romUrl('smb2.nes'),
    imgUrl: boxArt(
      'Nintendo - Nintendo Entertainment System',
      'Super Mario Bros. 2 (USA).png',
      'Super Mario Bros. 2 (USA) (Rev 1).png'
    )
  },
  {
    title: 'Super Mario Bros. 3',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/smb3.nes)',
    core: 'nes',
    romUrl: romUrl('smb3.nes'),
    imgUrl: boxArt(
      'Nintendo - Nintendo Entertainment System',
      'Super Mario Bros. 3 (USA).png',
      'Super Mario Bros. 3 (USA) (Rev 1).png'
    )
  },
  {
    title: 'Mario Kart: Super Circuit',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'Racing',
    desc: 'Self-hosted ROM (/roms/mksc.gba)',
    core: 'gba',
    romUrl: romUrl('mksc.gba'),
    imgUrl: boxArt(
      'Nintendo - Game Boy Advance',
      'Mario Kart - Super Circuit (USA).png',
      'Mario Kart - Super Circuit (Europe).png'
    )
  },
  {
    title: 'Mario & Luigi: Superstar Saga',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/mlss.gba)',
    core: 'gba',
    romUrl: romUrl('mlss.gba'),
    imgUrl: boxArt(
      'Nintendo - Game Boy Advance',
      'Mario _ Luigi - Superstar Saga (USA).png',
      'Mario _ Luigi - Superstar Saga (USA, Australia).png'
    )
  },
  {
    title: 'Super Mario Advance',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sma.gba)',
    core: 'gba',
    romUrl: romUrl('sma.gba'),
    imgUrl: boxArt('Nintendo - Game Boy Advance', 'Super Mario Advance (USA, Europe).png')
  },
  {
    title: 'Super Mario Advance 4: Super Mario Bros. 3',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sma4.gba)',
    core: 'gba',
    romUrl: romUrl('sma4.gba'),
    imgUrl: boxArt(
      'Nintendo - Game Boy Advance',
      'Super Mario Advance 4 - Super Mario Bros. 3 (USA, Australia).png',
      'Super Mario Advance 4 - Super Mario Bros. 3 (USA).png'
    )
  },
  {
    title: 'Super Mario Land',
    consoleId: 'gb',
    consoleLabel: 'Game Boy / Color',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sml.gb)',
    core: 'gb',
    romUrl: romUrl('sml.gb'),
    imgUrl: boxArt('Nintendo - Game Boy', 'Super Mario Land (World).png')
  },
  {
    title: 'Super Mario Land 2: 6 Golden Coins',
    consoleId: 'gb',
    consoleLabel: 'Game Boy / Color',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sml2.gb)',
    core: 'gb',
    romUrl: romUrl('sml2.gb'),
    imgUrl: boxArt('Nintendo - Game Boy', 'Super Mario Land 2 - 6 Golden Coins (USA, Europe).png')
  }
];

let cachedCatalog = null;

export async function fetchConsoleGames() {
  if (cachedCatalog) return cachedCatalog;

  const sortedLocal = [...LOCAL_GAMES].sort((a, b) => a.title.localeCompare(b.title));
  if (!INCLUDE_RETROBREWS) {
    cachedCatalog = sortedLocal;
    return cachedCatalog;
  }

  const parser = new DOMParser();
  const all = [];

  const results = await Promise.allSettled(
    CONSOLE_SOURCES.map(async (src) => {
      if (!src.baseUrl) return [];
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

  const sortedRemote = all.sort((a, b) => a.title.localeCompare(b.title));
  cachedCatalog = [...sortedLocal, ...sortedRemote];
  return cachedCatalog;
}
