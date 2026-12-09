const { contrast, apca } = await import(process.env.DATAVIZ_VALIDATOR ?? './validate_palette.js');
import { oklchToHex } from './color.mjs';

export const T = {
  light: {
    page: [0.975, 0.008, 80], surface: [0.995, 0.004, 85], sunken: [0.952, 0.01, 78],
    line: [0.905, 0.012, 75], 'line-strong': [0.625, 0.014, 70],
    ink: [0.215, 0.018, 50], 'ink-2': [0.475, 0.016, 58], 'ink-3': [0.60, 0.014, 62],
    accent: [0.525, 0.17, 40], 'accent-wash': [0.945, 0.035, 62], 'on-accent': [0.995, 0.004, 85],
    good: [0.50, 0.10, 190], bad: [0.53, 0.19, 27], warn: [0.525, 0.12, 66],
  },
  dark: {
    page: [0.155, 0.009, 50], surface: [0.198, 0.01, 52], sunken: [0.235, 0.011, 54],
    line: [0.285, 0.012, 55], 'line-strong': [0.52, 0.014, 60],
    ink: [0.965, 0.022, 85], 'ink-2': [0.775, 0.018, 72], 'ink-3': [0.62, 0.016, 68],
    accent: [0.735, 0.165, 52], 'accent-wash': [0.27, 0.045, 50], 'on-accent': [0.155, 0.009, 50],
    good: [0.84, 0.11, 185], bad: [0.70, 0.17, 22], warn: [0.83, 0.14, 82],
  },
};
export const hex = {};
for (const m of ['light', 'dark']) { hex[m] = {}; for (const [k, v] of Object.entries(T[m])) hex[m][k] = oklchToHex(...v); }

if ((process.argv[1] || '').endsWith('tokens.mjs')) {
  const rows = [];
  const check = (m, fg, bg, min, kind = 'text') => {
    const c = contrast(hex[m][fg], hex[m][bg]);
    const a = Math.abs(apca(hex[m][fg], hex[m][bg]));
    rows.push({ mode: m, pair: `${fg} on ${bg}`, wcag: c.toFixed(2), apca: a.toFixed(1), need: `${min}:1 ${kind}`, pass: c >= min ? 'PASS' : 'FAIL' });
  };
  for (const m of ['light', 'dark']) {
    for (const bg of ['page', 'surface', 'sunken']) {
      for (const fg of ['ink', 'ink-2', 'accent', 'good', 'bad', 'warn']) check(m, fg, bg, 4.5);
    }
    check(m, 'ink-2', 'accent-wash', 4.5); check(m, 'accent', 'accent-wash', 4.5); check(m, 'ink', 'accent-wash', 4.5);
    check(m, 'on-accent', 'accent', 4.5);
    check(m, 'line-strong', 'surface', 3, 'UI boundary'); check(m, 'line-strong', 'page', 3, 'UI boundary');
    check(m, 'ink-3', 'surface', 3, 'non-text'); check(m, 'ink-3', 'page', 3, 'non-text');
  }
  console.log(JSON.stringify(hex, null, 1));
  console.table(rows);
}
