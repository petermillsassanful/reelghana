import { HOME_FEEDS } from './config.js';
import { state } from './state.js';
import { initArchiveIndex } from './archive.js';
import { byId, feed, reducedMotion } from './helpers.js';
import { loadHero, scheduleRotation, showSlide } from './components/hero.js';
import { loadRow, renderCarousel, setupObservers, updateArrows, watchReveal } from './components/carousel.js';
import { loadGenres, selectGenre } from './components/genres.js';
import {
  closeSearch, expandSearch, initSearchHooks, queueSearch,
  searchSelection, setMenu, setSearchActive
} from './components/search.js';
import {
  closeRequested, connectLive, initModalHooks, openModal,
  requestTrailer, showUtility
} from './components/modals.js';
import {
  applyRoute, goTo, loadCollectionPage, renderCollection,
  routeDefinition, sectionRouteFor, setCurrentNav, syncNavLens
} from './components/router.js';
import {
  bindPageViewEvents, renderStandalonePage,
  retryStandalonePage, updateAboutStatus
} from './components/pageView.js';

function startIntro() {
  const intro = byId('intro');
  if (!intro) return;
  let visited = false;
  try {
    visited = sessionStorage.getItem('reelghana.welcome') === '1';
    sessionStorage.setItem('reelghana.welcome', '1');
  } catch { }
  if (visited || reducedMotion.matches) return;
  byId('intro-word').innerHTML = [...'REELGHANA'].map((letter, i) => `<span style="--i:${i}">${letter}</span>`).join('');
  intro.hidden = false;
  const hide = () => { intro.hidden = true; };
  intro.addEventListener('animationend', e => { if (e.target === intro) hide(); });
  setTimeout(hide, 1600);
}

function bindMotion() {
  const header = byId('site-head');
  const pageType = document.body?.dataset.page || 'home';
  let scrollFrame = 0;
  const updateHeader = () => {
    header.classList.toggle('scrolled', window.scrollY > 24 || pageType !== 'home');
    scrollFrame = 0;
  };
  updateHeader();
  window.addEventListener('scroll', () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(updateHeader); }, { passive: true });

  const homeHero = byId('home');
  if (homeHero) {
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { state.hero.inView = e.isIntersecting; scheduleRotation(); }, { threshold: .05 }).observe(homeHero);
    }
    homeHero.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { state.hero.focusPause = true; scheduleRotation(); } });
    homeHero.addEventListener('focusout', e => { if (!homeHero.contains(e.relatedTarget)) { state.hero.focusPause = false; scheduleRotation(); } });
  }

  document.addEventListener('visibilitychange', scheduleRotation);
  reducedMotion.addEventListener('change', () => {
    state.hero.paused = reducedMotion.matches;
    scheduleRotation();
    const intro = byId('intro');
    if (reducedMotion.matches && intro) intro.hidden = true;
  });

  const glow = document.querySelector('.cursor-glow'), fine = matchMedia('(hover:hover) and (pointer:fine)');
  let glowFrame = 0, x = 0, y = 0;
  if (glow) {
    window.addEventListener('mousemove', e => {
      if (!fine.matches || reducedMotion.matches) return;
      x = e.clientX;
      y = e.clientY;
      if (!glowFrame) {
        glowFrame = requestAnimationFrame(() => {
          glow.style.transform = `translate3d(${x - 160}px,${y - 160}px,0)`;
          glow.style.opacity = '1';
          glowFrame = 0;
        });
      }
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { glow.style.opacity = '0'; });
  }

  const mainNav = byId('main-nav');
  if (mainNav) {
    mainNav.addEventListener('pointerover', e => {
      const link = e.target.closest?.('a');
      if (link) syncNavLens(link);
    });
    mainNav.addEventListener('focusin', e => {
      const link = e.target.closest?.('a');
      if (link) syncNavLens(link);
    });
    mainNav.addEventListener('mouseleave', () => syncNavLens());
    mainNav.addEventListener('focusout', e => {
      if (!mainNav.contains(e.relatedTarget)) syncNavLens();
    });
  }

  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      for (const row of state.carouselRows.values()) updateArrows(row);
      if (innerWidth > 767 && header.classList.contains('menu-open')) setMenu(false);
      syncNavLens();
      resizeFrame = 0;
    });
  }, { passive: true });
  document.fonts?.ready?.then(() => syncNavLens());
}

