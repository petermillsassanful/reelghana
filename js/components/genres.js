import { ARCHIVE_GENRES, GENRE_PALETTE } from '../config.js';
import { state } from '../state.js';
import {
  byId, errorText, escapeHTML, genreFeed, icon, live, makeError,
  messageBox, reducedMotion, tagsFor
} from '../helpers.js';
import { fetchFromTMDB } from '../api.js';
import { loadRow, renderCarousel } from './carousel.js';

export function drawGenres() {
  byId('genre-grid').innerHTML = state.movieGenres.map(({ id, name }, index) => {
    const pal = GENRE_PALETTE.find(([k]) => k === id) || GENRE_PALETTE[index % GENRE_PALETTE.length];
    return `<button class="genre-card" data-genre="${id}" aria-controls="genre-result"
      aria-pressed="${id === state.selectedGenre}"
      style="--genre-a:${pal[2]};--genre-b:${pal[3]}">
      <span>${escapeHTML(name)}</span>${icon('arrow')}
    </button>`;
  }).join('');
  byId('genre-grid').setAttribute('aria-busy', 'false');
}

export async function loadGenres() {
  const version = state.sourceVersion, grid = byId('genre-grid');
  grid.setAttribute('aria-busy', 'true');
  grid.innerHTML = '<div class="skeleton-tile" aria-hidden="true"></div>'.repeat(8);
  try {
    const data = live() ? await fetchFromTMDB('/genre/movie/list') : { genres: ARCHIVE_GENRES };
    if (version !== state.sourceVersion) return;
    if (!Array.isArray(data.genres)) throw makeError('Could not load genres.');
    state.movieGenres = data.genres.filter(g => Number.isSafeInteger(g.id) && g.id > 0 && g.name);
    state.genreNames = new Map(state.movieGenres.map(g => [g.id, g.name]));
    drawGenres();
    if (!state.movieGenres.length) grid.innerHTML = messageBox('No genres available.', 'genres');
    if (state.hero.slides.length) byId('hero-tags').innerHTML = tagsFor(state.hero.slides[state.hero.index]);
  } catch (err) {
    if (version === state.sourceVersion) {
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = messageBox(errorText(err), 'genres');
    }
  }
}

export function selectGenre(id) {
  state.selectedGenre = id;
  for (const btn of byId('genre-grid').querySelectorAll('[data-genre]')) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.genre) === id));
  }
  const host = byId('genre-result'), prev = host.firstElementChild;
  if (prev) state.carouselRows.delete(prev);
  host.replaceChildren();
  const row = renderCarousel(genreFeed(id), host);
  loadRow(row);
  row.section.tabIndex = -1;
  row.section.focus({ preventScroll: true });
  row.section.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
}

