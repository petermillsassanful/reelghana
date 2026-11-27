import { ARCHIVE_GENRES, CONFIG } from './config.js';

const prefersReduced = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
  : false;

export const state = {
  archiveIndex: new Map(),
  knownTitles: new Map(),
  responseCache: new Map(),
  pendingRequests: new Map(),
  genreNames: new Map(ARCHIVE_GENRES.map(g => [g.id, g.name])),
  movieGenres: ARCHIVE_GENRES,
  activeKey: CONFIG.API_KEY.trim(),
  sourceVersion: 0,
  selectedGenre: 0,
  carouselRows: new Map(),
  loadObserver: null,
  revealObserver: null,
  detailToken: 0,
  trailerToken: 0,
  connectToken: 0,
  currentDetail: null,
  currentTrailer: null,
  collection: null,
  activeNav: 'home',
  hero: {
    slides: [],
    index: 0,
    version: 0,
    layer: -1,
    timer: 0,
    inView: true,
    paused: prefersReduced,
    focusPause: false
  },
  search: {
    timer: 0,
    version: 0,
    controller: null,
    items: [],
    index: -1
  }
};

