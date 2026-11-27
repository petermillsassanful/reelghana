import { state } from '../state.js';
import {
  errorText, escapeHTML, icon, imgTag, live, messageBox,
  ratingOf, reducedMotion, skeletons, titleOf, uniqueNew, yearOf
} from '../helpers.js';
import { getPage } from '../api.js';

export function renderCard(item) {
  const title = escapeHTML(titleOf(item)), rating = ratingOf(item);
  const accent = item.id % 3 === 0
    ? 'rgba(201,168,76,.4)'
    : item.id % 3 === 1
      ? 'rgba(229,9,20,.4)'
      : 'rgba(60,80,180,.35)';
  return `<button class="card" type="button" data-title-id="${item.id}" data-type="${item.media_type}"
    aria-label="More info about ${title}" style="--accent:${accent}">
    <span class="poster">
      <span class="art-fallback" aria-hidden="true">${title}</span>
      ${imgTag(item.poster_path)}
      ${rating ? `<span class="badge-rating">${icon('star')}${rating}</span>` : ''}
      <span class="poster-play" aria-hidden="true">${icon('play')}</span>
      ${item.overview ? `<span class="card-description" aria-hidden="true"><span>${escapeHTML(item.overview)}</span></span>` : ''}
    </span>
    <span class="card-title">${title}</span>
    <span class="card-year">${escapeHTML(yearOf(item) || (item.media_type === 'tv' ? 'TV series' : 'Movie'))}</span>
  </button>`;
}

export function updateArrows(row) {
  row.prev.disabled = row.page === 0 || row.track.scrollLeft < 3;
  row.next.disabled = row.page === 0 || row.track.scrollLeft >= row.track.scrollWidth - row.track.clientWidth - 3;
}

export async function loadRow(row) {
  if (row.busy || row.page >= row.total || !row.section.isConnected) return;
  row.busy = true;
  row.failed = false;
  row.track.setAttribute('aria-busy', 'true');
  row.status.replaceChildren();
  if (!row.page) row.track.innerHTML = skeletons();
  try {
    const page = row.page + 1;
    const result = await getPage(row.definition, page);
    if (!row.section.isConnected) return;
    const items = uniqueNew(result.items, row.seen);
    if (!row.page) row.track.replaceChildren();
    row.track.insertAdjacentHTML('beforeend', items.map(renderCard).join(''));
    row.page = page;
    row.total = result.total;
    if (!row.seen.size) {
      row.status.innerHTML = messageBox(
        live() ? 'No titles listed here yet.' : 'No titles found. Connect your API key to load more.'
      );
    }
  } catch (err) {
    if (!row.section.isConnected) return;
    if (!row.page) row.track.replaceChildren();
    row.failed = true;
    row.status.innerHTML = messageBox(errorText(err), 'row');
  } finally {
    row.busy = false;
    row.track.setAttribute('aria-busy', 'false');
    updateArrows(row);
  }
}

export function renderCarousel(definition, host) {
  const section = document.createElement('section');
  section.className = 'shelf reveal';
  const slug = definition.key.replace('/', '_'), headingId = `heading-${slug}`;
  section.id = `shelf-${slug}`;
  section.setAttribute('aria-labelledby', headingId);
  const route = definition.genre ? `genre/${definition.genre}` : `shelf/${definition.key}`;
  section.innerHTML = `<div class="section-head">
    <h2 id="${headingId}">${definition.emoji ? `<span class="heading-icon" aria-hidden="true">${definition.emoji}</span>` : ''}${escapeHTML(definition.title)}</h2>
    <a class="see-all" href="#${route}" aria-label="See all ${escapeHTML(definition.title)}">See all ${icon('arrow')}</a>
  </div>
  <div class="shelf-body">
    <div class="track" tabindex="0" role="region" aria-label="${escapeHTML(definition.title)} posters" aria-busy="true">${skeletons()}</div>
    <button class="circle-btn row-arrow prev" aria-label="Previous three titles" disabled>${icon('left')}</button>
    <button class="circle-btn row-arrow next" aria-label="Next three titles" disabled>${icon('right')}</button>
  </div>
  <div class="row-status" aria-live="polite"></div>`;
  host.append(section);

  const track = section.querySelector('.track');
  const row = {
    definition,
    section,
    track,
    status: section.querySelector('.row-status'),
    prev: section.querySelector('.prev'),
    next: section.querySelector('.next'),
    page: 0,
    total: 1,
    seen: new Set(),
    busy: false,
    failed: false
  };
  state.carouselRows.set(section, row);

  function scrollThree(dir) {
    const card = track.querySelector('.card');
    if (!card) return;
    const stride = card.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
    track.scrollBy({ left: dir * stride * 3, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }
  row.prev.addEventListener('click', () => scrollThree(-1));
  row.next.addEventListener('click', () => scrollThree(1));

  let frame = 0;
  track.addEventListener('scroll', () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      updateArrows(row);
      const remaining = track.scrollWidth - track.clientWidth - track.scrollLeft;
      if (remaining <= Math.max(360, track.clientWidth * .6) && !row.failed) loadRow(row);
    });
  }, { passive: true });
  section.addEventListener('click', e => {
    if (e.target.closest('[data-retry="row"]')) loadRow(row);
  });
  return row;
}

export function setupObservers() {
  state.loadObserver?.disconnect();
  state.revealObserver?.disconnect();
  if (!('IntersectionObserver' in window)) return;
  state.loadObserver = new IntersectionObserver(entries => {
    const jobs = [];
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      state.loadObserver.unobserve(e.target);
      const row = state.carouselRows.get(e.target);
      if (row) jobs.push(loadRow(row));
    }
    void Promise.all(jobs);
  }, { rootMargin: '160px 0px' });

  state.revealObserver = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.remove('reveal-pending');
      state.revealObserver.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px 24px' });
}

export function watchReveal(el) {
  if (!state.revealObserver || reducedMotion.matches) return;
  el.classList.add('reveal', 'reveal-pending');
  state.revealObserver.observe(el);
}

