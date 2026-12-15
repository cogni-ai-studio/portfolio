const photoGallery = document.querySelector('.stills');
const photoPlayer = document.querySelector('.photo-player');
const photoTitle = photoPlayer.querySelector('#photo-player-title');
const photoImage = photoPlayer.querySelector('.player-photo');
const photoPosition = photoPlayer.querySelector('.photo-position');
let photoTiles = [];
let photoIndex = 0;
let openedTile;
let photoDirection = 0;
let photoTransition;

for (const series of photoGallery.querySelectorAll('.photo-series')) {
  revealMediaEntries([series.querySelector('summary')], .2);
  series.addEventListener('toggle', function revealGallery() {
    if (!series.open) return;
    series.removeEventListener('toggle', revealGallery);
    revealMediaEntries(series.querySelectorAll('.photo-tile'));
  });
}

if ('IntersectionObserver' in window && mediaMotion.matches) {
  const coverObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      coverObserver.unobserve(target);

      const cards = [...target.querySelectorAll('img')];
      if (cards.length < 2) continue;

      const positions = cards.map((card) => card.dataset.position);
      let step = 0;
      const rotation = setInterval(() => {
        if (!mediaMotion.matches) {
          clearInterval(rotation);
          return;
        }
        step += 1;
        cards.forEach((card, index) => {
          card.dataset.position = positions[(index - step + cards.length) % cards.length];
        });
        if (step === cards.length - 1) clearInterval(rotation);
      }, 900);
    }
  }, { threshold: 0.35 });

  photoGallery.querySelectorAll('.photo-series-cover').forEach((cover) => coverObserver.observe(cover));
}

function showPhoto(index, direction = 0) {
  photoIndex = (index + photoTiles.length) % photoTiles.length;
  const tile = photoTiles[photoIndex];
  photoTransition?.cancel();
  photoDirection = direction;
  photoImage.src = tile.href;
  photoImage.alt = tile.querySelector('img').alt;
  photoPosition.value = `${photoIndex + 1} / ${photoTiles.length}`;
}

photoImage.addEventListener('load', () => {
  if (!photoPlayer.open || !photoDirection || !mediaMotion.matches || !photoImage.animate) return;
  photoTransition = photoImage.animate([
    { opacity: .44, transform: `translateX(${photoDirection * 20}px) scale(.987)` },
    { opacity: 1, transform: 'translateX(0) scale(1)' },
  ], { duration: 360, easing: 'cubic-bezier(.16, 1, .3, 1)' });
});

photoGallery.addEventListener('click', (event) => {
  const tile = event.target.closest('.photo-tile');
  if (!tile || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !photoPlayer.showModal) return;

  event.preventDefault();
  const series = tile.closest('.photo-series');
  photoTiles = [...series.querySelectorAll('.photo-tile')];
  photoTitle.textContent = series.querySelector('.photo-series-title').textContent;
  openedTile = tile;
  showPhoto(photoTiles.indexOf(tile));
  openMediaDialog(photoPlayer, tile);
});

for (const button of photoPlayer.querySelectorAll('[data-step]')) {
  button.addEventListener('click', () => {
    const step = Number(button.dataset.step);
    showPhoto(photoIndex + step, step);
  });
}

photoPlayer.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const step = event.key === 'ArrowLeft' ? -1 : 1;
  showPhoto(photoIndex + step, step);
});

photoPlayer.addEventListener('click', (event) => {
  if (event.target !== photoPlayer) return;
  const bounds = photoPlayer.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
    photoPlayer.close();
  }
});

photoPlayer.addEventListener('close', () => {
  photoTransition?.cancel();
  photoDirection = 0;
  photoImage.removeAttribute('src');
  openedTile?.focus({ preventScroll: true });
  openedTile = undefined;
});
