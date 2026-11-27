/**
 * Application entry point: creates the UI components and wires them to the
 * data, the filters and the URL.
 */
import { UI, ERROR_MESSAGES } from './config.js';
import { qs, withViewTransition } from './lib/dom.js';
import { fetchRestaurants, getErrorMessage } from './services/api.js';
import * as Storage from './services/storage.js';
import { applyFilters, createFilters, normalizeSort } from './core/filters.js';
import { onFavoritesChange, watchOtherTabs } from './core/favorites.js';
import { parseUrlState, hasFilterParams, writeUrlState } from './core/url-state.js';
import { initToasts, toast } from './ui/toast.js';
import { initTheme } from './ui/theme.js';
import { initFilterBar } from './ui/filter-bar.js';
import { initRestaurantList } from './ui/restaurant-list.js';
import { initCompare } from './ui/compare.js';
import { initFavoritesPanel } from './ui/favorites-panel.js';
import { initDetailDialog } from './ui/detail-dialog.js';
import { initSettings, defaultViewFilters } from './ui/settings.js';
import { initShortcuts } from './ui/shortcuts.js';

const state = {
    restaurants: [],
    byId: new Map(),
    openRestaurantId: null
};

const getRestaurant = id => state.byId.get(id);
const defaultSort = () => normalizeSort(Storage.getDefaultView().defaultSort);

const views = {
    loading: qs('#loading'),
    error: qs('#error-display'),
    results: qs('#restaurants-container')
};

/** Shows exactly one of the loading skeleton, the error box or the results. */
function showView(name) {
    Object.entries(views).forEach(([key, element]) => {
        element.hidden = key !== name;
    });
    if (name !== 'results') {
        qs('#load-more').hidden = true;
    }
}

/* ------------------------------------------------------------- Components */

initToasts();

const toggleTheme = initTheme(qs('#theme-toggle'), theme => {
    toast.info(theme === 'dark' ? 'Dark mode enabled' : 'Light mode enabled');
});

const compare = initCompare({
    panel: qs('#comparison-panel'),
    content: qs('#comparison-content'),
    countElement: qs('#compare-count'),
    clearButton: qs('#clear-compare'),
    getRestaurant,
    onChange: () => list.syncCompare()
});

const detail = initDetailDialog({
    dialog: qs('#restaurant-modal'),
    notify: toast,
    onOpen: restaurant => {
        state.openRestaurantId = restaurant.id;
        syncUrl();
    },
    onClose: () => {
        state.openRestaurantId = null;
        syncUrl();
    }
});

const list = initRestaurantList({
    container: views.results,
    loadMore: qs('#load-more'),
    compare,
    onOpen: detail.open,
    onCompareRejected: toast.warning
});

const favoritesPanel = initFavoritesPanel({
    container: qs('#favorites-container'),
    printButton: qs('#export-favorites-btn'),
    getRestaurant,
    onOpen: detail.open,
    onNothingToPrint: toast.info
});

const filterBar = initFilterBar({
    form: qs('#filters'),
    countElement: qs('#results-count'),
    chipsElement: qs('#active-filters'),
    onChange: () => refresh({ animate: true })
});

initSettings({
    dialog: qs('#settings-panel'),
    openButton: qs('#settings-toggle'),
    onSave: (view, saved) => {
        filterBar.setFilters({ ...filterBar.getFilters(), ...defaultViewFilters() });
        refresh({ animate: true });
        if (saved) {
            toast.success('Settings saved');
        } else {
            toast.warning('Settings applied, but could not be saved on this device');
        }
    },
    onClearRecentSearches: () => {
        filterBar.renderRecentSearches();
        toast.info('Recent searches cleared');
    }
});

initShortcuts({
    dialog: qs('#shortcuts-modal'),
    openButton: qs('#shortcuts-open'),
    searchInput: filterBar.searchInput,
    favoritesSection: qs('#favorites-section'),
    onToggleTheme: toggleTheme
});

/* ------------------------------------------------------------------ State */

function syncUrl() {
    writeUrlState(
        { filters: filterBar.getFilters(), restaurantId: state.openRestaurantId },
        defaultSort()
    );
}

/**
 * Re-applies the current filters and redraws everything that depends on them.
 * @param {Object} [options]
 * @param {boolean} [options.animate] - Animate cards to their new positions
 */
function refresh({ animate = false } = {}) {
    const filters = filterBar.getFilters();
    const results = applyFilters(state.restaurants, filters);

    // One DOM update, so the count, the chips and the cards never disagree
    const update = () => {
        list.render(results, { query: filters.search });
        filterBar.renderSummary(results.length, state.restaurants.length, filters);
    };
    if (animate) {
        withViewTransition(update);
    } else {
        update();
    }
    syncUrl();
}

onFavoritesChange(({ id, isFavorite, failed }) => {
    if (failed) {
        toast.error('Could not update favorites');
        return;
    }
    list.syncFavorites(id);
    detail.syncFavorite();
    favoritesPanel.render();
    if (isFavorite !== null) {
        toast[isFavorite ? 'success' : 'info'](isFavorite ? 'Added to favorites' : 'Removed from favorites');
    }
});
watchOtherTabs();

/* ------------------------------------------------------------------- Boot */

/** Filters for the first render: the URL wins, otherwise the saved defaults. */
function initialState() {
    const fromUrl = parseUrlState(location.search, defaultSort());
    if (hasFilterParams(location.search)) {
        return fromUrl;
    }
    return { ...fromUrl, filters: createFilters({ ...fromUrl.filters, ...defaultViewFilters() }) };
}

async function loadRestaurants({ openRestaurantId = null } = {}) {
    showView('loading');

    let restaurants;
    try {
        restaurants = await fetchRestaurants();
    } catch (error) {
        console.error('Failed to load restaurants:', error);
        qs('.error-message', views.error).textContent = getErrorMessage(error);
        showView('error');
        return;
    }

    state.restaurants = restaurants;
    state.byId = new Map(restaurants.map(restaurant => [restaurant.id, restaurant]));

    showView('results');
    refresh();
    favoritesPanel.render();
    compare.render();

    if (openRestaurantId !== null) {
        const target = getRestaurant(openRestaurantId);
        if (target) {
            detail.open(target);
        } else {
            toast.warning(ERROR_MESSAGES.NOT_FOUND);
        }
    }
}

function initBackToTop(button) {
    const update = () => {
        button.hidden = window.scrollY < UI.BACK_TO_TOP_THRESHOLD;
    };
    window.addEventListener('scroll', update, { passive: true });
    button.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        qs('#main-content').focus({ preventScroll: true });
    });
    update();
}

/** Tells the user when something unexpected breaks, without spamming them. */
function initErrorReporting() {
    let lastShown = 0;
    const report = (label, detailValue) => {
        console.error(label, detailValue);
        if (Date.now() - lastShown > 5000) {
            lastShown = Date.now();
            toast.error('Something went wrong. Please try again.');
        }
    };
    window.addEventListener('error', event => report('Unexpected error:', event.error || event.message));
    window.addEventListener('unhandledrejection', event => report('Unhandled promise rejection:', event.reason));
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
        return;
    }
    // Resolved relative to this module, so it also works when the site is
    // served from a sub-path.
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(error => {
        console.warn('Service worker registration failed:', error);
    });
}

initErrorReporting();
initBackToTop(qs('#back-to-top'));
qs('#footer-year').textContent = String(new Date().getFullYear());
qs('#retry-btn').addEventListener('click', () => loadRestaurants());

const initial = initialState();
filterBar.setFilters(initial.filters);
loadRestaurants({ openRestaurantId: initial.restaurantId });
registerServiceWorker();
