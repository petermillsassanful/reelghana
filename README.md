# REELGHANA | Ghana's Cinema Universe

A dark, liquid-glass movie and TV discovery platform powered by the TMDB v3 API.

## Project Structure

```text
reelghana/
├── index.html                  # Root landing page (Hero banner, shelves, genre browse)
├── README.md                   # Project structure and setup guide
├── pages/                      # Dedicated subpages
│   ├── movies.html             # Feature films catalogue (Fan Favourites, Now Showing, Upcoming)
│   ├── tv-shows.html           # Television series catalogue
│   ├── trending.html           # Daily trending movies & TV shows
│   ├── top-rated.html          # Critically acclaimed top-rated catalogue
│   ├── about.html              # About REELGHANA & live catalogue connection status
│   ├── contact.html            # Editorial & partnership contact information
│   ├── privacy.html            # Browser-only privacy policy
│   └── terms.html              # Terms of use
├── assets/
│   └── favicon.svg             # App icon
├── css/
│   ├── base.css                # Tokens, resets, ambient orbs, cursor glow, splash intro
│   ├── layout.css              # Navbar, liquid-glass lens, search dropdown, hero, footer
│   ├── components.css          # Movie cards, carousels, skeletons, genre browse grid
│   ├── modals.css              # Detail modal (with cast & metadata), trailer & utility dialogs
│   ├── pages.css               # Subpage header, grid shell, and editorial glass cards
│   └── responsive.css          # Tablet, mobile, and reduced-motion rules
└── js/
    ├── config.js               # API configuration, feed endpoints, genre gradient palette
    ├── state.js                # Shared application state
    ├── helpers.js              # Formatting, HTML escaping, DOM helpers, metadata pills
    ├── archive.js              # Offline fallback dataset
    ├── api.js                  # TMDB v3 API client, caching, trailer & cast fetchers
    ├── main.js                 # Multi-page entry point (`data-page` routing), event wiring
    └── components/
        ├── hero.js             # Auto-rotating hero banner & artwork crossfade
        ├── carousel.js         # Reusable horizontal carousels & infinite pagination
        ├── genres.js           # Genre cards & category carousel loader
        ├── modals.js           # Movie detail modal, cast row, embedded trailer player
        ├── pageView.js         # Dedicated subpage catalogue loader & About status binding
        ├── router.js           # Nav lens locking, home hash collection routing
        └── search.js           # Debounced live multi-search & keyboard navigation
```

## Running Locally

Open the folder with **VS Code Live Server** (`http://127.0.0.1:5500`) or any local static server (ES modules require HTTP rather than `file://`):

```bash
python3 -m http.server 5500
```

## Configuration

Your TMDB v3 API key is configured in `js/config.js` (`CONFIG.API_KEY`).
