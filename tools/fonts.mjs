// Font website (self-hosted, tidak lagi lewat Google Fonts).
//   Judul : Peace Sans      — Sergey Ryadovoy & Jovanny Lemonad, SIL OFL 1.1 (src/fonts/LICENSE-peace-sans.txt)
//   Teks  : Open Sauce Sans — Alfredo Marco Pradil / The Open Sauce Sans Authors, SIL OFL 1.1 (src/fonts/LICENSE-open-sauce-sans.txt)
// File .woff2 (subset latin) diambil dari paket npm @fontsource/peace-sans dan @fontsource/open-sauce-sans.
// fontsCss() mengubahnya jadi @font-face dengan data URI, supaya bisa dikirim sebagai satu file teks (fonts.css).
import fs from 'fs';
const DIR = new URL('../src/fonts/', import.meta.url);
export const FONTS = [
  // Peace Sans hanya punya satu ketebalan. Rentang 100–900 membuat browser memakai file ini apa adanya
  // untuk judul tebal (700/800), bukan menebalkannya secara palsu.
  { family: 'Peace Sans', file: 'peace-sans-latin-400-normal.woff2', weight: '100 900' },
  ...[400, 500, 600, 700, 800].map(w => ({ family: 'Open Sauce Sans', file: `open-sauce-sans-latin-${w}-normal.woff2`, weight: String(w) })),
  { family: 'Open Sauce Sans', file: 'open-sauce-sans-latin-400-italic.woff2', weight: '400', style: 'italic' },
];
export function fontsCss() {
  const faces = FONTS.map(f => `@font-face{font-family:"${f.family}";font-style:${f.style || 'normal'};font-weight:${f.weight};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(new URL(f.file, DIR)).toString('base64')}) format("woff2")}`);
  return `/* Peace Sans (Sergey Ryadovoy & Jovanny Lemonad) dan Open Sauce Sans (Alfredo Marco Pradil). Keduanya SIL Open Font License 1.1: https://openfontlicense.org */\n${faces.join('\n')}\n`;
}
