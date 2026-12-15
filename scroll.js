const stage = document.querySelector('.mark-stage');
const main = stage.closest('main');
const galaxyBackdrop = main.querySelector('.galaxy-backdrop');
const mark = stage.querySelector('.mark');
const canvas = stage.querySelector('.mark-dust');
const context = canvas.getContext('2d');
const intro = document.querySelector('.intro');
const heroPulse = intro.querySelector('.hero-pulse');
const finale = document.querySelector('.logo-finale');
const finaleMark = finale.querySelector('.finale-mark');
const compact = window.matchMedia('(max-width: 800px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
const opacityLevels = [.12, .23, .36, .51, .67, .84, 1];

let artwork;
let frame = 0;
let view;
let twinkleTimer = 0;
let lastTime = 0;
let lastDistance;
let scrollMotion = 0;
let pointer;
let entrancePending = true;
let entranceStart;
let pulseStart;
let skyLayer;
let skyRequest;
const cursor = { x: 0, y: 0, influence: 0 };

function mix(from, to, amount) {
  return from + (to - from) * amount;
}

function easeBetween(value, start, end) {
  const fraction = Math.max(0, Math.min(1, (value - start) / Math.max(Number.EPSILON, end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

function prepareArtwork() {
  const sample = document.createElement('canvas');
  sample.width = 720;
  sample.height = Math.round(sample.width * mark.naturalHeight / mark.naturalWidth);
  const mask = sample.getContext('2d', { willReadFrequently: true });
  mask.drawImage(mark, 0, 0, sample.width, sample.height);
  const { data } = mask.getImageData(0, 0, sample.width, sample.height);
  let seed = 19397;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const fragments = [];
  let lastRelease = 0;
  let top = 0;
  while (top < sample.height) {
    const rows = Math.min(5 + Math.floor(random() * 3), sample.height - top);
    let left = 0;
    while (left < sample.width) {
      const columns = Math.min(4 + Math.floor(random() * 5), sample.width - left);
      let mass = 0;
      let orangeMass = 0;
      let sumX = 0;
      let sumY = 0;
      for (let y = top; y < top + rows; y++) {
        for (let x = left; x < left + columns; x++) {
          const pixel = (y * sample.width + x) * 4;
          const alpha = data[pixel + 3] / 255;
          mass += alpha;
          sumX += (x + .5) * alpha;
          sumY += (y + .5) * alpha;
          if (data[pixel] > data[pixel + 1] + 35 && data[pixel + 1] > data[pixel + 2] + 18) orangeMass += alpha;
        }
      }

      if (mass > 0) {
        const x = sumX / mass / sample.width;
        const y = sumY / mass / sample.height;
        const coverage = mass / (rows * columns);
        const wave = .5 + .5 * Math.sin(x * 13 + y * 24);
        const release = .035 + .18 * coverage + .21 * (1 - x) + .09 * wave + .35 * random();
        const prominence = random();
        const highlight = prominence > .94;
        const driftAngle = random() * 2 * Math.PI;
        const drift = 9 + random() * 48;

        fragments.push({
          x, y, coverage, release, highlight,
          left: left / sample.width,
          top: top / sample.height,
          width: columns / sample.width,
          height: rows / sample.height,
          orange: orangeMass > mass * .5,
          skyX: random(),
          skyY: random(),
          vx: (random() - .34) * .145,
          vy: (random() - 1.15) * .16,
          arcX: Math.cos(driftAngle) * drift,
          arcY: Math.sin(driftAngle) * drift,
          phase: random() * 2 * Math.PI,
          sway: 3 + random() * 10,
          frequency: .0012 + random() * .0022,
          twinkle: .00085 + random() * .0026,
          radius: .26 + random() * .24 + prominence ** 4 * .76,
          brightness: .15 + random() * .17 + prominence ** 3 * .66,
          magnitude: prominence,
          rank: random(),
        });
        lastRelease = Math.max(lastRelease, release);
      }
      left += columns;
    }
    top += rows;
  }

  const glints = ['182,210,255','226,235,255','255,216,173'].map(rgb => [
    prepareGlint(rgb, false), prepareGlint(rgb, true)
  ]);
  return { fragments, lastRelease, glints };
}

function fitCanvas() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const scale = Math.min(window.devicePixelRatio || 1, compact.matches ? 1.65 : 2);
  if (!view || view.width !== width || view.height !== height || view.scale !== scale) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    view = { width, height, scale };
  }
}

function createGalaxy(width, height) {
  const galaxy = document.createElement('canvas');
  galaxy.width = width;
  galaxy.height = height;
  const paint = galaxy.getContext('2d');

  const dust = document.createElement('canvas');
  const dustScale = Math.min(1, 465 / Math.max(galaxy.width, galaxy.height));
  dust.width = Math.max(1, Math.round(galaxy.width * dustScale));
  dust.height = Math.max(1, Math.round(galaxy.height * dustScale));
  const dustPaint = dust.getContext('2d');
  const fog = dustPaint.createImageData(dust.width, dust.height);
  const { data } = fog;

  function hash(x, y, seed) {
    let value = Math.imul(x ^ seed, 374761393) + Math.imul(y, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  }

  function noise(x, y, seed) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    let tx = x - x0;
    let ty = y - y0;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const left = hash(x0, y0, seed);
    const next = hash(x0, y0 + 1, seed);
    const top = left + (hash(x0 + 1, y0, seed) - left) * tx;
    const bottom = next + (hash(x0 + 1, y0 + 1, seed) - next) * tx;
    return top + (bottom - top) * ty;
  }

  function fractal(x, y, seed) {
    return noise(x, y, seed) * .52 +
      noise(x * 2.11 + 12.6, y * 2.07 + 8.3, seed + 1) * .26 +
      noise(x * 4.29 - 8.3, y * 4.13 + 19.1, seed + 2) * .145 +
      noise(x * 8.73 + 34.2, y * 8.37 - 5.2, seed + 3) * .075;
  }

  function ridge(x) {
    return .81 - .59 * x + Math.sin(x * 7.7 - .9) * .037 +
      Math.sin(x * 18.4 + .4) * .016 + (noise(x * 9.5, 1.7, 85) - .5) * .027;
  }

  function falloff(distance, breadth) {
    const unit = distance / breadth;
    return Math.exp(-unit * unit);
  }

  for (let x = 0; x < dust.width; x += 1) {
    const u = (x + .5) / dust.width;
    const center = ridge(u);
    const widthNoise = noise(u * 7 - 2, 5.29, 68);
    const breadth = .139 + widthNoise * .093;
    const pulse = .80 + .33 * noise(u * 4.7, 6.1, 41);
    const branch = -.065 - .046 * Math.sin(u * 10.1 + .3);
    const section = .33 + noise(u * 5.5 + 9.1, 2.1, 72) * .80;
    for (let y = 0; y < dust.height; y += 1) {
      const v = (y + .5) / dust.height;
      const index = (x + y * dust.width) * 4;
      data[index + 3] = 255;
      const delta = v - center;
      if (Math.abs(delta) > .40) continue;

      const warp = (noise(10.2 * u, v * 9.6, 20) - .5) * .097 +
        (noise(33.3 * u + 2.1, v * 23, 21) - .5) * .025;
      const across = delta + warp;
      const envelope = falloff(across, breadth);
      const core = falloff(across - .019, breadth * .53);
      const fork = falloff(across - branch, .044 + widthNoise * .018) * section;
      const torn = fractal(u * 11.8 + v * 2.7, (across * .64 + v * .36) * 19.7 + 7.4, 291);
      const grains = fractal(u * 31.7 - v * 4, (across * .79 + v * .21) * 49.1 - 3.6, 772);
      const plume = Math.max(0, torn - .23);
      const diffuse = falloff(delta + .039, breadth * 1.24);
      const gas = envelope * (5 + 81 * plume ** 1.47) +
        core * (2 + 77 * plume ** 1.68) + fork * 49 * plume ** 1.49 +
        diffuse * 23 * Math.max(0, (torn + grains) * .5 - .27);

      const gapWarp = (noise(u * 15.1 - 7, v * 7.6, 126) - .5) * .060;
      const valley = easeNoise(noise(u * 24.9 + v, across * 38.2, 127));
      const channel = falloff(across - .012 - gapWarp, .010 + valley * .026);
      const brokenVeil = falloff(across + .053 + gapWarp * .67, .014) * Math.max(0, (grains - .40) * 1.45);
      const absorption = (1 - channel * valley * .81) * (1 - brokenVeil);
      const detail = 3.2 * (hash(x, y, 1002) - .5) * envelope +
        19 * Math.max(0, grains - .45) * envelope;
      const luminance = Math.max(0, (gas * absorption * pulse + detail) * 1.20 - 3.0);
      data[index] = luminance * .82;
      data[index + 1] = luminance * .91;
      data[index + 2] = luminance;
    }
  }

  function easeNoise(value) {
    const unit = Math.max(0, Math.min(1, (value - .24) / .57));
    return unit * unit * (3 - 2 * unit);
  }

  dustPaint.putImageData(fog, 0, 0);
  dust.className = 'milky-way';
  galaxy.className = 'distant-sky';

  let state = 0x13404c23;
  function random() {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  }

  const baseCount = Math.round(Math.max(320, Math.min(1250, galaxy.width * galaxy.height / 950)));
  const clusterCount = Math.round(baseCount * 5.2);
  const bins = [[], [], [], [], [], []];
  for (let index = 0; index < baseCount + clusterCount; index += 1) {
    const u = random();
    let v = random();
    const inBand = index >= baseCount;
    if (inBand) {
      const lane = (random() + random() + random() - 1.5) * .23;
      v = ridge(u) + lane + (noise(u * 18, lane * 27 + 6, 686) - .5) * .05;
      if (v < 0 || v > 1 || random() < .18 * (1 - falloff(lane, .11))) continue;
    }
    const prominence = random() ** (inBand ? 2.8 : 3.8);
    const bin = Math.min(bins.length - 1, Math.floor(prominence * bins.length));
    const radius = (.17 + .64 * prominence) * Math.max(.69, Math.min(1.11, Math.max(galaxy.width, galaxy.height) / 1020));
    bins[bin].push([u * galaxy.width, v * galaxy.height, radius]);
  }

  const shades = ['#a4b3ce', '#a7b6ce', '#becbdd', '#cad4e5', '#d2dbe8', '#edf2fa'];
  for (let index = 0; index < bins.length; index += 1) {
    paint.fillStyle = shades[index];
    paint.globalAlpha = .25 + index * .115;
    paint.beginPath();
    for (const [x, y, radius] of bins[index]) {
      paint.moveTo(x + radius, y);
      paint.arc(x, y, radius, 0, 2 * Math.PI);
    }
    paint.fill();
  }
  // Resolve faint, distant stellar clouds at the final canvas resolution, following
  // the luminance of the dust map so the dark lanes stay clear of pinpricks.
  paint.fillStyle = '#d1dff9';
  const flecks = Math.floor(galaxy.width * galaxy.height * .067);
  for (let i = 0; i < flecks; i++) {
    const u = random();
    const v = random();
    const sample = Math.floor(v * dust.height) * dust.width + Math.floor(u * dust.width);
    const energy = data[4 * sample + 2];
    if (energy < 8 || random() * 65 > energy) continue;
    paint.globalAlpha = .06 + .42 * random() ** 2;
    paint.fillRect(u * galaxy.width, v * galaxy.height, .85, .85);
  }
  paint.globalAlpha = 1;
  return { dust, stars: galaxy };
}

// The dust is always present. Only the transparent star layer follows the logo's dissolve.
function prepareSky() {
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  if (!width || !height) return;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, compact.matches ? 1.65 : 2,
    1800 / Math.max(width, height), Math.sqrt(1900000 / (width * height)));
  const w = Math.max(1, Math.round(width * pixelRatio));
  const h = Math.max(1, Math.round(height * pixelRatio));
  if (skyLayer && Math.abs(skyLayer.width - w) < 70 && Math.abs(skyLayer.height - h) < 70) return;
  const { dust, stars } = createGalaxy(w, h);
  if (skyLayer) stars.style.opacity = skyLayer.style.opacity;
  galaxyBackdrop.replaceChildren(dust, stars);
  skyLayer = stars;
}

function positionSky(progress, travel) {
  if (!skyLayer) return;
  const offset = travel - .5;
  skyLayer.style.opacity = String(easeBetween(progress, .18, .99));
  galaxyBackdrop.style.transform = 'translate3d(' + (offset * 6) + '%, ' + (-offset * 13) + '%, 0)';
}

function drawLanded(progress, placement) {
  if (progress >= artwork.lastRelease) return;

  const left = -placement.width / 2;
  const top = -placement.height / 2;
  context.save();
  context.translate(placement.x, placement.y);
  context.rotate(placement.angle);
  context.drawImage(mark, left, top, placement.width, placement.height);

  if (progress > 0) {
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = '#000';
    context.beginPath();
    for (const fragment of artwork.fragments) {
      if (progress <= fragment.release) continue;
      context.rect(
        left + fragment.left * placement.width,
        top + fragment.top * placement.height,
        fragment.width * placement.width,
        fragment.height * placement.height,
      );
    }
    context.fill();
  }
  context.restore();
}

// A very small white core and broad, dim, tinted wings. Only the brightest stars diffract.
function prepareGlint(rgb, diffraction) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 96;
  const paint = sprite.getContext('2d');
  const halo = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
  halo.addColorStop(0, '#fff');
  halo.addColorStop(.048, '#fffffff5');
  halo.addColorStop(.105, 'rgba(' + rgb + ',.63)');
  halo.addColorStop(.2, 'rgba(' + rgb + ',.21)');
  halo.addColorStop(.46, 'rgba(' + rgb + ',.053)');
  halo.addColorStop(1, 'rgba(' + rgb + ',0)');
  paint.fillStyle = halo;
  paint.fillRect(0, 0, 96, 96);
  if (diffraction) {
    paint.translate(48, 48);
    paint.rotate(-.16);
    const spike = paint.createLinearGradient(-40, 0, 40, 0);
    spike.addColorStop(0, 'rgba(' + rgb + ',0)');
    spike.addColorStop(.5, 'rgba(' + rgb + ',.78)');
    spike.addColorStop(1, 'rgba(' + rgb + ',0)');
    paint.fillStyle = spike;
    for (let i = 0; i < 2; i++) {
      paint.fillRect(-40, -1.05, 80, 2.1);
      paint.rotate(Math.PI / 2);
    }
  }
  return sprite;
}

function drawHeroFlight(placement, progress, pulsing) {
  const { width, height } = view;
  const size = Math.min(width, height);
  const cos = Math.cos(placement.angle);
  const sin = Math.sin(placement.angle);
  const scattering = easeBetween(progress, 0, .22) * (1 - easeBetween(progress, .23, .95));
  const solid = pulsing
    ? 1 - easeBetween(progress, .015, .18) * (1 - easeBetween(progress, .58, .98))
    : easeBetween(progress, .68, .99);
  const light = (1 - solid) * easeBetween(progress, 0, pulsing ? .06 : .14);
  const whiteBands = opacityLevels.map(() => []);
  const amberBands = opacityLevels.map(() => []);
  const trails = [];

  context.save();
  for (const fragment of artwork.fragments) {
    if (compact.matches && fragment.rank > .77) continue;

    const localX = (fragment.x - .5) * placement.width;
    const localY = (fragment.y - .5) * placement.height;
    const homeX = placement.x + localX * cos - localY * sin;
    const homeY = placement.y + localX * sin + localY * cos;
    const delay = fragment.x * .14 + fragment.rank * .12;
    const flight = pulsing ? scattering : 1 - easeBetween(progress, delay, .70 + delay);
    const turn = fragment.phase + flight * (pulsing ? 4.8 : 3.2);
    const reach = size * (pulsing ? .29 : .45) * mix(.18, 1, fragment.rank) * flight;
    const offsetX = Math.cos(turn) * reach + (pulsing ? 0 : width * .10 * flight);
    const offsetY = Math.sin(turn) * reach * 1.16 + (pulsing ? 0 : height * .12 * flight);
    const x = homeX + offsetX;
    const y = homeY + offsetY;
    const brightness = light * mix(.33, .95, fragment.rank) * mix(1, .61, flight);
    if (brightness < .048 || x < -5 || x > width + 5 || y < -5 || y > height + 5) continue;

    const radius = mix(.77, 2.25, 1 - flight) * mix(.66, 1.26, fragment.rank);
    const band = Math.max(0, opacityLevels.findIndex((level) => level >= brightness));
    const amber = fragment.orange || (fragment.highlight && flight > .37 && pulsing);
    (amber ? amberBands : whiteBands)[band].push({ x, y, radius, round: true });

    if (fragment.magnitude > .965 && flight > .27) {
      trails.push({
        x, y,
        tailX: x + offsetY * .14 + offsetX * .09,
        tailY: y - offsetX * .14 + offsetY * .09,
      });
    }
  }

  if (trails.length) {
    context.globalAlpha = light * .57;
    context.strokeStyle = '#ffe4d5';
    context.lineWidth = .85;
    context.lineCap = 'round';
    context.beginPath();
    for (const { x, y, tailX, tailY } of trails) {
      context.moveTo(x, y);
      context.lineTo(tailX, tailY);
    }
    context.stroke();
  }

  paintParticleBands(whiteBands, '#fff');
  paintParticleBands(amberBands, '#ff8b50');

  if (solid > 0) {
    context.globalAlpha = solid;
    drawLanded(0, placement);
  }
  context.restore();
}

function paintParticleBands(bands, color) {
  context.fillStyle = color;
  bands.forEach((pieces, band) => {
    if (!pieces.length) return;
    context.globalAlpha = opacityLevels[band];
    context.beginPath();
    for (const { x, y, radius, round, turn } of pieces) {
      if (round) {
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, 2 * Math.PI);
        continue;
      }

      const dx = Math.cos(turn) * radius;
      const dy = Math.sin(turn) * radius;
      context.moveTo(x + dx - dy, y + dy + dx);
      context.lineTo(x - dx - dy, y - dy + dx);
      context.lineTo(x - dx + dy, y - dy - dx);
      context.lineTo(x + dx + dy, y + dy - dx);
      context.closePath();
    }
    context.fill();
  });
}

