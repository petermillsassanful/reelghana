/* ====SETUP GUIDE====
   STEP 1: Create a free account at https://www.themoviedb.org/signup and sign in.
   STEP 2: Open Settings → API, request API access and copy your v3 API Key.
   STEP 3: Replace YOUR_TMDB_API_KEY below with your key, save this file, and reload.

   NOTE: You can also enter your key in-session via the "Connect Live Data" option that
   appears if you open the About page from the footer.
*/

// Replace YOUR_TMDB_API_KEY with your key from https://www.themoviedb.org/settings/api
export const CONFIG = Object.freeze({
  API_KEY: '1d5295d064ad1b851ea3d6a42069deed',
  BASE_URL: 'https://api.themoviedb.org/3',
  IMG_BASE: 'https://image.tmdb.org/t/p/w500',
  BACKDROP_BASE: 'https://image.tmdb.org/t/p/original',
  CONTACT_EMAIL: '' // Optional: set to your email for the Contact page
});

// [id, name, colorA, colorB]
export const GENRE_PALETTE = [
  [28, 'Action', '#e00b0b', '#9d0606'],
  [12, 'Adventure', '#c9a342', '#8f6d1b'],
  [16, 'Animation', '#5c6ff7', '#3574f3'],
  [35, 'Comedy', '#f59c0b', '#cc6b04'],
  [80, 'Crime', '#3b4754', '#262f38'],
  [99, 'Documentary', '#03946d', '#046d52'],
  [18, 'Drama', '#6c2ae8', '#581fc2'],
  [10751, 'Family', '#e83d8a', '#d42874'],
  [14, 'Fantasy', '#039ae4', '#027fc4'],
  [36, 'History', '#943c08', '#732a04'],
  [27, 'Horror', '#3b0e0e', '#cc0808'],
  [10402, 'Music', '#9242fb', '#7a29e6'],
  [9648, 'Mystery', '#152035', '#1d2d4a'],
  [10749, 'Romance', '#f42f54', '#da1c40'],
  [878, 'Sci-Fi', '#17356e', '#2a6ef4'],
  [10770, 'TV Movie', '#67778b', '#506073'],
  [53, 'Thriller', '#b51a1a', '#8c1010'],
  [10752, 'War', '#44505d', '#313b46'],
  [37, 'Western', '#a86404', '#824b02'],
];

export const ARCHIVE_GENRES = GENRE_PALETTE.map(([id, name]) => ({ id, name }));

export const FEEDS = Object.freeze({
  trending:   { emoji: '🔥', title: 'Trending Today',           type: 'movie', path: '/trending/movie/day', params: {} },
  cinema:     { emoji: '🎬', title: 'Now Showing in Cinemas',   type: 'movie', path: '/movie/now_playing',  params: {} },
  tv:         { emoji: '📺', title: 'Popular TV Series',        type: 'tv',    path: '/tv/popular',         params: {} },
  rated:      { emoji: '⭐', title: 'Top Rated of All Time',    type: 'movie', path: '/movie/top_rated',    params: {} },
  upcoming:   { emoji: '🗓', title: 'Coming Soon',              type: 'movie', path: '/movie/upcoming',     params: {} },
  popular:    { emoji: '🏆', title: 'Fan Favourites',           type: 'movie', path: '/movie/popular',      params: {} },
  trendingtv: { emoji: '🔥', title: 'Trending TV Shows',        type: 'tv',    path: '/trending/tv/day',    params: {} }
});

export const HOME_FEEDS = ['trending', 'cinema', 'tv', 'rated', 'upcoming', 'popular'];

