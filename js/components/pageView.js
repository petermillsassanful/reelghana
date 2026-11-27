import { FEEDS } from '../config.js';
import { state } from '../state.js';
import {
  byId, errorText, feed, live, messageBox, skeletons, uniqueNew
} from '../helpers.js';
import { fetchFromTMDB, getPage } from '../api.js';
import { renderCard } from './carousel.js';

const PAGE_DEFINITIONS = Object.freeze({
  movies: {
    defaultKey: 'popular',
    choices: [
      ['popular', 'Fan Favourites'],
      ['cinema', 'Now Showing'],
      ['upcoming', 'Coming Soon']
    ]
  },
  tv: {
    defaultKey: 'tv',
    choices: [
      ['tv', 'Popular Series'],
      ['trendingtv', 'Trending Today']
    ]
  },
  trending: {
    defaultKey: 'trending',
    choices: [
      ['trending', 'Movies'],
      ['trendingtv', 'TV Shows']
    ]
  },
  'top-rated': {
    defaultKey: 'rated',
    choices: []
  }
});

let pageView = null;

export async function preloadGenreNames() {
  if (!live()) return;
  try {
    const data = await fetchFromTMDB('/genre/movie/list');
    if (Array.isArray(data?.genres)) {
      const valid = data.genres.filter(g => Number.isSafeInteger(g.id) && g.id > 0 && g.name);
      state.movieGenres = valid;
      state.genreNames = new Map(valid.map(g => [g.id, g.name]));
    }
  } catch {
    // Fallback genre names already loaded in state
  }
}

export async function loadStandalonePageGrid() {
  const view = pageView;
  const grid = byId('page-grid'), status = byId('page-status'), more = byId('page-load-more');
  if (!view || !grid || view.busy || view.page >= view.total) return;
  view.busy = true;
  grid.setAttribute('aria-busy', 'true');
  if (more) more.disabled = true;
  if (status) status.replaceChildren();
  try {
    const result = await getPage(view.definition, view.page + 1);
    if (view !== pageView) return;
    if (!view.page) grid.replaceChildren();
    const items = uniqueNew(result.items, view.seen);
    grid.insertAdjacentHTML('beforeend', items.map(renderCard).join(''));
    view.page++;
    view.total = result.total;
    if (!view.seen.size && status) {
      status.innerHTML = messageBox(live() ? 'No titles in this collection yet.' : 'No titles found in offline mode.');
    }
    if (more) more.hidden = view.page >= view.total;
  } catch (err) {
    if (view !== pageView) return;
    if (!view.page) grid.replaceChildren();
    if (more) more.hidden = true;
    if (status) status.innerHTML = messageBox(errorText(err), 'page-grid');
  } finally {
    view.busy = false;
    if (view === pageView) {
      grid.setAttribute('aria-busy', 'false');
      if (more) more.disabled = false;
    }
  }
}

export function renderStandalonePage(pageKey, feedKey = null) {
  const cfg = PAGE_DEFINITIONS[pageKey];
  const grid = byId('page-grid');
  if (!cfg || !grid) return;

  const chosenKey = feedKey && Object.hasOwn(FEEDS, feedKey) ? feedKey : cfg.defaultKey;
  pageView = {
    pageKey,
    definition: feed(chosenKey),
    page: 0,
    total: 1,
    seen: new Set(),
    busy: false
  };

  const tabs = byId('page-tabs');
  if (tabs) {
    tabs.innerHTML = (cfg.choices || [])
      .map(([k, label]) => `<button type="button" data-page-feed="${k}" aria-pressed="${k === chosenKey}">${label}</button>`)
      .join('');
    tabs.hidden = !cfg.choices?.length;
  }

  grid.innerHTML = skeletons(10);
  byId('page-status')?.replaceChildren();
  const more = byId('page-load-more');
  if (more) more.hidden = true;

  void preloadGenreNames();
  void loadStandalonePageGrid();
}

export function updateAboutStatus() {
  const el = byId('about-status-note');
  if (!el) return;
  el.innerHTML = `${live() ? 'Connected to live cinema catalogue.' : 'Running in offline demo mode.'} <button class="text-btn" type="button" data-connect>${live() ? 'Update API key' : 'Connect live data'}</button>`;
}

export function bindPageViewEvents() {
  byId('page-load-more')?.addEventListener('click', () => loadStandalonePageGrid());
  byId('page-tabs')?.addEventListener('click', e => {
    const tab = e.target.closest('[data-page-feed]');
    if (!tab || !pageView || pageView.definition.key === tab.dataset.pageFeed) return;
    renderStandalonePage(pageView.pageKey, tab.dataset.pageFeed);
    byId('page-tabs')?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });
}

export function retryStandalonePage() {
  if (pageView) void loadStandalonePageGrid();
}