function drawFlying(progress, distance, placement, time, stagePosition) {
  const { width, height } = view;
  const whiteBands = opacityLevels.map(() => []);
  const orangeBands = opacityLevels.map(() => []);
  const glints = [];
  const trails = [];
  const cos = Math.cos(placement.angle);
  const sin = Math.sin(placement.angle);
  const density = Math.min(1, Math.max(420, width * height / 585) / artwork.fragments.length);
  const lensRadius = Math.min(width * .29, 180);
  const lensX = cursor.x - stagePosition.left;
  const lensY = cursor.y - stagePosition.top;
  const speed = scrollMotion / 70;
  const speedGlow = Math.min(1, Math.abs(speed));
  const wrap = (position, size) => ((position % size) + size) % size;

  for (const fragment of artwork.fragments) {
    if (progress <= fragment.release) continue;

    const flight = easeBetween(progress, fragment.release, 1);
    const depth = mix(.42, 1.10, fragment.magnitude);
    const wave = fragment.phase + distance * fragment.frequency;
    const skyX = wrap(fragment.skyX * width + distance * fragment.vx * depth + Math.sin(wave) * fragment.sway, width);
    const skyY = wrap(fragment.skyY * height + distance * fragment.vy * depth + Math.cos(wave * .83) * fragment.sway, height);
    const edgeFade = Math.min(1, skyX / 34, (width - skyX) / 34, skyY / 29, (height - skyY) / 29);
    const scintillation = time * fragment.twinkle;
    const pulse = .5 + .31 * Math.sin(fragment.phase + scintillation)
      + .13 * Math.sin(fragment.phase * 4 + scintillation * 2.15)
      + .06 * Math.sin(scintillation * 4.81 - fragment.phase);
    const starVisibility = fragment.rank < density ? 1 : 1 - easeBetween(flight, .58, .92);
    const starlight = fragment.brightness * (.66 + .47 * pulse);
    const brightness = mix(1, starlight, flight) * mix(1, edgeFade, flight) * starVisibility;
    if (brightness < .045) continue;

    const localX = (fragment.x - .5) * placement.width;
    const localY = (fragment.y - .5) * placement.height;
    const drift = Math.sin(Math.PI * flight);
    let x = mix(placement.x + localX * cos - localY * sin, skyX, flight) + fragment.arcX * drift * (1 + speedGlow * .55);
    let y = mix(placement.y + localX * sin + localY * cos, skyY, flight) + fragment.arcY * drift * (1 + speedGlow * .55);
    if (cursor.influence > .01 && flight > .25) {
      const dx = x - lensX;
      const dy = y - lensY;
      const separation = Math.hypot(dx, dy);
      if (separation < lensRadius) {
        const push = (1 - separation / lensRadius) ** 2 * 15 * cursor.influence * flight / Math.max(separation, 12);
        x += (dx - dy * .45) * push;
        y += (dy + dx * .45) * push;
      }
    }
    const chipRadius = Math.max(.55, Math.sqrt(fragment.coverage * fragment.width * placement.width * fragment.height * placement.height) * .50);
    const radius = mix(chipRadius, fragment.radius * (fragment.highlight ? mix(.88, 1.18, pulse) : 1), flight);
    const band = Math.max(0, opacityLevels.findIndex((level) => level >= Math.min(1, brightness)));
    const bands = fragment.orange && flight < .74 ? orangeBands : whiteBands;
    bands[band].push({ x, y, radius, round: flight > .37, turn: placement.angle + fragment.phase * drift });

    if (fragment.highlight && flight > .48 && speedGlow > .10) {
      const length = speed * depth * mix(.8, .36, flight);
      trails.push({
        x, y,
        tailX: x - (fragment.vx * 52 + (x - placement.x) / width * 19) * length,
        tailY: y - (fragment.vy * 64 + (y - placement.y) / height * 23) * length,
      });
    }
    if (fragment.magnitude > .74 && flight > .55) {
      const energy = ((fragment.magnitude - .74) / .26) ** 3;
      const hue = fragment.phase < 2.55 ? 0 : fragment.phase > 5.18 ? 2 : 1;
      const power = (.42 + .79 * pulse) * brightness * easeBetween(flight, .55, .97);
      const size = (7 + energy * 23) * (.87 + .26 * pulse) * (compact.matches ? .82 : 1);
      const sprite = artwork.glints[hue][Number(fragment.magnitude > .992)];
      glints.push({ x, y, size, power, sprite });
    }
  }

  context.save();
  if (trails.length) {
    context.globalAlpha = speedGlow * .24;
    context.strokeStyle = '#ffe5d4';
    context.lineWidth = .85;
    context.lineCap = 'round';
    context.beginPath();
    for (const { x, y, tailX, tailY } of trails) {
      context.moveTo(tailX, tailY);
      context.lineTo(x, y);
    }
    context.stroke();
  }
  paintParticleBands(whiteBands, '#fff');
  paintParticleBands(orangeBands, '#fe8951');
  context.globalCompositeOperation = 'lighter';
  for (const { x, y, size, power, sprite } of glints) {
    if (power <= .045) continue;
    context.globalAlpha = Math.min(1, power);
    context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }
  context.restore();
}

