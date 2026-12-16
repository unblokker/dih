const localSourceBase = (folder) => new URL(`/sources/${folder}/`, window.location.origin).href;

export const CONSOLE_SOURCES = [
  {
    id: 'nes',
    label: 'Nintendo NES',
    core: 'nes',
    baseUrl: localSourceBase('nes-games'),
    exts: ['.nes', '.unf', '.zip']
  },
  {
    id: 'snes',
    label: 'Super Nintendo',
    core: 'snes',
    baseUrl: localSourceBase('snes-games'),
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
    baseUrl: localSourceBase('gba-games'),
    exts: ['.gba', '.zip']
  },
  {
    id: 'gb',
    label: 'Game Boy / Color',
    core: 'gb',
    baseUrl: localSourceBase('gbc-games'),
    exts: ['.gb', '.gbc', '.zip']
  },
  {
    id: 'segaMD',
    label: 'Sega Genesis',
    core: 'segaMD',
    baseUrl: localSourceBase('md-games'),
    exts: ['.md', '.bin', '.gen', '.zip']
  }
];

const romUrl = (file) => new URL(`/roms/${file}`, window.location.origin).href;
const boxArt = (sys, file, alt = '') =>
  `/api/boxart?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}${alt ? `&alt=${encodeURIComponent(alt)}` : ''}`;

