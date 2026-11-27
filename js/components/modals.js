import { CONFIG } from '../config.js';
import { state } from '../state.js';
import {
  byId, errorText, escapeHTML, externalLink, icon, imgTag, isType,
  keyOf, live, makeError, messageBox, runtimeOf, tagsFor, titleOf, yearOf
} from '../helpers.js';
import { fetchFromTMDB, getDetails, trailerKeysOf, trailerOf } from '../api.js';
import { scheduleRotation } from './hero.js';
import { closeSearch, setMenu } from './search.js';

const blockedTrailerKeys = new Set();
let activeTrailerPlayer = null;
let ytApiPromise = null;

function destroyTrailerPlayer() {
  if (activeTrailerPlayer) {
    try { activeTrailerPlayer.destroy(); } catch { }
    activeTrailerPlayer = null;
  }
}

function loadYouTubeAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise(resolve => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => resolve(null), 5000);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT || null);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    document.head?.appendChild(script);
  });
  return ytApiPromise;
}

async function isYouTubeEmbeddable(key) {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${key}&format=json`);
    return res.ok;
  } catch {
    return true;
  }
}

let modalHooks = {
  onApplyRoute: null,
  onResetNavigation: null,
  onRestartCatalogue: null
};

export function initModalHooks(hooks) {
  modalHooks = { ...modalHooks, ...hooks };
}

let supportsDisplayTransition;

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  try {
    return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
  } catch {
    return false;
  }
}

async function closeTopLayerFallback(dialog) {
  try {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations ? dialog.getAnimations({ subtree: true }) : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map(a => a.finished)),
        new Promise(r => setTimeout(r, 400))
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
  } catch {
    // Proceed directly to closing if animation inspection fails
  } finally {
    dialog.removeAttribute('data-closing');
  }
  if (dialog.open) dialog.close();
  syncModalState();
}

export function syncModalState() {
  document.documentElement.classList.toggle('dialog-open', Boolean(document.querySelector('dialog[open]')));
  scheduleRotation();
}

export function present(dialog) {
  if (!dialog) return;
  closeSearch();
  setMenu(false);
  dialog.removeAttribute('data-closing');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  syncModalState();
}

export function dismiss(dialog) {
  if (!dialog?.open) return;
  const trailerDialog = byId('trailer-dialog');
  const detailDialog = byId('detail-dialog');
  const utilityDialog = byId('utility-dialog');
  const browseDialog = byId('browse-dialog');

  if (dialog === trailerDialog) {
    state.trailerToken++;
    destroyTrailerPlayer();
    byId('trailer-content').replaceChildren();
    state.currentTrailer = null;
  }
  if (dialog === detailDialog) {
    state.detailToken++;
    state.currentDetail = null;
  }
  if (dialog === utilityDialog) {
    state.connectToken++;
    byId('utility-content').replaceChildren();
  }
  if (dialog === browseDialog) {
    state.collection = null;
  }
  if (supportsTopLayerExit()) {
    dialog.close();
    syncModalState();
  } else {
    void closeTopLayerFallback(dialog);
  }
}

export function closeRequested(dialog) {
  if (dialog === byId('browse-dialog')) {
    dismiss(dialog);
    if (history.state?.reelCollection) {
      history.back();
      return;
    }
    const fallbackHash = `#${state.activeNav && state.activeNav !== 'home' ? state.activeNav : 'home'}`;
    history.replaceState(null, '', fallbackHash);
    modalHooks.onApplyRoute?.();
  } else {
    dismiss(dialog);
  }
}

export function castMarkup(people) {
  const cast = (people || []).filter(p => p.name).slice(0, 20);
  if (!cast.length) return '';
  return `<div class="cast-block"><h3>CAST</h3><ul class="cast-row" aria-label="Cast" tabindex="0">${cast.map(p => {
    const initials = p.name.split(/\s+/).slice(0, 2).map(w => [...w][0]).join('');
    const role = p.character || p.roles?.[0]?.character || '';
    const tooltip = role ? `${p.name} as ${role}` : p.name;
    return `<li title="${escapeHTML(tooltip)}"><span class="headshot" aria-hidden="true">${escapeHTML(initials)}${imgTag(p.profile_path, 'w185', false)}</span>
      <span class="cast-name">${escapeHTML(p.name)}</span></li>`;
  }).join('')}</ul></div>`;
}

