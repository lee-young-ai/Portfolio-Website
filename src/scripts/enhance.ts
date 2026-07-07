export interface SectionPos { id: string; top: number; }

export function activeHref(sections: SectionPos[], scrollY: number, offset = 80): string {
  let current = sections[0]?.id ?? '';
  for (const s of sections) {
    if (s.top <= scrollY + offset) current = s.id;
  }
  return `/#${current}`;
}

// DOM enhancement — runs only in the browser.
if (typeof document !== 'undefined') {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Scroll reveal
  const revealEls = document.querySelectorAll<HTMLElement>('.reveal');
  if (prefersReduced) {
    revealEls.forEach((el) => el.classList.add('in'));
  } else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  // Active nav highlight
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('nav [data-nav]'));
  const ids = ['demos', 'work', 'exp', 'contact'];
  const update = () => {
    const sections: SectionPos[] = ids
      .map((id) => { const el = document.getElementById(id); return el ? { id, top: el.offsetTop } : null; })
      .filter((x): x is SectionPos => x !== null);
    const active = activeHref(sections, window.scrollY);
    navLinks.forEach((a) => a.setAttribute('aria-current', a.dataset.nav === active ? 'true' : 'false'));
  };
  update();
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { update(); ticking = false; });
  }, { passive: true });
}
