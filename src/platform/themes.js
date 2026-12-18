// Accent themes. Each shade is "R G B" so Tailwind can apply alpha.
const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const scale = (arr) => Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((k, i) => [k, hex(arr[i])]));

export const THEMES = {
  emerald: {
    label: 'Emerald',
    shades: scale(['#eef7f2', '#d8eee2', '#b5e0c9', '#86cba9', '#4fb487', '#2f9a68', '#1f7d52', '#1b6744', '#185237', '#12402c']),
    side: ['#2f7d57', '#1d4b36', '#111d17', '#0e1712'],
    glow: '#3c9a6c',
    accent2: '#4cc492',
    accent3: '#bfe3d2',
  },
  // Vạn Vật Số brand (logo: blue → purple glass). Shell pages and Administration.
  indigo: {
    label: 'Vạn Vật Số',
    shades: scale(['#f0f1fc', '#dfe2f8', '#c1c6f1', '#9aa1e6', '#727bd8', '#5359c6', '#4545ad', '#3a398f', '#312f73', '#28265b']),
    side: ['#4a4ea8', '#2a2b66', '#14142e', '#0f0f22'],
    glow: '#6a6fd0',
    accent2: '#8f97f0',
    accent3: '#d3d6fa',
    hidden: true,
  },
  ocean: {
    label: 'Ocean',
    shades: scale(['#eef4fa', '#d9e6f4', '#b6cde8', '#86acd6', '#5689c1', '#3a6ea8', '#2c5a8f', '#254b77', '#203f62', '#1a324d']),
    side: ['#355f86', '#1f3a55', '#111b26', '#0d141c'],
    glow: '#4a7fb0',
    accent2: '#6fa6dc',
    accent3: '#c5dcf2',
  },
  teal: {
    label: 'Teal',
    shades: scale(['#ecf6f8', '#d3eaef', '#a9d4de', '#74b6c7', '#3f95ad', '#1f7d97', '#0f6b8a', '#0d5871', '#0d475b', '#0b3948']),
    side: ['#1f6a80', '#123f4d', '#0b1a20', '#081317'],
    glow: '#2b8aa6',
    accent2: '#5fbdd6',
    accent3: '#bfe2ec',
  },
  clay: {
    label: 'Clay',
    shades: scale(['#fbf1ec', '#f5dfd3', '#ecc0a8', '#e09b78', '#d27a50', '#c4623a', '#b8572a', '#98461f', '#7b391a', '#5f2d15']),
    side: ['#a8532e', '#5b2a14', '#24120a', '#170b06'],
    glow: '#cf6d40',
    accent2: '#e89a72',
    accent3: '#f4cdb9',
  },
  violet: {
    label: 'Violet',
    shades: scale(['#f3f0fb', '#e4ddf6', '#cbbdee', '#aa93e0', '#8a6bcf', '#7151bb', '#5f41a3', '#4f3786', '#412e6c', '#342556']),
    side: ['#5b4797', '#33285a', '#17132a', '#110e1f'],
    glow: '#7a62c4',
    accent2: '#a58be6',
    accent3: '#dcd0f5',
  },
  sand: {
    label: 'Sand',
    shades: scale(['#f8f3ee', '#efe4d8', '#dfc9b2', '#c9a684', '#b18560', '#986b47', '#80573a', '#694731', '#563b2a', '#463023']),
    side: ['#8a6a4c', '#4f3b2b', '#1e1712', '#16110d'],
    glow: '#a5805d',
    accent2: '#d0a77e',
    accent3: '#ecdcc8',
  },
  rose: {
    label: 'Rose',
    shades: scale(['#fcf0f3', '#f8dde4', '#f0bccb', '#e391a9', '#d26586', '#bd4a6c', '#a03b59', '#84324b', '#6c2b3f', '#572434']),
    side: ['#9a4460', '#552536', '#1f1016', '#170c10'],
    glow: '#b9587a',
    accent2: '#e88aa7',
    accent3: '#f6d3de',
  },
  plum: {
    label: 'Plum',
    hidden: true, // Purchasing's accent; not offered in CRM settings
    shades: scale(['#faf1f8', '#f3dfee', '#e7bfdc', '#d595c4', '#bf6ba8', '#a54e8f', '#8a3b78', '#723264', '#5d2b52', '#4b2443']),
    side: ['#8a3b78', '#4e2245', '#1d0f1a', '#150b13'],
    glow: '#a54e8f',
    accent2: '#d595c4',
    accent3: '#f0d6ea',
  },
  // VVS portal (Vạn Vật Số staff only): deep harbour blue, kept out of the CRM theme picker
  harbor: {
    label: 'Harbor',
    shades: scale(['#edf3f7', '#d6e4ec', '#adc8d9', '#7fa7c0', '#5486a5', '#376b8c', '#285a79', '#1d4f6e', '#1a405a', '#153347']),
    side: ['#2b5876', '#183448', '#0d1922', '#0a1219'],
    glow: '#3d7598',
    accent2: '#6aa7cc',
    accent3: '#c3dbea',
    hidden: true,
  },
  // Assets: deep teal-green, kept out of the CRM theme picker
  lagoon: {
    label: 'Lagoon',
    hidden: true,
    shades: scale(['#eef6f6', '#d6eaeb', '#afd4d6', '#7fb8bb', '#4f989c', '#367e83', '#2f6f73', '#285b5f', '#234a4d', '#1d3c3f']),
    side: ['#2f6f73', '#1b4043', '#0d1b1c', '#0a1415'],
    glow: '#3f8a8f',
    accent2: '#6fbcc0',
    accent3: '#c4e2e3',
  },
  graphite: {
    label: 'Graphite',
    shades: scale(['#f3f4f5', '#e4e6e9', '#c9cdd3', '#a4abb4', '#7d8590', '#626a75', '#4f5660', '#41474f', '#363b42', '#2b2f35']),
    side: ['#4e555e', '#2c3137', '#15181b', '#101214'],
    glow: '#6b737d',
    accent2: '#9aa3ae',
    accent3: '#d5d9de',
  },
};

export function applyTheme(key, radius = 18) {
  const t = THEMES[key] || THEMES.emerald;
  const root = document.documentElement;
  // dark scheme: pale tints become deep tints and dark text shades become light, so `bg-brand-50` and `text-brand-700` keep their role
  const dark = root.getAttribute('data-theme') === 'dark';
  const FLIP = { 50: 900, 100: 800, 200: 700, 300: 600, 700: 200, 800: 100, 900: 50 };
  for (const k of Object.keys(t.shades)) root.style.setProperty(`--b-${k}`, t.shades[dark && FLIP[k] ? FLIP[k] : k]);
  root.style.setProperty('--side-1', t.side[0]);
  root.style.setProperty('--side-2', t.side[1]);
  root.style.setProperty('--side-3', t.side[2]);
  root.style.setProperty('--side-4', t.side[3]);
  root.style.setProperty('--glow', t.glow);
  root.style.setProperty('--accent-2', t.accent2);
  root.style.setProperty('--accent-3', t.accent3);
  root.style.setProperty('--radius', `${radius}px`);
}
