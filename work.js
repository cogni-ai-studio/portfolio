const workCards = [...document.querySelectorAll('.work-card')];
const workDialog = document.querySelector('.work-player');
const workTitle = workDialog.querySelector('h2');
const workVideo = workDialog.querySelector('.player-video');
const workNotice = workDialog.querySelector('.player-notice');
const workFallback = workNotice.querySelector('a');
const screeningTrigger = document.querySelector('.work-screening');
const screeningStrip = workDialog.querySelector('.screening-strip');
const screeningPosition = workDialog.querySelector('.screening-position');
const allowTeasers = window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
const mediaMotion = window.matchMedia('(prefers-reduced-motion: no-preference)');
let openedWorkTrigger;
let screeningItems = [];
let screeningIndex = -1;
let screeningTransition;

function openMediaDialog(dialog, source) {
  const origin = source.getBoundingClientRect();
  dialog.showModal();
  if (!mediaMotion.matches) return;

  const bounds = dialog.getBoundingClientRect();
  const differenceX = origin.left + origin.width / 2 - bounds.left - bounds.width / 2;
  const differenceY = origin.top + origin.height / 2 - bounds.top - bounds.height / 2;
  const scale = Math.max(.74, Math.min(.95, origin.width / bounds.width));
  dialog.style.setProperty('--dialog-x', `${Math.max(-110, Math.min(110, differenceX * .27))}px`);
  dialog.style.setProperty('--dialog-y', `${Math.max(-82, Math.min(82, differenceY * .27))}px`);
  dialog.style.setProperty('--dialog-scale', scale);
  dialog.classList.add('is-arriving');
}

for (const dialog of document.querySelectorAll('.work-player')) {
  dialog.addEventListener('close', () => dialog.classList.remove('is-arriving'));
}

function revealMediaEntries(elements, threshold = .16) {
  if (!mediaMotion.matches || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    let order = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (!mediaMotion.matches) continue;
      target.style.setProperty('--entry-delay', `${Math.min(order, 4) * 55}ms`);
      target.classList.add('is-media-entering');
      order += 1;
    }
  }, { threshold });
  elements.forEach((element) => observer.observe(element));
}

revealMediaEntries(workCards);

function loadWorkFilm(card) {
  workTitle.textContent = card.querySelector('.work-name').textContent;
  workNotice.hidden = true;
  workVideo.poster = card.querySelector('img').src;
  workVideo.src = card.href;
  workFallback.href = card.href;
}

function playWorkFilm() {
  workVideo.play().catch(() => {
    // Native controls stay available if autoplay is blocked.
  });
}

function bringScreeningItemIntoView(item) {
  const strip = screeningStrip.getBoundingClientRect();
  const thumb = item.getBoundingClientRect();
  const left = Math.min(0, thumb.left - strip.left) + Math.max(0, thumb.right - strip.right);
  if (left) screeningStrip.scrollBy({ left, behavior: mediaMotion.matches ? 'smooth' : 'auto' });
}

function updateScreeningProgress() {
  const item = screeningItems[screeningIndex];
  if (!item) return;
  const { currentTime, duration } = workVideo;
  const played = Number.isFinite(duration) && duration > 0 ? Math.max(0, Math.min(100, 100 * currentTime / duration)) : 0;
  item.style.setProperty('--played', `${played}%`);
}

function showScreeningFilm(index) {
  const item = screeningItems[index];
  if (!item || index === screeningIndex) return;

  const previous = screeningItems[screeningIndex];
  previous?.removeAttribute('aria-current');
  previous?.style.removeProperty('--played');
  const direction = Math.sign(index - screeningIndex);
  screeningIndex = index;
  item.setAttribute('aria-current', 'true');
  item.style.setProperty('--played', '0%');
  const position = String(index + 1).padStart(2, '0');
  const total = String(workCards.length).padStart(2, '0');
  screeningPosition.textContent = `${position} / ${total}`;
  screeningTransition?.cancel();
  loadWorkFilm(workCards[index]);

  if (workDialog.open) {
    if (mediaMotion.matches && workVideo.animate) {
      screeningTransition = workVideo.animate([
        { opacity: .65, clipPath: 'inset(11% 1% 11% 1%)', transform: `translateX(${direction * 20}px) scale(.99)` },
        { opacity: 1, clipPath: 'inset(0)', transform: 'translateX(0) scale(1)' },
      ], { duration: 330, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    }
    bringScreeningItemIntoView(item);
    playWorkFilm();
  }
}

if (screeningTrigger && screeningStrip && screeningPosition && workDialog.showModal) {
  screeningItems = workCards.map((card, index) => {
    const item = document.createElement('button');
    item.className = 'screening-item';
    item.type = 'button';
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = card.querySelector('img').src;
    const name = document.createElement('span');
    name.textContent = card.querySelector('.work-name').textContent;
    item.append(image, name);
    item.addEventListener('click', () => showScreeningFilm(index));
    return item;
  });
  screeningStrip.append(...screeningItems);

  screeningTrigger.addEventListener('click', () => {
    if (!screeningItems.length || workDialog.open) return;
    openedWorkTrigger = screeningTrigger;
    workDialog.classList.add('is-screening');
    screeningStrip.hidden = false;
    screeningPosition.hidden = false;
    showScreeningFilm(0);
    openMediaDialog(workDialog, screeningTrigger);
    screeningStrip.scrollLeft = 0;
    playWorkFilm();
  });

  workVideo.addEventListener('timeupdate', updateScreeningProgress);
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (workDialog.open && screeningIndex >= 0) bringScreeningItemIntoView(screeningItems[screeningIndex]);
    }).observe(screeningStrip);
  }
  workVideo.addEventListener('ended', () => {
    if (!workDialog.open || screeningIndex < 0 || !workVideo.ended) return;
    updateScreeningProgress();
    showScreeningFilm(screeningIndex + 1);
  });

  workDialog.addEventListener('keydown', (event) => {
    if (screeningIndex < 0 || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.composedPath().includes(workVideo)) return;
    event.preventDefault();
    const next = screeningIndex + (event.key === 'ArrowLeft' ? -1 : 1);
    showScreeningFilm(next);
    if (screeningStrip.contains(event.target)) screeningItems[next]?.focus({ preventScroll: true });
  });
}

