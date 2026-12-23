const LABELS = {
  title: ['Inkwell', 'Notes'], newLabel: 'New Note', newFolder: 'New Folder',
  nav: { all: ['All Notes', ''], notebooks: ['Notebooks', ''], tags: ['Tags', ''], pinned: ['Pinned', ''],
    drafts: ['Recent', ''], tasks: ['Tasks', ''], calendar: ['Calendar', ''], graph: ['Graph', ''], trash: ['Trash', ''] }
}

/* split: list column + detail pane with an illustrated scene (Ocean, Cottage) */
export const THEMES = {
  library: { name: 'Grand Library', split: false, ...LABELS },
  autumn: { name: 'Autumnal', split: false, ...LABELS },
  ocean: { name: 'Ocean', split: true, tagline: 'Your notes, your thoughts', ...LABELS },
  cottage: { name: 'Cottage Forest', split: true, tagline: 'Your notes, your world', ...LABELS },
  girl: { name: "I'm Just a Girl", split: false, ...LABELS }
}

export const migrateTheme = t => (t === 'flora' ? 'cottage' : THEMES[t] ? t : 'library')

const TAG_COLORS = ['#4a90d9', '#a66ee0', '#3fae6a', '#f08a3c', '#e05f8a', '#2aa6a6', '#c9a227']
export function tagColor(tag) {
  let h = 0
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TAG_COLORS[h % TAG_COLORS.length]
}

/* 3D gallery look per theme (walls, frames, light, the note "prints") */
export const GALLERY = {
  library: { wall: '#26232C', wallHi: '#2E2B35', floor: '#1F1D24', frame: '#B8893E', glow: '255,196,120', ui: '#F2ECE2', paper: '#f1e2c2', ink: '#2a2014', accent: '#8a1c1c', head: 'Cinzel', body: 'Caveat', bodySize: 34 },
  autumn: { wall: '#4a2f1d', wallHi: '#5a3a24', floor: '#3a2416', frame: '#8a5a2b', glow: '255,170,90', ui: '#fff2e2', paper: '#fbf2df', ink: '#2f2116', accent: '#c4552f', head: 'Nunito', body: 'Kalam', bodySize: 28 },
  ocean: { wall: '#d9e5f2', wallHi: '#e8f0f8', floor: '#c9d8ea', frame: '#ffffff', glow: '255,255,255', ui: '#1f3556', paper: '#ffffff', ink: '#1f3556', accent: '#2d4f7c', head: 'Lora', body: 'Source Sans 3', bodySize: 26, light: true },
  cottage: { wall: '#e6e1cb', wallHi: '#f1ecd9', floor: '#d6d0b6', frame: '#7a5a3a', glow: '255,236,180', ui: '#2f3b28', paper: '#fffdf6', ink: '#2f3b28', accent: '#4a7044', head: 'Fraunces', body: 'Quicksand', bodySize: 26, light: true },
  girl: { wall: '#f6cbd6', wallHi: '#fbdde4', floor: '#f0b9c7', frame: '#e0a08a', glow: '255,214,220', ui: '#5b2438', paper: '#fff4f5', ink: '#5b2438', accent: '#d9557f', head: 'DM Serif Display', body: 'Caveat', bodySize: 34, light: true },
  girlDark: { wall: '#3a1a30', wallHi: '#4a233c', floor: '#2a1222', frame: '#e0a08a', glow: '255,180,205', ui: '#ffe6ee', paper: '#fbe3e9', ink: '#5b2438', accent: '#d9557f', head: 'DM Serif Display', body: 'Caveat', bodySize: 34 },
  oceanDark: { wall: '#16243b', wallHi: '#1c2d48', floor: '#111c2e', frame: '#c9d6e8', glow: '170,200,255', ui: '#e3edf9', paper: '#f4f8fd', ink: '#1f3556', accent: '#5d8fd0', head: 'Lora', body: 'Source Sans 3', bodySize: 26 },
  cottageDark: { wall: '#1f271b', wallHi: '#283222', floor: '#182014', frame: '#9a7a52', glow: '255,214,150', ui: '#eef1e4', paper: '#fbf8ef', ink: '#2f3b28', accent: '#7aa36a', head: 'Fraunces', body: 'Quicksand', bodySize: 26 }
}
