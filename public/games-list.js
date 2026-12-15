const retrobrewsBase = (repo) => new URL(`/api/retrobrews/${repo}/`, window.location.origin).href;

export const CONSOLE_SOURCES = [
  {
    id: 'nes',
    label: 'Nintendo NES',
    core: 'nes',
    baseUrl: retrobrewsBase('nes-games'),
    exts: ['.nes', '.unf', '.zip']
  },
  {
    id: 'snes',
    label: 'Super Nintendo',
    core: 'snes',
    baseUrl: retrobrewsBase('snes-games'),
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
    baseUrl: retrobrewsBase('gba-games'),
    exts: ['.gba', '.zip']
  },
  {
    id: 'gb',
    label: 'Game Boy / Color',
    core: 'gb',
    baseUrl: retrobrewsBase('gbc-games'),
    exts: ['.gb', '.gbc', '.zip']
  },
  {
    id: 'segaMD',
    label: 'Sega Genesis',
    core: 'segaMD',
    baseUrl: retrobrewsBase('md-games'),
    exts: ['.md', '.bin', '.gen', '.zip']
  }
];

const romUrl = (file) => new URL(`/roms/${file}`, window.location.origin).href;
const boxArt = (sys, file, alt = '') =>
  `/api/boxart?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}${alt ? `&alt=${encodeURIComponent(alt)}` : ''}`;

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
  }
];

let cachedCatalog = null;

export async function fetchConsoleGames() {
  if (cachedCatalog) return cachedCatalog;
  cachedCatalog = [...LOCAL_GAMES].sort((a, b) => a.title.localeCompare(b.title));
  return cachedCatalog;
}
