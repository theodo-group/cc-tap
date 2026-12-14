(() => {
  const out = {};
  const add = (k, v) => { if (v == null || v === '') return; (out[k] ??= {}); out[k][v] = (out[k][v] || 0) + 1; };
  const transparent = v => !v || v === 'rgba(0, 0, 0, 0)' || v === 'transparent';
  const px = v => v && v !== '0px' && v !== 'normal' && v !== 'auto';
  const root = ('__SCOPE__' && document.querySelector('__SCOPE__')) || document.body;
  const els = root.querySelectorAll('*');
  let n = 0;
  for (const el of els) {
    if (el.closest('nextjs-portal, [data-nextjs-toast], script, style, noscript')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) continue;
    n++;
    const isSvg = el instanceof SVGElement;
    const hasText = [...el.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
    if (hasText) {
      add('color', s.color);
      add('font-size', s.fontSize);
      add('font-weight', s.fontWeight);
      add('font-family', s.fontFamily.split(',')[0].trim().replace(/["']/g, ''));
      add('letter-spacing', s.letterSpacing);
      add('line-height', s.lineHeight);
    }
    if (!transparent(s.backgroundColor)) add('background-color', s.backgroundColor);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(s['border' + side + 'Width']) > 0 && s['border' + side + 'Style'] !== 'none' && !transparent(s['border' + side + 'Color'])) add('border-color', s['border' + side + 'Color']);
    }
    if (isSvg) {
      const f = s.fill, st = s.stroke;
      if (f && f !== 'none' && !transparent(f)) add('svg-fill', f);
      if (st && st !== 'none' && !transparent(st)) add('svg-stroke', st);
    }
    if (px(s.borderTopLeftRadius)) add('border-radius', s.borderTopLeftRadius);
    for (const p of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginBottom', 'rowGap', 'columnGap']) if (px(s[p])) add('spacing', s[p]);
    if (s.boxShadow && s.boxShadow !== 'none') add('box-shadow', s.boxShadow);
  }
  return JSON.stringify({ elements: n, url: location.pathname, dark: document.documentElement.classList.contains('dark'), styles: out });
})()