function renderMark(time = 0) {
  frame = 0;
  if (!artwork || reducedMotion.matches) {
    positionSky(0, .5);
    stage.classList.remove('is-rendered');
    main.classList.remove('has-mark-motion', 'has-final-mark');
    lastDistance = undefined;
    lastTime = 0;
    scrollMotion = 0;
    cursor.influence = 0;
    stopHeroFlight();
    return;
  }

  stage.classList.add('is-rendered');
  main.classList.add('has-mark-motion');
  fitCanvas();
  const { width, height, scale } = view;
  if (!width || !height) return;
  const scroller = document.scrollingElement;
  const distance = Math.max(0, scroller.scrollTop);
  const viewportHeight = scroller.clientHeight;
  if (heroPulse) heroPulse.disabled = distance > heroMotionLimit(viewportHeight);
  if (distance > heroMotionLimit(viewportHeight) || document.hidden) stopHeroFlight();
  if (entrancePending) {
    entrancePending = false;
    if (distance < 28) entranceStart = time;
  }

  const elapsed = Math.max(8, time - lastTime);
  const velocity = lastDistance === undefined ? 0 : (distance - lastDistance) * 40 / elapsed;
  const movement = Math.max(-100, Math.min(100, velocity));
  scrollMotion = mix(scrollMotion, movement, 1 - Math.exp(-elapsed / (movement ? 30 : 105)));
  lastTime = time;
  lastDistance = distance;

  const followsPointer = !!pointer && finePointer.matches;
  if (followsPointer) {
    const tracking = cursor.influence > .01 ? 1 - Math.exp(-elapsed / 75) : 1;
    cursor.x = mix(cursor.x, pointer.x, tracking);
    cursor.y = mix(cursor.y, pointer.y, tracking);
  }
  cursor.influence = mix(cursor.influence, Number(followsPointer), 1 - Math.exp(-elapsed / 95));

  const introHeight = intro.offsetHeight;
  const scrollEnd = scroller.scrollHeight - viewportHeight;
  const finaleTop = finale.getBoundingClientRect().top + distance;
  const assembly = easeBetween(distance, finaleTop - viewportHeight * .74, scrollEnd - viewportHeight * .019);
  main.classList.toggle('has-final-mark', assembly === 1);

  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  if (assembly === 1) {
    positionSky(0, 1);
    return;
  }

  const target = finaleMark.getBoundingClientRect();
  const stagePosition = stage.getBoundingClientRect();
  const galleryTravel = easeBetween(distance, introHeight * .38, finaleTop - viewportHeight * .6);
  const dissolve = easeBetween(distance, introHeight - viewportHeight * .90, introHeight - viewportHeight * .39);
  const progress = dissolve * (1 - assembly);
  positionSky(progress, galleryTravel);
  const drop = Math.min(distance, introHeight * .45) * (compact.matches ? .31 : .51);
  const follow = cursor.influence * (1 - easeBetween(progress, .08, .54));
  const biasX = ((cursor.x - stagePosition.left) / width - .5) * follow;
  const biasY = (cursor.y / viewportHeight - .5) * follow;
  const x = mix(mark.offsetLeft + biasX * 33, width * .50, galleryTravel);
  const y = mix(mark.offsetTop + drop + biasY * 26, viewportHeight * .58, galleryTravel);
  const placement = {
    x: mix(x, target.left + target.width / 2 - stagePosition.left, assembly),
    y: mix(y, target.top + target.height / 2 - stagePosition.top, assembly),
    angle: mix(-Math.PI / 2 + biasX * .08, 0, assembly),
    width: mix(mark.offsetWidth, target.width, assembly),
    height: mix(mark.offsetHeight, target.height, assembly),
  };

  const heroTime = pulseStart ?? entranceStart;
  if (heroTime !== undefined) {
    const pulsing = pulseStart !== undefined;
    const heroProgress = Math.max(0, time - heroTime) / (pulsing ? 960 : 1150);
    if (heroProgress < 1) {
      drawHeroFlight(placement, heroProgress, pulsing);
      scheduleRender();
      return;
    }
    stopHeroFlight();
  }

  drawLanded(progress, placement);
  if (progress > 0) drawFlying(progress, distance, placement, time, stagePosition);

  const cursorSettling = Math.abs(Number(followsPointer) - cursor.influence) > .012 ||
    (followsPointer && Math.abs(cursor.x - pointer.x) + Math.abs(cursor.y - pointer.y) > 1);
  if ((progress > 0 || cursorSettling || Math.abs(scrollMotion) > 6) && !twinkleTimer && !document.hidden) {
    twinkleTimer = window.setTimeout(() => {
      twinkleTimer = 0;
      scheduleRender();
    }, cursorSettling || Math.abs(scrollMotion) > 6 ? 16 : 43);
  }
}

