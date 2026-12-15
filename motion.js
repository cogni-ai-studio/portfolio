(() => {
  const progressBar = document.querySelector('.reading-progress span');
  const intro = document.querySelector('.intro');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  let frame = 0;

  function drawScroll() {
    frame = 0;
    const scroll = Math.max(0, window.scrollY);
    const total = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.transform = `scaleX(${total > 0 ? Math.min(1, scroll / total) : 0})`;
  }

  function scheduleScroll() {
    if (!frame) frame = requestAnimationFrame(drawScroll);
  }

  if (!reduced.matches && (!location.hash || location.hash === '#top') && window.scrollY < 10) {
    intro.classList.add('intro-arriving');
  }

  if ('IntersectionObserver' in window && !reduced.matches) {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.classList.add('motion-arrived');
        observer.unobserve(target);
      }
    }, { threshold: .22 });

    document.querySelectorAll('.work-heading, .stills-heading, .overview h2, .services')
      .forEach((section) => observer.observe(section));
  }

  for (const link of document.querySelectorAll('[data-magnetic]')) {
    link.addEventListener('pointermove', (event) => {
      if (!finePointer.matches || reduced.matches || event.pointerType !== 'mouse') return;
      const bounds = link.getBoundingClientRect();
      const x = event.clientX - bounds.left - bounds.width / 2;
      const y = event.clientY - bounds.top - bounds.height / 2;
      link.style.setProperty('--pull-x', `${Math.max(-8, Math.min(8, x * .14))}px`);
      link.style.setProperty('--pull-y', `${y * .18}px`);
    });
    link.addEventListener('pointerleave', () => {
      link.style.removeProperty('--pull-x');
      link.style.removeProperty('--pull-y');
    });
  }

  window.addEventListener('scroll', scheduleScroll, { passive: true });
  window.addEventListener('resize', scheduleScroll);
  window.addEventListener('pageshow', scheduleScroll);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleScroll).observe(document.querySelector('main'));
  scheduleScroll();
})();
