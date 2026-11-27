import { state } from '../state.js';
import { ARCHIVE_TITLES } from '../archive.js';
import {
  byId, errorText, escapeHTML, icon, imgTag, isType, live,
  makeError, normalise, titleOf, yearOf
} from '../helpers.js';
import { fetchFromTMDB } from '../api.js';
import { scheduleRotation } from './hero.js';

let searchHooks = { onSelectTitle: null };

export function initSearchHooks(hooks) {
  searchHooks = { ...searchHooks, ...hooks };
}

export function setMenu(open) {
  const header = byId('site-head'), button = byId('menu-btn');
  header.classList.toggle('menu-open', open);
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  button.innerHTML = icon(open ? 'close' : 'menu');
  if (open) closeSearch();
  scheduleRotation();
}

export function closeSearch() {
  const { search } = state;
  search.version++;
  clearTimeout(search.timer);
  search.controller?.abort();
  search.controller = null;
  search.items = [];
  search.index = -1;
  byId('site-head').classList.remove('search-open');
  byId('search-panel').hidden = true;
  byId('search-input').setAttribute('aria-expanded', 'false');
  byId('search-input').removeAttribute('aria-activedescendant');
  scheduleRotation();
}

export function expandSearch() {
  if (byId('site-head').classList.contains('menu-open')) setMenu(false);
  byId('site-head').classList.add('search-open');
  scheduleRotation();
}

export function setSearchActive(index) {
  state.search.index = index;
  const opts = byId('search-results').children;
  for (let n = 0; n < opts.length; n++) opts[n].setAttribute('aria-selected', String(n === index));
  if (!opts[index]) {
    byId('search-input').removeAttribute('aria-activedescendant');
    return;
  }
  byId('search-input').setAttribute('aria-activedescendant', opts[index].id);
  opts[index].scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

export function searchSelection(index) {
  const item = state.search.items[index];
  if (item && searchHooks.onSelectTitle) searchHooks.onSelectTitle(item.id, item.media_type);
}

export async function runSearch(query, version) {
  const { search } = state;
  const ctrl = new AbortController();
  search.controller = ctrl;
  const msg = byId('search-message'), host = byId('search-results');
  try {
    let items;
    if (live()) {
      const data = await fetchFromTMDB('/search/multi', { query, include_adult: false, page: 1 }, { signal: ctrl.signal });
      if (!Array.isArray(data.results)) throw makeError('Search results could not be loaded.');
      items = data.results.filter(raw => isType(raw?.media_type));
    } else {
      const term = query.toLocaleLowerCase();
      items = ARCHIVE_TITLES.filter(item => titleOf(item).toLocaleLowerCase().includes(term));
    }
    if (version !== search.version) return;
    search.items = items.map(raw => normalise(raw, raw.media_type)).filter(Boolean).slice(0, 8);
    search.index = -1;
    host.innerHTML = search.items.map((item, i) => {
      const title = escapeHTML(titleOf(item));
      const meta = [yearOf(item), item.media_type === 'tv' ? 'TV Series' : 'Movie'].filter(Boolean).join(' · ');
      return `<button class="search-result" id="search-opt-${i}" type="button" role="option" aria-selected="false" data-search-index="${i}">
        <span class="search-thumb" aria-hidden="true">${imgTag(item.poster_path, 'w154', false)}</span>
        <span><strong>${title}</strong>${meta ? `<small>${escapeHTML(meta)}</small>` : ''}</span>
      </button>`;
    }).join('');
    if (search.items.length) {
      msg.hidden = live();
      msg.textContent = live() ? '' : 'Showing offline results';
    } else {
      msg.hidden = false;
      msg.textContent = live() ? 'No matching movies or series.' : 'No results found. Connect live data to search the full catalogue.';
    }
  } catch (err) {
    if (err?.name === 'AbortError' || version !== search.version) return;
    host.replaceChildren();
    msg.hidden = false;
    msg.innerHTML = `${escapeHTML(errorText(err))} <button class="text-btn" data-retry="search">Retry</button>`;
  } finally {
    if (search.controller === ctrl) search.controller = null;
  }
}

export function queueSearch(immediate = false) {
  expandSearch();
  const query = byId('search-input').value.trim();
  const version = ++state.search.version;
  clearTimeout(state.search.timer);
  state.search.controller?.abort();
  state.search.items = [];
  state.search.index = -1;
  byId('search-results').replaceChildren();
  byId('search-input').removeAttribute('aria-activedescendant');
  byId('search-panel').hidden = !query;
  byId('search-input').setAttribute('aria-expanded', String(Boolean(query)));
  if (!query) return;
  const msg = byId('search-message');
  msg.hidden = false;
  msg.textContent = 'Searching…';
  if (immediate) runSearch(query, version);
  else state.search.timer = window.setTimeout(() => runSearch(query, version), 400);
}

