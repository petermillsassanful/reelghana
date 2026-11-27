import { FEEDS } from '../config.js';
import { state } from '../state.js';
import {
  byId, errorText, feed, genreFeed, live, messageBox,
  reducedMotion, skeletons, uniqueNew
} from '../helpers.js';
import { getPage } from '../api.js';
import { loadRow, renderCard } from './carousel.js';
import { closeSearch, setMenu } from './search.js';
import { dismiss, present } from './modals.js';

const SECTION_SHELVES = Object.freeze({
  movies: 'shelf-popular',
  tv: 'shelf-tv',
  trending: 'shelf-trending',
  'top-rated': 'shelf-rated'
});

export function sectionRouteFor(hash) {
  return Object.hasOwn(SECTION_SHELVES, hash) ? hash : null;
}

export function routeDefinition(hash) {
  const shelf = /^shelf\/([a-z]+)$/.exec(hash);
  if (shelf && Object.hasOwn(FEEDS, shelf[1])) {
    const def = feed(shelf[1]);
    const nav = { trending: 'trending', rated: 'top-rated', trendingtv: 'tv', tv: 'tv' }[def.key] || 'movies';
    return { title: def.title, definition: def, nav };
  }
  const genre = /^genre\/([1-9]\d{0,7})$/.exec(hash);
  if (genre) {
    const def = genreFeed(Number(genre[1]));
    return { title: def.title, definition: def, nav: 'movies' };
  }
  return null;
}

export function syncNavLens(hoverEl = null) {
  const nav = byId('main-nav'), lens = byId('nav-lens');
  if (!nav || !lens) return;
  const target = hoverEl || nav.querySelector('a[aria-current="page"]');
  if (!target || !target.offsetWidth) {
    lens.classList.remove('is-ready');
    return;
  }
  lens.style.width = `${target.offsetWidth}px`;
  lens.style.transform = `translate3d(${target.offsetLeft}px, 0, 0)`;
  lens.classList.add('is-ready');
}

export function setCurrentNav(nav, remember = true) {
  if (remember) state.activeNav = nav;
  for (const link of byId('main-nav').querySelectorAll('a')) {
    const linkName = link.dataset.nav || link.hash.slice(1);
    if (linkName === nav) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  syncNavLens();
}

export async function loadCollectionPage() {
  const view = state.collection;
  if (!view || view.busy || view.page >= view.total) return;
  view.busy = true;
  const grid = byId('browse-grid'), status = byId('browse-status'), more = byId('load-more');
  grid.setAttribute('aria-busy', 'true');
  more.disabled = true;
  status.replaceChildren();
  try {
    const result = await getPage(view.definition, view.page + 1);
    if (view !== state.collection) return;
    if (!view.page) grid.replaceChildren();
    const items = uniqueNew(result.items, view.seen);
    grid.insertAdjacentHTML('beforeend', items.map(renderCard).join(''));
    view.page++;
    view.total = result.total;
    if (!view.seen.size) status.innerHTML = messageBox(live() ? 'No titles in this collection yet.' : 'No titles in the archive.');
    more.hidden = view.page >= view.total;
  } catch (err) {
    if (view !== state.collection) return;
    if (!view.page) grid.replaceChildren();
    more.hidden = true;
    status.innerHTML = messageBox(errorText(err), 'collection');
  } finally {
    view.busy = false;
    if (view === state.collection) {
      grid.setAttribute('aria-busy', 'false');
      more.disabled = false;
    }
  }
}

export function renderCollection(hash, route, chosen = route.definition) {
  state.collection = { hash, route, definition: chosen, page: 0, total: 1, seen: new Set(), busy: false };
  byId('browse-title').textContent = route.title;
  byId('browse-source').textContent = '';
  byId('browse-tabs').innerHTML = (route.choices || [])
    .map(([k, label]) => `<button data-browse-feed="${k}" aria-pressed="${k === chosen.key}">${label}</button>`)
    .join('');
  byId('browse-grid').innerHTML = skeletons(6);
  byId('browse-status').replaceChildren();
  byId('load-more').hidden = true;
  present(byId('browse-dialog'));
  loadCollectionPage();
}

function scrollToSection(hash) {
  const section = byId(SECTION_SHELVES[hash]);
  if (!section) return;
  const row = state.carouselRows.get(section);
  if (row && row.page === 0) void loadRow(row);
  section.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
}

export function applyRoute() {
  const pageType = document.body?.dataset.page || 'home';
  if (pageType !== 'home') {
    setMenu(false);
    closeSearch();
    syncNavLens();
    return;
  }

  const hash = location.hash.slice(1);
  const sectionKey = sectionRouteFor(hash);
  const route = routeDefinition(hash);
  const browseDialog = byId('browse-dialog');
  setMenu(false);
  closeSearch();

  if (sectionKey) {
    if (browseDialog?.open) dismiss(browseDialog);
    setCurrentNav(sectionKey);
    scrollToSection(sectionKey);
    return;
  }

  if (!route) {
    if (browseDialog?.open) dismiss(browseDialog);
    setCurrentNav('home');
    return;
  }

  setCurrentNav(route.nav, false);
  if (browseDialog?.open && state.collection?.hash === hash) return;
  dismiss(byId('trailer-dialog'));
  dismiss(byId('detail-dialog'));
  renderCollection(hash, route);
}

export function goTo(hash) {
  if ((document.body?.dataset.page || 'home') !== 'home') return;
  const key = hash.slice(1);
  if (hash === '#home') {
    dismiss(byId('browse-dialog'));
    if (location.hash !== hash) history.pushState(null, '', hash);
    applyRoute();
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    return;
  }
  if (sectionRouteFor(key)) {
    if (location.hash !== hash) history.pushState(null, '', hash);
    applyRoute();
    return;
  }
  if (!routeDefinition(key)) return;
  if (location.hash !== hash) {
    if (byId('browse-dialog')?.open) history.replaceState({ reelCollection: true }, '', hash);
    else history.pushState({ reelCollection: true }, '', hash);
  }
  applyRoute();
}

