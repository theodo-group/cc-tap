import { T, hex } from './tokens.mjs';
for (const m of ['light', 'dark']) { console.log('/* ' + m + ' */'); for (const [k, v] of Object.entries(T[m])) console.log(`  --tap-${k}: ${hex[m][k]}; /* oklch(${v.join(' ')}) */`); }