function scheduleRender() {
  if (!frame) frame = requestAnimationFrame(renderMark);
}

function heroMotionLimit(viewportHeight) {
  return Math.min(112, viewportHeight * .15);
}

function stopHeroFlight() {
  entrancePending = false;
  entranceStart = undefined;
  pulseStart = undefined;
}

function stopFollowingPointer() {
  pointer = undefined;
  scheduleRender();
}

if (context) {
  prepareSky();
  window.addEventListener('resize', () => {
    clearTimeout(skyRequest);
    skyRequest = setTimeout(prepareSky, 200);
  });
  mark.decode().then(() => {
    artwork = prepareArtwork();
    window.addEventListener('scroll', scheduleRender, { passive: true });
    window.addEventListener('resize', scheduleRender);
    if ('ResizeObserver' in window) new ResizeObserver(scheduleRender).observe(intro);
    window.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reducedMotion.matches || !finePointer.matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      scheduleRender();
    }, { passive: true });
    window.addEventListener('pointerout', (event) => {
      if (!event.relatedTarget) stopFollowingPointer();
    }, { passive: true });
    window.addEventListener('blur', stopFollowingPointer);
    heroPulse?.addEventListener('click', () => {
      const scroller = document.scrollingElement;
      if (reducedMotion.matches || pulseStart !== undefined || document.hidden ||
          scroller.scrollTop > heroMotionLimit(scroller.clientHeight)) return;
      stopHeroFlight();
      pulseStart = performance.now();
      scheduleRender();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopHeroFlight();
      scheduleRender();
    });
    reducedMotion.addEventListener('change', scheduleRender);
    scheduleRender();
  }).catch(() => {
    // Keep the original mark visible if the artwork cannot be read.
  });
}