export function detailMetaRow(item) {
  const rawRating = Number(item.vote_average);
  const rating = item.vote_average != null && Number.isFinite(rawRating) ? rawRating.toFixed(1) : null;
  const runtime = runtimeOf(item);
  const year = yearOf(item);
  const lang = item.original_language ? String(item.original_language).toUpperCase() : '';
  const parts = [];
  if (rating !== null) parts.push(`<span class="dm-item" aria-label="Rating ${rating} out of 10"><span class="dm-icon-star">${icon('star')}</span><span class="dm-rating">${rating}</span></span>`);
  if (runtime) parts.push(`<span class="dm-item"><span class="dm-icon">${icon('clock')}</span>${escapeHTML(runtime)}</span>`);
  if (year) parts.push(`<span class="dm-item"><span class="dm-icon">${icon('calendar')}</span>${escapeHTML(year)}</span>`);
  if (lang) parts.push(`<span class="dm-item"><span class="dm-icon">${icon('globe')}</span>${escapeHTML(lang)}</span>`);
  return parts.length ? `<div class="detail-meta-row">${parts.join('')}</div>` : '';
}

export function detailsMarkup(item) {
  const title = escapeHTML(titleOf(item)), key = trailerOf(item);
  const cast = item.credits?.cast?.length ? item.credits.cast : item.aggregate_credits?.cast;
  const trailerBtn = key
    ? `<button class="detail-trailer-btn" data-detail-trailer aria-label="Watch trailer for ${title}">${icon('play')} Watch Trailer</button>`
    : (live()
      ? '<p class="detail-note" style="margin-top:20px">No trailer is available for this title yet.</p>'
      : '<p class="detail-note" style="margin-top:20px">Connect live data to watch trailers. <button class="text-btn" data-connect>Connect</button></p>');
  return `<div class="detail-layout">
    <div class="poster detail-poster" aria-hidden="true"><span class="art-fallback">${title}</span>${imgTag(item.poster_path, 'w500', false)}</div>
    <div class="detail-text">
      <h2 id="detail-title">${title}</h2>
      ${item.tagline ? `<p class="tagline">"${escapeHTML(item.tagline)}"</p>` : ''}
      <div class="genre-tags detail-genre-tags">${tagsFor(item)}</div>
      ${detailMetaRow(item)}
      <p class="body-copy">${escapeHTML(item.overview || 'No overview available.')}</p>
      ${trailerBtn}
      ${castMarkup(cast)}
    </div>
  </div>`;
}

export async function openModal(movieId, type = 'movie') {
  if (!isType(type) || !Number.isSafeInteger(movieId) || movieId < 1) return;
  const token = ++state.detailToken;
  const summary = state.knownTitles.get(keyOf(type, movieId));
  state.currentDetail = { id: movieId, media_type: type };
  const detailDialog = byId('detail-dialog');
  const host = byId('detail-content');
  host.setAttribute('aria-busy', 'true');
  host.innerHTML = `<div class="detail-layout"><div class="skeleton-poster detail-poster" aria-hidden="true"></div><div><h2 id="detail-title">${escapeHTML(titleOf(summary) || 'Title details')}</h2><p class="body-copy" role="status">Loading details…</p></div></div>`;
  present(detailDialog);
  try {
    const detail = await getDetails(type, movieId);
    if (token !== state.detailToken || !detailDialog.open) return;
    state.currentDetail = detail;
    host.innerHTML = detailsMarkup(detail);
  } catch (err) {
    if (token !== state.detailToken || !detailDialog.open) return;
    host.innerHTML = `<h2 id="detail-title">${escapeHTML(titleOf(summary) || 'Title details')}</h2>${messageBox(errorText(err), 'detail')}`;
  } finally {
    if (token === state.detailToken) host.setAttribute('aria-busy', 'false');
  }
}