function bindEvents() {
  byId('menu-btn')?.addEventListener('click', () => setMenu(!byId('site-head').classList.contains('menu-open')));
  byId('hero-info')?.addEventListener('click', () => {
    const item = state.hero.slides[state.hero.index];
    if (item) openModal(item.id, item.media_type);
  });
  byId('hero-trailer')?.addEventListener('click', () => requestTrailer(state.hero.slides[state.hero.index]));
  byId('next-film')?.addEventListener('click', () => showSlide((state.hero.index + 1) % state.hero.slides.length));
  byId('hero-dots')?.addEventListener('click', e => {
    const dot = e.target.closest('[data-slide]');
    if (dot) showSlide(Number(dot.dataset.slide));
  });
  byId('play-state')?.addEventListener('click', () => {
    state.hero.paused = !state.hero.paused;
    state.hero.focusPause = false;
    scheduleRotation();
  });
  byId('genre-grid')?.addEventListener('click', e => {
    const genre = e.target.closest('[data-genre]');
    if (genre) selectGenre(Number(genre.dataset.genre));
  });
  byId('load-more')?.addEventListener('click', loadCollectionPage);
  byId('browse-tabs')?.addEventListener('click', e => {
    const tab = e.target.closest('[data-browse-feed]');
    if (tab && state.collection && state.collection.definition.key !== tab.dataset.browseFeed) {
      renderCollection(state.collection.hash, state.collection.route, feed(tab.dataset.browseFeed));
      byId('browse-tabs').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
  });

  bindPageViewEvents();

  const input = byId('search-input');
  if (input) {
    byId('search-toggle')?.addEventListener('click', () => { expandSearch(); input.focus(); });
    input.addEventListener('focus', () => { expandSearch(); if (input.value.trim()) queueSearch(); });
    input.addEventListener('input', () => queueSearch());
    byId('search-form')?.addEventListener('submit', e => {
      e.preventDefault();
      if (state.search.items.length) searchSelection(Math.max(0, state.search.index));
      else if (input.value.trim()) queueSearch(true);
    });
    input.addEventListener('keydown', e => {
      const { items, index } = state.search;
      if (!items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const idx = index < 0 ? (dir > 0 ? 0 : items.length - 1) : (index + dir + items.length) % items.length;
        setSearchActive(idx);
      }
    });
    byId('search-box')?.addEventListener('focusout', e => {
      if (e.relatedTarget && !byId('search-box').contains(e.relatedTarget)) closeSearch();
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (byId('site-head').classList.contains('search-open')) {
      closeSearch();
      byId('search-toggle').focus({ preventScroll: true });
    } else if (byId('site-head').classList.contains('menu-open')) {
      setMenu(false);
      byId('menu-btn').focus({ preventScroll: true });
    }
  });

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('cancel', e => { e.preventDefault(); closeRequested(dialog); });
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closeRequested(dialog);
    });
  }

  document.addEventListener('error', e => {
    if (e.target instanceof HTMLImageElement && !e.target.closest('.hero-layer')) e.target.hidden = true;
  }, true);

  document.addEventListener('click', e => {
    const target = e.target.closest('button,a');
    const header = byId('site-head');
    if (!e.target.closest('#search-box') && header?.classList.contains('search-open')) closeSearch();
    if (!e.target.closest('#site-head') && header?.classList.contains('menu-open')) setMenu(false);
    if (!target) return;
    if (target.hasAttribute('data-close')) { closeRequested(target.closest('dialog')); return; }
    if (target.hasAttribute('data-connect')) { showUtility('connect'); return; }
    if (target.dataset.page) { showUtility(target.dataset.page); return; }
    if (target.hasAttribute('data-search-index')) { searchSelection(Number(target.dataset.searchIndex)); return; }
    if (target.dataset.titleId) { openModal(Number(target.dataset.titleId), target.dataset.type); return; }
    if (target.hasAttribute('data-detail-trailer') && state.currentDetail) { requestTrailer(state.currentDetail); return; }
    if (target.dataset.retry) {
      switch (target.dataset.retry) {
        case 'hero': loadHero(); break;
        case 'genres': loadGenres(); break;
        case 'collection': loadCollectionPage(); break;
        case 'page-grid': retryStandalonePage(); break;
        case 'detail': if (state.currentDetail) openModal(state.currentDetail.id, state.currentDetail.media_type); break;
        case 'trailer': requestTrailer(state.currentTrailer); break;
        case 'search': queueSearch(true); break;
        case 'row': break;
      }
      return;
    }
    const navHash = target.matches('a[href^="#"]') ? target.hash.slice(1) : '';
    if (navHash && (target.hash === '#home' || sectionRouteFor(navHash) || routeDefinition(navHash)) && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      goTo(target.hash);
    }
  });

  document.addEventListener('submit', e => {
    if (e.target.id === 'connect-form') {
      e.preventDefault();
      connectLive(e.target);
    }
  });
  window.addEventListener('popstate', applyRoute);
  window.addEventListener('hashchange', applyRoute);
}

