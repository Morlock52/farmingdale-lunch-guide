/**
 * Persistence in localStorage. Every function is safe to call when storage is
 * unavailable (private mode, blocked, quota exceeded): reads fall back to a
 * default and writes report failure instead of throwing.
 */
import { STORAGE_KEYS, UI, DEFAULT_SORT } from '../config.js';
import { safeJsonParse } from '../lib/utils.js';

let knownAvailable = false;

/**
 * @returns {boolean} True when localStorage can be written to
 */
export function isAvailable() {
    if (knownAvailable) {
        return true;
    }

    try {
        const probe = '__storage_test__';
        localStorage.setItem(probe, probe);
        localStorage.removeItem(probe);
        // Only a positive result is remembered; individual operations still
        // guard against failures such as a full quota.
        knownAvailable = true;
        return true;
    } catch {
        return false;
    }
}

function isValidKey(key) {
    return typeof key === 'string' && key.trim() !== '';
}

/**
 * Reads and JSON-decodes a value.
 * @param {string} key
 * @param {*} defaultValue - Returned when the key is missing or unreadable
 */
export function get(key, defaultValue = null) {
    if (!isValidKey(key) || !isAvailable()) {
        return defaultValue;
    }

    try {
        const item = localStorage.getItem(key);
        return item === null ? defaultValue : safeJsonParse(item, defaultValue);
    } catch (error) {
        console.warn(`Storage.get: could not read "${key}":`, error.message);
        return defaultValue;
    }
}

/**
 * JSON-encodes and stores a value.
 * @returns {boolean} True when the value was stored
 */
export function set(key, value) {
    if (!isValidKey(key) || value === undefined || !isAvailable()) {
        return false;
    }

    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.warn(`Storage.set: could not store "${key}":`, error.message);
        return false;
    }
}

/**
 * @returns {boolean} True when the key was removed (or was already absent)
 */
export function remove(key) {
    if (!isValidKey(key) || !isAvailable()) {
        return false;
    }

    try {
        localStorage.removeItem(key);
        return true;
    } catch (error) {
        console.warn(`Storage.remove: could not remove "${key}":`, error.message);
        return false;
    }
}

const isId = id => typeof id === 'number' && !Number.isNaN(id);

/* ---------------------------------------------------------------- Favorites */

/** @returns {number[]} Favorite restaurant IDs, oldest first */
export function getFavorites() {
    const stored = get(STORAGE_KEYS.FAVORITES, []);
    return Array.isArray(stored) ? stored.filter(isId) : [];
}

/** @returns {boolean} True when the restaurant is (now) a favorite */
export function addFavorite(restaurantId) {
    if (!isId(restaurantId)) {
        return false;
    }
    const favorites = getFavorites();
    return favorites.includes(restaurantId) || set(STORAGE_KEYS.FAVORITES, [...favorites, restaurantId]);
}

/** @returns {boolean} True when the restaurant is (now) not a favorite */
export function removeFavorite(restaurantId) {
    if (!isId(restaurantId)) {
        return false;
    }
    const favorites = getFavorites();
    return !favorites.includes(restaurantId)
        || set(STORAGE_KEYS.FAVORITES, favorites.filter(id => id !== restaurantId));
}

export function isFavorite(restaurantId) {
    return isId(restaurantId) && getFavorites().includes(restaurantId);
}

/* ---------------------------------------------------------- Recent searches */

/** @returns {string[]} Most recent first */
export function getRecentSearches() {
    const stored = get(STORAGE_KEYS.RECENT_SEARCHES, []);
    return Array.isArray(stored) ? stored.filter(item => typeof item === 'string') : [];
}

/** Records a search, moving it to the front and capping the list. */
export function addRecentSearch(query) {
    if (typeof query !== 'string' || query.trim() === '') {
        return false;
    }
    const trimmed = query.trim();
    const searches = [trimmed, ...getRecentSearches().filter(item => item !== trimmed)];
    return set(STORAGE_KEYS.RECENT_SEARCHES, searches.slice(0, UI.MAX_RECENT_SEARCHES));
}

export function clearRecentSearches() {
    return set(STORAGE_KEYS.RECENT_SEARCHES, []);
}

/* -------------------------------------------------------------------- Notes */

function getMap(key) {
    const stored = get(key, {});
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
}

/** @returns {string} The user's note for a restaurant, or '' */
export function getNote(restaurantId) {
    if (!isId(restaurantId)) {
        return '';
    }
    const note = getMap(STORAGE_KEYS.NOTES)[restaurantId];
    return typeof note === 'string' ? note : '';
}

/** Saves a note; an empty note deletes it. */
export function setNote(restaurantId, note) {
    if (!isId(restaurantId) || typeof note !== 'string') {
        return false;
    }
    const notes = getMap(STORAGE_KEYS.NOTES);
    if (note.trim() === '') {
        delete notes[restaurantId];
    } else {
        notes[restaurantId] = note.trim();
    }
    return set(STORAGE_KEYS.NOTES, notes);
}

/* ------------------------------------------------------------------- Visits */

/** @returns {{count: number, lastVisited: string|null}} */
export function getVisit(restaurantId) {
    const empty = { count: 0, lastVisited: null };
    if (!isId(restaurantId)) {
        return empty;
    }
    const visit = getMap(STORAGE_KEYS.VISITS)[restaurantId];
    return visit && typeof visit.count === 'number' ? visit : empty;
}

/** Adds one visit, stamped with `date`. */
export function markVisited(restaurantId, date = new Date()) {
    if (!isId(restaurantId)) {
        return false;
    }
    const visits = getMap(STORAGE_KEYS.VISITS);
    visits[restaurantId] = {
        count: getVisit(restaurantId).count + 1,
        lastVisited: date.toISOString()
    };
    return set(STORAGE_KEYS.VISITS, visits);
}

/* ------------------------------------------------------------- Default view */

const DEFAULT_VIEW = Object.freeze({ defaultSort: DEFAULT_SORT, defaultCategory: 'all' });

/** @returns {{defaultSort: string, defaultCategory: string}} */
export function getDefaultView() {
    return { ...DEFAULT_VIEW, ...getMap(STORAGE_KEYS.DEFAULT_VIEW) };
}

export function setDefaultView(settings) {
    if (!settings || typeof settings !== 'object') {
        return false;
    }
    return set(STORAGE_KEYS.DEFAULT_VIEW, { ...getDefaultView(), ...settings });
}

/* -------------------------------------------------------------------- Theme */

/** @returns {'light'|'dark'|null} Null means "follow the system setting" */
export function getTheme() {
    const theme = get(STORAGE_KEYS.THEME, null);
    return theme === 'light' || theme === 'dark' ? theme : null;
}

export function setTheme(theme) {
    return theme === 'light' || theme === 'dark' ? set(STORAGE_KEYS.THEME, theme) : false;
}