async function mountPlayableTrailer(keys, title, token) {
  const trailerDialog = byId('trailer-dialog');
  const host = byId('trailer-content');
  const candidates = keys.filter(k => /^[\w-]{11}$/.test(k) && !blockedTrailerKeys.has(k));
  if (!candidates.length) {
    host.innerHTML = messageBox('This trailer is unavailable in your country.');
    return;
  }

  host.innerHTML = `<div class="trailer-stage" id="trailer-stage">
    <div id="yt-player-slot"></div>
    <div class="trailer-checking" id="trailer-checking">Checking trailer availability…</div>
  </div>`;

  const YT = await loadYouTubeAPI();
  if (token !== state.trailerToken || !trailerDialog.open) return;

  if (!YT?.Player) {
    for (const key of candidates) {
      if (await isYouTubeEmbeddable(key)) {
        if (token !== state.trailerToken || !trailerDialog.open) return;
        const stage = byId('trailer-stage');
        if (!stage) return;
        stage.innerHTML = `<iframe class="video-frame" title="${escapeHTML(title)} trailer"
          src="https://www.youtube.com/embed/${key}?autoplay=1&rel=0"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
        stage.classList.add('is-ready');
        return;
      }
      blockedTrailerKeys.add(key);
    }
    host.innerHTML = messageBox('This trailer is unavailable in your country.');
    return;
  }

  const tryAt = idx => {
    if (token !== state.trailerToken || !trailerDialog.open) return;
    if (idx >= candidates.length) {
      destroyTrailerPlayer();
      host.innerHTML = messageBox('This trailer is unavailable in your country.');
      return;
    }

    const key = candidates[idx];
    destroyTrailerPlayer();
    const stage = byId('trailer-stage');
    if (!stage) return;
    stage.classList.remove('is-ready');

    let slot = byId('yt-player-slot');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'yt-player-slot';
      stage.prepend(slot);
    }

    let failed = false;
    activeTrailerPlayer = new YT.Player(slot, {
      videoId: key,
      playerVars: {
        autoplay: 1,
        rel: 0,
        modestbranding: 1,
        origin: window.location.origin
      },
      events: {
        onReady() {
          if (failed || token !== state.trailerToken || !trailerDialog.open) return;
          window.setTimeout(() => {
            if (failed || token !== state.trailerToken || !trailerDialog.open) return;
            byId('trailer-stage')?.classList.add('is-ready');
          }, 420);
        },
        onError() {
          if (failed) return;
          failed = true;
          blockedTrailerKeys.add(key);
          tryAt(idx + 1);
        }
      }
    });
  };

  tryAt(0);
}

export function openTrailer(keysOrKey, title = 'Watch trailer') {
  const keys = (Array.isArray(keysOrKey) ? keysOrKey : [keysOrKey]).filter(k => /^[\w-]{11}$/.test(k));
  if (!keys.length) return;
  const token = ++state.trailerToken;
  present(byId('trailer-dialog'));
  byId('trailer-title').textContent = title;
  void mountPlayableTrailer(keys, title, token);
}

export async function requestTrailer(item) {
  if (!item) return;
  state.currentTrailer = item;
  const token = ++state.trailerToken;
  const trailerDialog = byId('trailer-dialog');
  destroyTrailerPlayer();
  present(trailerDialog);
  byId('trailer-title').textContent = titleOf(item) || 'Watch trailer';
  const host = byId('trailer-content');
  host.innerHTML = '<p class="section-state">Finding the trailer…</p>';
  try {
    const detail = item.videos ? item : await getDetails(item.media_type, item.id);
    if (token !== state.trailerToken || !trailerDialog.open) return;
    const keys = trailerKeysOf(detail);
    if (keys.length) {
      await mountPlayableTrailer(keys, titleOf(detail), token);
      return;
    }
    host.innerHTML = messageBox(live() ? 'No trailer is available for this title yet.' : 'Connect your API key to load trailers.');
  } catch (err) {
    if (token === state.trailerToken && trailerDialog.open) {
      host.innerHTML = messageBox(errorText(err), 'trailer');
    }
  }
}

export function showUtility(page) {
  const host = byId('utility-content');
  if (page === 'connect') {
    host.innerHTML = `<h2 id="utility-title">Connect Live Data</h2>
      <p class="body-copy">Enter your movie API key to browse today's releases, search the full catalogue, and see live ratings. The key stays in this browser tab only.</p>
      <form id="connect-form"><label for="tmdb-key">API Key</label>
      <input class="field" id="tmdb-key" name="key" type="password" required autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="128" placeholder="Paste your API key here">
      <p class="form-status" id="key-status" role="status"></p>
      <div class="action-group"><button class="btn btn-primary" type="submit">Connect</button></div></form>`;
  } else if (page === 'about') {
    host.innerHTML = `<h2 id="utility-title">About REELGHANA</h2>
      <p class="body-copy">Ghana's Cinema Universe brings movies, series, cast and official trailers together for discovery. Your guide to what's on screen in 2026.</p>
      <p class="body-copy">Discover trending titles, browse by genre, watch trailers right on the site, and explore full cast details all in one place.</p>
      <p class="detail-note">${live() ? 'Connected to live cinema catalogue.' : 'Running in offline demo mode.'} <button class="text-btn" data-connect>${live() ? 'Update API key' : 'Connect live data'}</button></p>`;
  } else if (page === 'privacy') {
    host.innerHTML = `<h2 id="utility-title">Privacy Policy</h2>
      <p class="body-copy">REELGHANA operates purely in your browser without user accounts or third-party ad tracking. Any custom API key or session preference stays strictly inside your active tab's session storage.</p>
      <p class="detail-note">© 2026 REELGHANA. All rights reserved.</p>`;
  } else if (page === 'terms') {
    host.innerHTML = `<h2 id="utility-title">Terms of Use</h2>
      <p class="body-copy">REELGHANA is a cinema discovery platform for browsing film and television metadata, cast profiles, and official trailers directly on-site. All media artwork and trailers remain the property of their respective studios and rights holders.</p>
      <p class="detail-note">© 2026 REELGHANA. All rights reserved.</p>`;
  } else {
    const pub = CONFIG.CONTACT_EMAIL ? `<div class="action-group">${externalLink('mailto:' + CONFIG.CONTACT_EMAIL, 'Email REELGHANA')}</div>` : '';
    const msg = CONFIG.CONTACT_EMAIL
      ? 'Have a question or feedback? Reach out using the email link above and our team will get back to you.'
      : 'Have feedback or suggestions for REELGHANA? Our catalogue updates automatically every day to bring you the latest cinema releases and series.';
    host.innerHTML = `<h2 id="utility-title">Contact</h2>${pub}
      <p class="body-copy">${msg}</p>`;
  }
  present(byId('utility-dialog'));
}

export async function connectLive(form) {
  const token = ++state.connectToken;
  const key = form.elements.key.value.trim();
  const status = byId('key-status');
  const utilityDialog = byId('utility-dialog');
  if (!key || key === 'YOUR_TMDB_API_KEY') {
    status.textContent = 'Enter your API key to connect.';
    return;
  }
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  status.textContent = 'Checking your key…';
  try {
    const payload = await fetchFromTMDB('/genre/movie/list', {}, { key });
    if (token !== state.connectToken || !utilityDialog.open) return;
    if (!Array.isArray(payload.genres)) throw makeError('Could not verify that key.');
    state.activeKey = key;
    try { sessionStorage.setItem('reelghana.tmdb', key); } catch { }
    state.sourceVersion++;
    state.responseCache.clear();
    state.pendingRequests.clear();
    state.knownTitles.clear();
    dismiss(utilityDialog);
    dismiss(byId('trailer-dialog'));
    dismiss(byId('detail-dialog'));
    dismiss(byId('browse-dialog'));
    if ((document.body?.dataset.page || 'home') === 'home') {
      history.replaceState(null, '', '#home');
      modalHooks.onResetNavigation?.();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    modalHooks.onRestartCatalogue?.();
  } catch (err) {
    if (token === state.connectToken) {
      status.textContent = errorText(err);
      submit.disabled = false;
    }
  }
}