// Ordered by default popularity (most popular first)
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
    title: 'The Legend of Zelda: Ocarina of Time',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Adventure',
    desc: 'Self-hosted ROM (/roms/oot.z64)',
    core: 'n64',
    romUrl: romUrl('oot.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Legend of Zelda, The - Ocarina of Time (USA).png')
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
    title: 'Pokémon Emerald Version',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/emerald.gba)',
    core: 'gba',
    romUrl: romUrl('emerald.gba'),
    imgUrl: boxArt('Nintendo - Game Boy Advance', 'Pokemon - Emerald Version (USA, Europe).png')
  },
  {
    title: 'Super Smash Bros.',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Fighting',
    desc: 'Self-hosted ROM (/roms/smash64.z64)',
    core: 'n64',
    romUrl: romUrl('smash64.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Super Smash Bros. (USA).png')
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
    title: 'GoldenEye 007',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Shooter',
    desc: 'Self-hosted ROM (/roms/goldeneye.z64)',
    core: 'n64',
    romUrl: romUrl('goldeneye.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'GoldenEye 007 (USA).png')
  },
  {
    title: 'The Legend of Zelda: A Link to the Past',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Adventure',
    desc: 'Self-hosted ROM (/roms/alttp.sfc)',
    core: 'snes',
    romUrl: romUrl('alttp.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'Legend of Zelda, The - A Link to the Past (USA).png')
  },
  {
    title: 'Pokémon FireRed Version',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/firered.gba)',
    core: 'gba',
    romUrl: romUrl('firered.gba'),
    imgUrl: boxArt(
      'Nintendo - Game Boy Advance',
      'Pokemon - FireRed Version (USA).png',
      'Pokemon - FireRed Version (USA, Europe) (Rev 1).png'
    )
  },
  {
    title: 'Chrono Trigger',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/chronotrigger.sfc)',
    core: 'snes',
    romUrl: romUrl('chronotrigger.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'Chrono Trigger (USA).png')
  },
  {
    title: 'Sonic the Hedgehog 2',
    consoleId: 'segaMD',
    consoleLabel: 'Sega Genesis',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/sonic2.md)',
    core: 'segaMD',
    romUrl: romUrl('sonic2.md'),
    imgUrl: boxArt(
      'Sega - Mega Drive - Genesis',
      'Sonic The Hedgehog 2 (World).png',
      'Sonic The Hedgehog 2 (World) (Rev A).png'
    )
  },
  {
    title: 'Tetris',
    consoleId: 'gb',
    consoleLabel: 'Game Boy / Color',
    genre: 'Puzzle',
    desc: 'Self-hosted ROM (/roms/tetris.gb)',
    core: 'gb',
    romUrl: romUrl('tetris.gb'),
    imgUrl: boxArt('Nintendo - Game Boy', 'Tetris (World) (Rev 1).png', 'Tetris (World).png')
  },
  {
    title: 'Pokémon Red Version',
    consoleId: 'gb',
    consoleLabel: 'Game Boy / Color',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/pokemonred.gb)',
    core: 'gb',
    romUrl: romUrl('pokemonred.gb'),
    imgUrl: boxArt('Nintendo - Game Boy', 'Pokemon - Red Version (USA, Europe) (SGB Enhanced).png')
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
    title: 'Donkey Kong Country',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/dkc.sfc)',
    core: 'snes',
    romUrl: romUrl('dkc.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'Donkey Kong Country (USA).png')
  },
  {
    title: 'Super Metroid',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'Action',
    desc: 'Self-hosted ROM (/roms/supermetroid.sfc)',
    core: 'snes',
    romUrl: romUrl('supermetroid.sfc'),
    imgUrl: boxArt(
      'Nintendo - Super Nintendo Entertainment System',
      'Super Metroid (Japan, USA) (En,Ja).png',
      'Super Metroid (USA, Europe).png'
    )
  },
  {
    title: 'Banjo-Kazooie',
    consoleId: 'n64',
    consoleLabel: 'Nintendo 64',
    genre: 'Platformer',
    desc: 'Self-hosted ROM (/roms/banjokazooie.z64)',
    core: 'n64',
    romUrl: romUrl('banjokazooie.z64'),
    imgUrl: boxArt('Nintendo - Nintendo 64', 'Banjo-Kazooie (USA).png')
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
    title: 'The Legend of Zelda: The Minish Cap',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'Adventure',
    desc: 'Self-hosted ROM (/roms/minishcap.gba)',
    core: 'gba',
    romUrl: romUrl('minishcap.gba'),
    imgUrl: boxArt('Nintendo - Game Boy Advance', 'Legend of Zelda, The - The Minish Cap (USA).png')
  },
  {
    title: 'Final Fantasy VI Advance',
    consoleId: 'gba',
    consoleLabel: 'Game Boy Advance',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/ff6.gba)',
    core: 'gba',
    romUrl: romUrl('ff6.gba'),
    imgUrl: boxArt(
      'Nintendo - Game Boy Advance',
      'Final Fantasy VI Advance (USA).png',
      'Final Fantasy VI Advance (Europe) (En,Fr,De,Es,It).png'
    )
  },
  {
    title: 'EarthBound',
    consoleId: 'snes',
    consoleLabel: 'Super Nintendo',
    genre: 'RPG',
    desc: 'Self-hosted ROM (/roms/earthbound.sfc)',
    core: 'snes',
    romUrl: romUrl('earthbound.sfc'),
    imgUrl: boxArt('Nintendo - Super Nintendo Entertainment System', 'EarthBound (USA).png')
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
    title: 'Mega Man 2',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Action',
    desc: 'Self-hosted ROM (/roms/megaman2.nes)',
    core: 'nes',
    romUrl: romUrl('megaman2.nes'),
    imgUrl: boxArt('Nintendo - Nintendo Entertainment System', 'Mega Man 2 (USA).png')
  },
  {
    title: 'Contra',
    consoleId: 'nes',
    consoleLabel: 'Nintendo NES',
    genre: 'Shooter',
    desc: 'Self-hosted ROM (/roms/contra.nes)',
    core: 'nes',
    romUrl: romUrl('contra.nes'),
    imgUrl: boxArt('Nintendo - Nintendo Entertainment System', 'Contra (USA).png')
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
    title: 'Streets of Rage 2',
    consoleId: 'segaMD',
    consoleLabel: 'Sega Genesis',
    genre: 'Beat em Up',
    desc: 'Self-hosted ROM (/roms/sor2.md)',
    core: 'segaMD',
    romUrl: romUrl('sor2.md'),
    imgUrl: boxArt('Sega - Mega Drive - Genesis', 'Streets of Rage 2 (USA).png')
  }
];

let cachedCatalog = null;

function encodeRelPath(p) {
  return p.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

export async function fetchConsoleGames() {
  if (cachedCatalog) return cachedCatalog;

  const parser = new DOMParser();
  const sourceGames = [];

  const results = await Promise.allSettled(
    CONSOLE_SOURCES.map(async (src) => {
      if (!src.baseUrl) return [];
      const r = await fetch(src.baseUrl + 'gamelist.xml', { cache: 'no-store' });
      if (!r.ok) return [];
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return [];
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
          romUrl: src.baseUrl + encodeRelPath(rawPath),
          imgUrl: rawImg ? src.baseUrl + encodeRelPath(rawImg) : '',
        });
      });
      return items;
    })
  );

  for (const res of results) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      sourceGames.push(...res.value);
    }
  }

  sourceGames.sort((a, b) => a.title.localeCompare(b.title));

  const combined = [...LOCAL_GAMES, ...sourceGames];
  cachedCatalog = combined.map((g, idx) => ({ ...g, rank: idx }));
  return cachedCatalog;
}
