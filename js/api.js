import { CONFIG } from './config.js';
import { state } from './state.js';
import { ARCHIVE_EXTRAS, archivePage } from './archive.js';
import { keyOf, live, makeError, normalise, titleOf } from './helpers.js';

export async function fetchFromTMDB(endpoint, params = {}, { signal, key = state.activeKey } = {}) {
  if (!key || key === 'YOUR_TMDB_API_KEY') throw makeError('An API key is required.', 401);
  const url = new URL(CONFIG.BASE_URL + endpoint);
  url.searchParams.set('language', 'en-US');
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) url.searchParams.delete(k);
    else url.searchParams.set(k, String(v));
  }
  url.searchParams.sort();
  const cacheKey = url.pathname + url.search;
  const shared = !signal && key === state.activeKey;
  if (shared) {
    const cached = state.responseCache.get(cacheKey);
    if (cached && cached.until > Date.now()) return cached.data;
    if (state.pendingRequests.has(cacheKey)) return state.pendingRequests.get(cacheKey);
  }
  url.searchParams.set('api_key', key);
  const ctrl = new AbortController();
  const abort = () => ctrl.abort();
  if (signal?.aborted) ctrl.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const tid = window.setTimeout(abort, 12000);
  const gen = state.sourceVersion;
  const req = (async () => {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      if (!res.ok) throw makeError(`Request failed (${res.status}). Please try again.`, res.status);
      const data = await res.json();
      if (data?.success === false) throw makeError('This request could not be completed.');
      if (shared && gen === state.sourceVersion) {
        if (state.responseCache.size >= 180) state.responseCache.delete(state.responseCache.keys().next().value);
        state.responseCache.set(cacheKey, { data, until: Date.now() + 600000 });
      }
      return data;
    } catch (err) {
      if (signal?.aborted) throw new DOMException('Search cancelled', 'AbortError');
      if (ctrl.signal.aborted) throw makeError('Request timed out. Please try again.');
      if (err instanceof TypeError || err instanceof SyntaxError) {
        throw makeError('Couldn\'t reach our data source. Check your connection.');
      }
      throw err;
    } finally {
      window.clearTimeout(tid);
      signal?.removeEventListener('abort', abort);
      if (shared) state.pendingRequests.delete(cacheKey);
    }
  })();
  if (shared) state.pendingRequests.set(cacheKey, req);
  return req;
}

export async function getPage(definition, page = 1) {
  const payload = live()
    ? await fetchFromTMDB(definition.path, { ...definition.params, page })
    : archivePage(definition, page);
  if (!Array.isArray(payload.results)) throw makeError('Could not load this collection.');
  return {
    items: payload.results.map(raw => normalise(raw, definition.type)).filter(Boolean),
    total: Math.min(Number(payload.total_pages) || 0, 500)
  };
}

export async function getDetails(type, id) {
  if (live()) {
    const append = type === 'tv' ? 'videos,credits,aggregate_credits' : 'videos,credits';
    const payload = await fetchFromTMDB(`/${type}/${id}`, {
      append_to_response: append,
      include_video_language: 'en,null'
    });
    if (Number(payload.id) !== Number(id) || !titleOf(payload)) throw makeError('Title details could not be loaded.');
    if (!trailerKeysOf(payload).length) {
      try {
        const extraVideos = await fetchFromTMDB(`/${type}/${id}/videos`, { language: null });
        if (Array.isArray(extraVideos?.results) && extraVideos.results.length) {
          payload.videos = {
            ...(payload.videos || {}),
            results: [...(payload.videos?.results || []), ...extraVideos.results]
          };
        }
      } catch {
        // Keep details intact if secondary all-language video lookup fails
      }
    }
    return { ...payload, media_type: type };
  }
  const item = state.archiveIndex.get(keyOf(type, id));
  if (!item) throw makeError('Details for this title could not be loaded.');
  const extra = type === 'movie' ? ARCHIVE_EXTRAS[id] : undefined;
  return {
    ...item,
    runtime: extra?.runtime,
    tagline: extra?.tagline,
    credits: { cast: (extra?.cast || []).map(name => ({ name })) },
    videos: { results: extra?.key ? [{ site: 'YouTube', type: 'Trailer', official: true, key: extra.key }] : [] }
  };
}

export function trailerKeysOf(details) {
  const yt = (details?.videos?.results || []).filter(v => v.site === 'YouTube' && /^[\w-]{11}$/.test(v.key));
  const typeRank = {
    Trailer: 0,
    Teaser: 4,
    'Opening Credits': 8,
    Featurette: 9,
    Clip: 10
  };
  const rank = v => {
    const base = Object.hasOwn(typeRank, v.type) ? typeRank[v.type] : 99;
    if (base >= 99) return 99;
    const isOfficial = v.official ? 0 : 2;
    const isEn = v.iso_639_1 === 'en' ? 0 : 1;
    return base + isOfficial + (v.official ? isEn : 0);
  };
  const seen = new Set();
  return yt
    .filter(v => Object.hasOwn(typeRank, v.type))
    .sort((a, b) => rank(a) - rank(b))
    .map(v => v.key)
    .filter(k => (seen.has(k) ? false : (seen.add(k), true)));
}

export function trailerOf(details) {
  return trailerKeysOf(details)[0] || '';
}

