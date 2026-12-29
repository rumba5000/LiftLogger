/**
 * In Safari the page can sit in a frame taller than what's on screen. An IntersectionObserver measures the
 * part of the frame actually visible in the top-level window, so the app (and its tab bar) is sized to that part.
 */
export function fitViewport() {
  let vis: { h: number; top: number } | null = null;
  const root = document.documentElement;
  const fit = () => {
    const vv = window.visualViewport;
    let h = vv ? vv.height : window.innerHeight,
      top = 0;
    if (vis && vis.h > 200 && vis.h < h - 2) {
      h = vis.h;
      top = vis.top;
    }
    root.style.setProperty('--appH', Math.round(h) + 'px');
    root.style.setProperty('--appTop', Math.round(top) + 'px');
    if (window.scrollY || root.scrollTop) window.scrollTo(0, 0);
  };
  try {
    const sensor = document.createElement('div');
    sensor.setAttribute('aria-hidden', 'true');
    sensor.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:100%;opacity:0;pointer-events:none';
    document.documentElement.appendChild(sensor);
    const thresholds = Array.from({ length: 101 }, (_, i) => i / 100);
    new IntersectionObserver(
      es => {
        for (const e of es) {
          const r = e.intersectionRect,
            b = e.boundingClientRect;
          vis = e.isIntersecting ? { h: r.height, top: Math.max(0, r.top - b.top) } : null;
          fit();
        }
      },
      { threshold: thresholds },
    ).observe(sensor);
  } catch {
    /* ignore */
  }
  fit();
  addEventListener('resize', fit);
  if (window.visualViewport) {
    visualViewport!.addEventListener('resize', fit);
    visualViewport!.addEventListener('scroll', fit);
  }
  document.addEventListener('focusout', () => setTimeout(fit, 60));
  addEventListener('orientationchange', () => setTimeout(fit, 300));
}