export async function startCatalogue() {
  const { hero } = state;
  hero.version++;
  hero.slides = [];
  window.clearTimeout(hero.timer);
  hero.layer = -1;
  document.querySelectorAll('.hero-layer').forEach(l => { l.classList.remove('is-on'); l.replaceChildren(); });
  byId('hero-copy').hidden = false;
  byId('hero-label').textContent = 'Featured film';
  byId('hero-title').textContent = 'REELGHANA';
  byId('hero-tags').replaceChildren();
  byId('hero-meta').replaceChildren();
  byId('hero-overview').textContent = 'Loading featured films…';
  byId('hero-actions').hidden = true;
  byId('hero-rail').hidden = true;
  byId('hero-error').hidden = true;
  state.selectedGenre = 0;
  byId('genre-result').replaceChildren();

  const host = byId('shelves');
  host.replaceChildren();
  state.carouselRows.clear();
  setupObservers();

  const initial = [loadHero(), loadGenres()];
  for (const [idx, key] of HOME_FEEDS.entries()) {
    const row = renderCarousel(feed(key), host);
    watchReveal(row.section);
    if (idx < 2 || !state.loadObserver) initial.push(loadRow(row));
    else state.loadObserver.observe(row.section);
  }
  watchReveal(byId('genres'));
  await Promise.all(initial);
}

function startActivePage() {
  const pageType = document.body?.dataset.page || 'home';
  if (pageType === 'home') return startCatalogue();
  if (pageType === 'about') updateAboutStatus();
  if (['movies', 'tv', 'trending', 'top-rated'].includes(pageType)) {
    renderStandalonePage(pageType);
  }
}

function init() {
  initArchiveIndex();
  try {
    const saved = sessionStorage.getItem('reelghana.tmdb');
    if (saved && saved !== 'YOUR_TMDB_API_KEY') state.activeKey = saved;
  } catch { }

  initSearchHooks({
    onSelectTitle: (id, type) => openModal(id, type)
  });
  initModalHooks({
    onApplyRoute: applyRoute,
    onResetNavigation: () => setCurrentNav('home'),
    onRestartCatalogue: startActivePage
  });

  const pageType = document.body?.dataset.page || 'home';
  if (pageType === 'home') startIntro();
  bindEvents();
  bindMotion();
  startActivePage();
  applyRoute();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
