import { state } from '../state.js';
import { ARCHIVE_FEATURES } from '../archive.js';
import {
  byId, errorText, escapeHTML, feed, icon, imageURL, imgTag,
  keyOf, live, makeError, metadata, normalise, reducedMotion, tagsFor, titleOf
} from '../helpers.js';
import { getDetails, getPage } from '../api.js';

export function scheduleRotation() {
  const { hero } = state;
  window.clearTimeout(hero.timer);
  const btn = byId('play-state');
  if (!btn) return;
  btn.innerHTML = icon(hero.paused ? 'play' : 'pause');
  btn.setAttribute('aria-label', hero.paused ? 'Play slideshow' : 'Pause slideshow');
  if (
    hero.paused ||
    hero.focusPause ||
    !hero.inView ||
    document.hidden ||
    document.querySelector('dialog[open]') ||
    byId('site-head').matches('.menu-open,.search-open') ||
    hero.slides.length < 2
  ) {
    return;
  }
  hero.timer = window.setTimeout(() => showSlide((hero.index + 1) % hero.slides.length), 7000);
}

function changeArtwork(movie, token) {
  const { hero } = state;
  const layers = [...document.querySelectorAll('.hero-layer')];
  const dest = (hero.layer + 1) % 2;
  const photo = new Image();
  photo.alt = '';
  photo.decoding = 'async';
  photo.fetchPriority = 'high';
  const backdrop = imageURL(movie.backdrop_path, 'original');
  const poster = imageURL(movie.poster_path);

  function clearArt() {
    if (hero.version !== token) return;
    layers.forEach(l => l.classList.remove('is-on'));
    hero.layer = -1;
  }

  photo.onload = () => {
    if (hero.version !== token) return;
    const layer = layers[dest];
    layer.replaceChildren(photo);
    layer.classList.add('is-on');
    layers[1 - dest].classList.remove('is-on');
    hero.layer = dest;
  };
  photo.onerror = () => {
    if (hero.version !== token) return;
    if (poster && photo.src !== poster) {
      photo.src = poster;
      return;
    }
    clearArt();
  };

  if (backdrop || poster) photo.src = backdrop || poster;
  else clearArt();
}

export function showSlide(index) {
  const { hero } = state;
  const movie = hero.slides[index];
  if (!movie) return;
  hero.index = index;
  const token = ++hero.version;
  changeArtwork(movie, token);
  const title = titleOf(movie), heading = byId('hero-title');
  const split = /^([^:]{2,32}):\s+(.+)$/.exec(title);
  heading.innerHTML = split
    ? `${escapeHTML(split[1])}<span class="sr-only">: </span><span class="subtitle">${escapeHTML(split[2])}</span>`
    : escapeHTML(title);
  heading.classList.toggle('long-title', title.length > 32);
  byId('hero-label').textContent = live() ? 'Trending today' : 'Featured film';
  byId('hero-tags').innerHTML = tagsFor(movie);
  byId('hero-meta').innerHTML = metadata(movie);
  byId('hero-overview').removeAttribute('role');
  byId('hero-overview').textContent = movie.overview || '';
  byId('hero-actions').hidden = false;
  byId('hero-rail').hidden = hero.slides.length < 2;
  byId('slider-count').innerHTML = `<b>${String(index + 1).padStart(2, '0')}</b> / ${String(hero.slides.length).padStart(2, '0')}`;
  byId('hero-dots').querySelectorAll('button').forEach((dot, n) => dot.setAttribute('aria-current', String(index === n)));

  const next = hero.slides[(index + 1) % hero.slides.length];
  byId('next-title').textContent = titleOf(next);
  byId('next-image').innerHTML = next.backdrop_path
    ? imgTag(next.backdrop_path, 'w300', false)
    : imgTag(next.poster_path, 'w92', false);
  byId('next-film').setAttribute('aria-label', `Next featured film, ${titleOf(next)}`);
  scheduleRotation();

  getDetails(movie.media_type, movie.id).then(detail => {
    if (token !== hero.version) return;
    byId('hero-meta').innerHTML = metadata(detail);
    if (detail.genres?.length) byId('hero-tags').innerHTML = tagsFor(detail);
  }).catch(() => { });
}

export function renderHero(movies) {
  const { hero } = state;
  hero.slides = movies.slice(0, 5);
  if (!hero.slides.length) throw makeError('No featured movies found right now.');
  byId('hero-copy').hidden = false;
  byId('hero-error').hidden = true;
  byId('hero-dots').innerHTML = hero.slides
    .map((m, i) => `<button class="dot" data-slide="${i}" aria-label="Show ${escapeHTML(titleOf(m))}"></button>`)
    .join('');
  showSlide(0);
}

export async function loadHero() {
  const version = state.sourceVersion;
  const { hero } = state;
  try {
    const items = live()
      ? (await getPage(feed('trending'))).items
      : ARCHIVE_FEATURES.map(id => normalise(state.archiveIndex.get(keyOf('movie', id)), 'movie')).filter(Boolean);
    if (version === state.sourceVersion) renderHero(items);
  } catch (err) {
    if (version !== state.sourceVersion) return;
    hero.slides = [];
    hero.version++;
    window.clearTimeout(hero.timer);
    byId('hero-copy').hidden = true;
    byId('hero-rail').hidden = true;
    const host = byId('hero-error');
    host.hidden = false;
    host.innerHTML = `<p>${escapeHTML(errorText(err))}</p><button class="text-btn" data-retry="hero">Try again</button> <button class="text-btn" data-connect>Connect Live Data</button>`;
  }
}

