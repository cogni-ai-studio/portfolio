(() => {
  const section = document.querySelector('#work');
  const grid = section.querySelector('.work-grid');
  const controls = section.querySelector('.film-controls');
  const chapters = controls.querySelector('.film-chapters');
  const tools = section.querySelector('.cinema-tools');
  const views = [...tools.querySelectorAll('[data-layout]')];
  const count = workCards.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || navigator.connection?.saveData;
  const previews = workCards.map(card => card.querySelector('video'));
  const intersecting = new Set();
  let active = 0;
  let filmMode = false;
  let drag;
  let ignoreClickUntil = 0;
  let transforms = [];

  // Fit both lines to the same scale even on devices without the desktop display font.
  const headingLines = [...document.querySelectorAll('.display')];
  const introCopy = document.querySelector('.intro-copy');
  const logo = document.querySelector('.mark');
  function fitHeadings() {
    for (const heading of headingLines) {
      const width = Math.max(...[...heading.children].map(line => line.offsetWidth));
      const hero = heading.tagName === 'H1';
      const cap = hero && innerWidth <= 800 ? .88 : .77;
      if (width > 0) heading.style.setProperty('--width-fit', Math.min(cap, heading.clientWidth / width));
    }
    // On small screens the sideways logo sits below the description. Reserve its real height.
    const minCenter = introCopy.offsetTop + introCopy.offsetHeight + 30 + logo.offsetWidth / 2;
    document.querySelector('main').style.setProperty('--safe-fit', Math.ceil(minCenter / .715) + 'px');
  }
  fitHeadings();
  if ('ResizeObserver' in window) {
    const typeObserver = new ResizeObserver(fitHeadings);
    headingLines.forEach(heading => typeObserver.observe(heading));
    typeObserver.observe(introCopy);
    typeObserver.observe(logo);
  } else window.addEventListener('resize', fitHeadings);

  // Decode only the on-screen lead film. A rejected play() leaves the photograph in place.
  function playPreview(clip, src, owner) {
    if (!clip.paused) return;
    if (!clip.hasAttribute('src')) clip.src = src;
    clip.muted = true;
    clip.play().then(() => {
      if (!clip.paused) owner.classList.add('is-playing');
    }).catch(() => owner.classList.remove('is-playing'));
  }

  function syncMotion() {
    const allow = !still() && !document.hidden && !document.querySelector('dialog[open]');
    workCards.forEach((card, index) => {
      if (allow && filmMode && index === active && intersecting.has(grid)) {
        playPreview(previews[index], card.dataset.teaser, card);
      } else if (filmMode || !allow) {
        previews[index].pause();
        card.classList.remove('is-playing');
      }
    });
  }

  const tabs = workCards.map((card, index) => {
    const chapter = document.createElement('button');
    chapter.type = 'button';
    chapter.setAttribute('aria-label', card.querySelector('.work-name').textContent);
    chapter.addEventListener('click', () => selectFilm(index));
    chapters.append(chapter);
    return chapter;
  });

  function selectFilm(index) {
    active = (index + count) % count;
    workCards.forEach((card, i) => {
      const current = i === active;
      let slot = (i - active + count) % count;
      if (slot > count / 2) slot -= count;
      if (filmMode) {
        card.dataset.slot = slot;
        card.tabIndex = current ? 0 : -1;
        if (current) card.removeAttribute('aria-hidden');
        else card.setAttribute('aria-hidden', 'true');
      } else {
        delete card.dataset.slot;
        card.removeAttribute('aria-hidden');
        card.removeAttribute('tabindex');
      }
      tabs[i].setAttribute('aria-pressed', String(current));
    });
    syncMotion();
  }

  function changeView(next, animate = true) {
    const morph = animate && !reduced.matches && !!Element.prototype.animate;
    transforms.forEach(effect => effect.cancel());
    transforms = [];
    const before = morph ? workCards.map(card => card.getBoundingClientRect()) : null;
    filmMode = next;
    workCards.forEach(card => card.dispatchEvent(new Event('reset-preview')));
    grid.classList.toggle('film-deck', next);
    grid.classList.toggle('as-grid', !next);
    controls.hidden = !next;
    views.forEach(button => button.setAttribute('aria-pressed', String((button.dataset.layout === 'film') === next)));
    selectFilm(active);
    if (!morph) return;

    // FLIP between the projected strip and the very same links in the flat grid.
    grid.classList.add('switching-view');
    const after = workCards.map(card => card.getBoundingClientRect());
    for (const [i, card] of workCards.entries()) {
      const a = before[i], b = after[i];
      if (!a.width || !b.width) continue;
      const dx = a.x + a.width / 2 - b.x - b.width / 2;
      const dy = a.y + a.height / 2 - b.y - b.height / 2;
      transforms.push(card.animate([
        { translate: dx + 'px ' + dy + 'px', scale: String(a.width / b.width), opacity: .44 },
        { translate: '0px 0px', scale: '1' },
      ], {duration: 530, easing: 'cubic-bezier(.16, .86, .23, 1)'}));
    }
    requestAnimationFrame(() => grid.classList.remove('switching-view'));
  }

  views.forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.layout === 'film';
    if (next !== filmMode) changeView(next);
  }));

  for (const step of controls.querySelectorAll('[data-film-step]')) {
    step.addEventListener('click', () => selectFilm(active + Number(step.dataset.filmStep)));
  }

  section.addEventListener('keydown', event => {
    if (!filmMode || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!grid.contains(event.target) && !chapters.contains(event.target)) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    selectFilm(active + (event.key === 'ArrowRight' ? 1 : -1));
    (chapters.contains(event.target) ? tabs : workCards)[active].focus({preventScroll:true});
  });

  grid.addEventListener('click', event => {
    if (!filmMode || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
    const card = event.target.closest('.work-card');
    const dragged = performance.now() < ignoreClickUntil && event.detail;
    if (!dragged && (!card || card === workCards[active])) return;
    event.preventDefault();
    event.stopPropagation();
    if (!dragged) selectFilm(workCards.indexOf(card));
  }, true);

  grid.addEventListener('dragstart', event => { if (filmMode) event.preventDefault(); });
  grid.addEventListener('pointerdown', event => {
    if (!filmMode || !event.isPrimary || event.button !== 0) return;
    ignoreClickUntil = 0;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0 };
  });

  grid.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dx) < Math.abs(dy)) { drag = null; return; }
      grid.setPointerCapture(event.pointerId);
      grid.classList.add('dragging');
      drag.moving = true;
    }
    drag.dx = dx;
    if (!reduced.matches) grid.style.setProperty('--shift', Math.max(-110, Math.min(110, .58 * dx)) + 'px');
  });

  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { dx, moving } = drag;
    drag = null;
    grid.classList.remove('dragging');
    grid.style.removeProperty('--shift');
    if (!moving) return;
    ignoreClickUntil = performance.now() + 350;
    if (event.type === 'pointerup' && Math.abs(dx) >= 30) selectFilm(active - Math.sign(dx));
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) grid.addEventListener(type, endDrag);
  grid.addEventListener('pointerleave', event => {
    if (drag && !drag.moving && drag.id === event.pointerId) drag = null;
  });

  if ('IntersectionObserver' in window) {
    const opening = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < .15) return;
      opening.disconnect();
      if (still() || !filmMode || !grid.animate) return;
      const ease = 'cubic-bezier(.15,.83,.2,1)';
      for (const card of workCards) {
        const slot = Number(card.dataset.slot);
        if (Math.abs(slot) > 2) continue;
        if (!slot) {
          transforms.push(card.querySelector('.work-frame').animate([
            { clipPath:'inset(47% 0)', scale: '.95' }, { clipPath:'inset(0%)', scale: '1' },
          ], { duration: 720, easing: ease }));
          continue;
        }
        const offset = (Math.abs(slot) === 1 ? 66 : 112) * -Math.sign(slot);
        transforms.push(card.animate([
          { translate: offset + '% 0', opacity: .25 },
          { translate:'0% 0', opacity: 1 },
        ], { duration: 830, delay: Math.abs(slot) * 90, easing: ease, fill: 'backwards' }));
      }
    }, { threshold: .15 });
    opening.observe(grid);
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) intersecting.add(entry.target);
        else intersecting.delete(entry.target);
      }
      syncMotion();
    }, { threshold: .12 });
    visibility.observe(grid);
  }
  const dialogs = new MutationObserver(syncMotion);
  document.querySelectorAll('dialog').forEach(el => dialogs.observe(el, { attributes:true, attributeFilter:['open'] }));
  document.addEventListener('visibilitychange', syncMotion);
  reduced.addEventListener('change', syncMotion);
  tools.hidden = false;
  if (!workDialog.showModal) screeningTrigger.hidden = true;
  changeView(!reduced.matches && count >= 5, false);
})();
