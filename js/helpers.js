import { CONFIG, FEEDS } from './config.js';
import { state } from './state.js';

export const byId = id => document.getElementById(id);

export const reducedMotion = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false, addEventListener: () => {} };

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHTML(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);
}

export function icon(n) {
  return `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${n}"></use></svg>`;
}

export function live() {
  return Boolean(state.activeKey && state.activeKey !== 'YOUR_TMDB_API_KEY');
}

export function titleOf(i) {
  return i?.title || i?.name || i?.original_title || i?.original_name || '';
}

export function dateOf(i) {
  return i?.release_date || i?.first_air_date || '';
}

export function yearOf(i) {
  return /^\d{4}/.exec(dateOf(i))?.[0] || '';
}

export function isType(v) {
  return v === 'movie' || v === 'tv';
}

export function keyOf(type, id) {
  return `${type}/${id}`;
}

export function imageURL(path, size = 'w500') {
  if (!/^\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(path || '')) return '';
  if (size === 'original') return CONFIG.BACKDROP_BASE + path;
  if (size === 'w500') return CONFIG.IMG_BASE + path;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function imgTag(path, size = 'w500', lazy = true) {
  const url = imageURL(path, size);
  return url ? `<img src="${escapeHTML(url)}" alt="" ${lazy ? 'loading="lazy"' : ''} decoding="async">` : '';
}

export function externalLink(url, label, cls = 'btn btn-glass') {
  return `<a class="${cls}" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)} ${icon('external')}</a>`;
}

export function minutes(v) {
  if (!(v > 0)) return '';
  const h = Math.floor(v / 60), m = v % 60;
  return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
}

export function runtimeOf(item) {
  return minutes(item.runtime || item.episode_run_time?.find(t => t > 0) || item.last_episode_to_air?.runtime);
}

export function dayLabel(date) {
  if (!date) return '';
  const d = new Date(`${date}T12:00:00Z`);
  return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function languageLabel(code) {
  if (!code) return '';
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code);
  } catch {
    return String(code).toUpperCase();
  }
}

export function ratingOf(item) {
  const r = Number(item.vote_average);
  return Number.isFinite(r) && r > 0 ? r.toFixed(1) : '';
}

export function tagsFor(item) {
  const names = item.genres?.map(g => g.name) || (item.genre_ids || []).map(id => state.genreNames.get(id));
  return (names || []).filter(Boolean).map(n => `<span class="tag">${escapeHTML(n)}</span>`).join('');
}

export function metadata(item, detail = false) {
  const rating = ratingOf(item), time = runtimeOf(item);
  const date = detail ? dayLabel(dateOf(item)) : yearOf(item);
  const lang = detail ? languageLabel(item.original_language) : '';
  return [
    rating ? `<span class="rating" aria-label="Rating ${rating} out of 10">${icon('star')}${rating}</span>` : '',
    date ? `<span>${escapeHTML(date)}</span>` : '',
    time ? `<span>${icon('clock')}${escapeHTML(time)}</span>` : '',
    lang ? `<span>${escapeHTML(lang)}</span>` : ''
  ].join('');
}

export function normalise(raw, type) {
  const id = Number(raw?.id), media_type = raw?.media_type || type;
  if (!Number.isSafeInteger(id) || id < 1 || !isType(media_type) || raw.adult === true || !titleOf(raw)) return null;
  const item = { ...raw, id, media_type };
  state.knownTitles.set(keyOf(media_type, id), item);
  return item;
}

export function makeError(msg, status = 0) {
  return Object.assign(new Error(msg), { status });
}

export function errorText(err) {
  if (err?.status === 401 || err?.status === 403) return 'API key not authorised. Enter a valid key to continue.';
  if (err?.status === 429) return 'Too many requests right now. Wait a moment and try again.';
  if (err?.status === 404) return 'This title or collection could not be found.';
  return err?.message || 'Movie data unavailable. Please try again.';
}

export function messageBox(msg, retry = '') {
  return `<div class="section-state"><p>${escapeHTML(msg)}</p>${retry ? `<button class="text-btn" data-retry="${retry}">Try again</button>` : ''}</div>`;
}

export function skeletons(n = 7) {
  return '<div aria-hidden="true"><span class="skeleton-poster"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span></div>'.repeat(n);
}

export function uniqueNew(items, seen) {
  return items.filter(item => {
    const k = keyOf(item.media_type, item.id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function feed(key) {
  return { key, ...FEEDS[key] };
}

export function genreFeed(id) {
  return {
    key: `genre/${id}`,
    title: state.genreNames.get(id) || 'Genre Films',
    type: 'movie',
    path: '/discover/movie',
    genre: id,
    params: { with_genres: id, sort_by: 'popularity.desc' }
  };
}

