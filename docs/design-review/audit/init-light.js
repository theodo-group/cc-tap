localStorage.setItem('theme','light');
(() => {
  const log = [];
  
  const t0 = performance.now();
  const rec = why => { log.push({ t: Math.round(performance.now() - t0), why, dark: !!document.documentElement && document.documentElement.classList.contains('dark'), bg: document.body ? getComputedStyle(document.body).backgroundColor : null }); try { sessionStorage.setItem('__themeLog', JSON.stringify(log)); } catch {} };
  new MutationObserver(ms => { if (ms.some(m => m.target === document.documentElement)) rec('class'); }).observe(document, { attributes: true, subtree: true, attributeFilter: ['class'] });
  document.addEventListener('DOMContentLoaded', () => { rec('dcl'); requestAnimationFrame(() => rec('first-raf')); });
  try { new PerformanceObserver(l => l.getEntries().forEach(e => rec(e.name))).observe({ type: 'paint', buffered: true }); } catch {}
})();
