# Farmingdale Lunch Guide

A fast, installable web app for finding lunch near Farmingdale State College. Filter by cuisine, dietary needs, price and walking distance; see what is open right now; save favorites and notes.

It is a static site with no build step and no runtime dependencies: plain HTML, CSS and native ES modules.

## Features

### Finding a place
- **Search** across names, cuisines, descriptions, addresses, menu items and dietary options, with matches highlighted
- **Filters**: category (multi-select), dietary needs (must offer *all* selected), price, maximum distance, and "open now"
- **Sorting** by rating, distance, price or name
- **Live opening status** on every card ("Open", "Closes soon", "Closed"), with per-day hours such as separate weekend times
- **Removable filter chips**, a result count, and paginated results

### Details, comparing and saving
- **Detail dialog** with a photo gallery, popular menu items, hours, tap-to-call phone number and walking time
- **Shareable links**: every restaurant and every filtered view has its own URL, so a reload or a shared link shows the same thing
- **Favorites** (synced across open tabs), **personal notes** and **visit tracking**, all stored on your device
- **Compare** up to three restaurants side by side
- **Print** your favorites list
- **Settings** for your default sort order and category

### Experience
- **Light and dark themes** that follow your system setting until you choose one
- **Works offline** after the first visit, and can be installed as an app
- **Keyboard shortcuts**: `/` search, `d` theme, `f` favorites, `?` help, `Esc` to clear or close
- **Accessible**: labelled controls, native dialogs with focus management, skip link, reduced-motion support

## Getting started

Requires Node.js 18 or newer (only for the local server and tests).

```bash
git clone https://github.com/morlock52/farmingdale-lunch-guide.git
cd farmingdale-lunch-guide
npm install
npm start
```

Then open the address `serve` prints (usually `http://localhost:3000`).

The app uses ES modules, which browsers will not load from a `file://` address, so it must be served over HTTP. Any static file server works.

## Editing the restaurants

All restaurant data lives in [`data/restaurants.json`](data/restaurants.json). Each entry looks like this:

```json
{
  "id": 1,
  "name": "Campus Pizza",
  "category": "pizza",
  "price": "$",
  "rating": 4.5,
  "distanceMiles": 0.2,
  "description": "Classic NY-style pizza right on campus.",
  "address": "123 Broadhollow Rd, Farmingdale, NY",
  "phone": "(516) 555-0101",
  "schedule": [
    { "days": "Mon-Sat", "open": "10:00", "close": "22:00" },
    { "days": "Sun", "open": "11:00", "close": "21:00" }
  ],
  "dietaryTags": ["vegetarian"],
  "menuHighlights": [{ "name": "NY Cheese Slice", "price": "$3.50" }],
  "lat": 40.7326,
  "lng": -73.4454,
  "image": "https://images.unsplash.com/photo-...",
  "photos": ["https://images.unsplash.com/photo-..."]
}
```

- `category`, `price` and `dietaryTags` must use values from [`js/config.js`](js/config.js).
- `schedule` is a list of rules. `days` accepts ranges (`Mon-Fri`), single days (`Sat`) and lists (`Mon,Wed,Fri`); times are 24-hour. A closing time at or before the opening time means the place stays open past midnight. The hours shown in the app are generated from this.
- `npm test` validates every entry, so a typo is caught before it reaches users.

## Project structure

```
index.html                 Page markup (no inline scripts or styles)
manifest.json              Web app manifest
sw.js                      Service worker (offline support)
css/styles.css             All styles; theme colours are tokens at the top
data/restaurants.json      Restaurant data: the single source of truth
icons/                     App icons
js/
  main.js                  Entry point: creates components and wires them together
  config.js                Storage keys, tunables and option lists
  theme-init.js            Sets the theme before first paint (classic script)
  lib/                     Pure helpers with no app state
    utils.js                 JSON parsing, debounce, escaping, validation
    dom.js                   Query helpers and the auto-escaping `html` template tag
    format.js                Ratings, distances, dates, image and phone links
    schedule.js              Opening-hours parsing, status and formatting
  services/
    api.js                   Fetches and validates the data, with retry and timeout
    storage.js               localStorage wrapper that never throws
  core/                    Logic with no DOM access
    filters.js               Search, filter and sort pipeline
    favorites.js             Favorites with change notifications
    url-state.js             Filters and open restaurant <-> URL
  ui/                      One module per component
    filter-bar.js  restaurant-list.js  detail-dialog.js  compare.js
    favorites-panel.js  settings.js  shortcuts.js  theme.js  toast.js  dialog.js
tests/
  *.test.js                Unit tests (Jest + jsdom)
  e2e/app.spec.js          End-to-end tests (Playwright)
```

### Design notes

- **Dependencies point one way**: `ui` → `core`/`services` → `lib` → `config`. Components do not call each other; `main.js` connects them with callbacks.
- **Logic is pure where it can be.** Filtering and opening hours take the current time as an argument instead of reading the clock, so they are tested without mocks.
- **HTML is built with the `html` template tag**, which escapes every interpolated value. Combined with a Content Security Policy that forbids inline scripts and styles, user-visible data cannot inject markup.
- **Storage never throws.** Private browsing, a full quota or corrupt data degrade to defaults.
- **Errors surface in one place.** Data loading maps every failure to a coded `ApiError` with a user-facing message and retries transient ones; anything unexpected is reported by a global handler.
- **Native platform features over custom code**: `<dialog>` for modals, `<details>` for the multi-selects, `<datalist>` for recent searches, the Popover API to raise notifications above dialogs, and view transitions to animate list changes where supported.

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Serve the site locally |
| `npm run lint` | Check code style with ESLint |
| `npm run lint:fix` | Fix what ESLint can fix automatically |
| `npm test` | Run unit tests |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run test:coverage` | Run unit tests with a coverage report |
| `npm run e2e` | Run end-to-end tests in all configured browsers |
| `npm run e2e:ui` | Run end-to-end tests in Playwright's UI |

End-to-end tests need browsers: run `npx playwright install` once. To use a Chromium that is already installed instead:

```bash
PW_CHROMIUM_PATH=/path/to/chromium npm run e2e -- --project=chromium
```

## Deploying

Upload the repository contents to any static host (GitHub Pages, Netlify, an S3 bucket). All paths are relative, so the site works from a domain root or a sub-path such as `https://example.github.io/farmingdale-lunch-guide/`.

When you change any file, bump `VERSION` in `sw.js` so returning visitors get a fresh offline cache. If you add or rename a script, add it to the pre-cache list there too (a unit test fails if you forget).

## Browser support

Chrome and Edge 112+, Firefox 117+, Safari 16.5+ (releases from mid-2023 onward). Notifications above open dialogs and animated list changes use newer APIs and are skipped where unavailable.

## License

MIT

## Acknowledgments

- Farmingdale State College
- Restaurant photos from Unsplash
- The restaurants and their details are sample data for demonstration