function openSingleFilm(event, link, origin) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !workDialog.showModal) return;
  event.preventDefault();
  openedWorkTrigger = link;
  loadWorkFilm(link);
  openMediaDialog(workDialog, origin);
  playWorkFilm();
}

for (const card of workCards) {
  const teaser = card.querySelector('.work-teaser');
  const frame = card.querySelector('.work-frame');
  let tiltFrame = 0;

  function stopTeaser() {
    teaser.pause();
    card.classList.remove('is-playing');
  }

  function resetPointer() {
    if (tiltFrame) window.cancelAnimationFrame(tiltFrame);
    tiltFrame = 0;
    card.classList.remove('has-media-pointer');
    for (const property of ['--media-rx', '--media-ry', '--media-x', '--media-y']) {
      frame.style.removeProperty(property);
    }
  }

  card.addEventListener('pointerenter', (event) => {
    if (card.hasAttribute('data-slot')) return;
    if (!allowTeasers.matches || event.pointerType !== 'mouse' || workDialog.open) return;
    if (!teaser.hasAttribute('src')) teaser.src = card.dataset.teaser;

    teaser.play().then(() => {
      if (card.matches(':hover') && !workDialog.open && !teaser.paused) card.classList.add('is-playing');
    }).catch(() => {
      // The poster stays visible if inline playback is unavailable.
    });
  });

  card.addEventListener('pointermove', (event) => {
    if (card.hasAttribute('data-slot')) return;
    if (!allowTeasers.matches || event.pointerType !== 'mouse' || workDialog.open || tiltFrame) return;
    tiltFrame = window.requestAnimationFrame(() => {
      tiltFrame = 0;
      const bounds = card.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / frame.offsetHeight));
      frame.style.setProperty('--media-rx', `${(1 - 2 * y) * 6}deg`);
      frame.style.setProperty('--media-ry', `${(2 * x - 1) * 8}deg`);
      frame.style.setProperty('--media-x', `${x * 100}%`);
      frame.style.setProperty('--media-y', `${y * 100}%`);
      card.classList.add('has-media-pointer');
    });
  }, { passive: true });

  function clearPreview() {
    stopTeaser();
    resetPointer();
  }

  card.addEventListener('pointerleave', () => { if (!card.hasAttribute('data-slot')) clearPreview(); });
  card.addEventListener('pointercancel', () => { if (!card.hasAttribute('data-slot')) clearPreview(); });
  card.addEventListener('reset-preview', clearPreview);
  allowTeasers.addEventListener('change', clearPreview);

  card.addEventListener('click', (event) => {
    clearPreview();
    openSingleFilm(event, card, frame);
  });
}

workVideo.addEventListener('error', () => {
  if (workDialog.open) workNotice.hidden = false;
});

workDialog.addEventListener('click', (event) => {
  if (event.target !== workDialog) return;
  const bounds = workDialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
    workDialog.close();
  }
});

workDialog.addEventListener('close', () => {
  screeningTransition?.cancel();
  if (screeningIndex >= 0) {
    screeningItems[screeningIndex].removeAttribute('aria-current');
    screeningItems[screeningIndex].style.removeProperty('--played');
    screeningIndex = -1;
    screeningStrip.hidden = true;
    screeningPosition.hidden = true;
    workDialog.classList.remove('is-screening');
  }
  workVideo.pause();
  workVideo.removeAttribute('src');
  workVideo.removeAttribute('poster');
  workVideo.load();
  openedWorkTrigger?.focus({ preventScroll: true });
  openedWorkTrigger = undefined;
});
