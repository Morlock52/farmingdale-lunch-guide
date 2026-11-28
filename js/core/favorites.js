/**
 * Favorites with change notifications, so every view showing a favorite
 * (cards, the detail dialog, the favorites list) stays in sync from one place.
 */
import { STORAGE_KEYS } from '../config.js';
import * as Storage from '../services/storage.js';

const listeners = new Set();

function notify(change) {
    listeners.forEach(listener => listener(change));
}

/**
 * Subscribes to favorite changes.
 * @param {(change: {id: number|null, isFavorite: boolean|null, failed?: boolean}) => void} listener
 *        `id` is null when the whole list changed (for example in another tab);
 *        `failed` is set when a change could not be saved.
 * @returns {() => void} Unsubscribe function
 */
export function onFavoritesChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const isFavorite = Storage.isFavorite;
export const getFavorites = Storage.getFavorites;

/**
 * Flips a restaurant's favorite state.
 * @returns {boolean|null} The new state, or null when it could not be saved
 */
export function toggleFavorite(restaurantId) {
    const wasFavorite = Storage.isFavorite(restaurantId);
    const saved = wasFavorite ? Storage.removeFavorite(restaurantId) : Storage.addFavorite(restaurantId);
    if (!saved) {
        notify({ id: restaurantId, isFavorite: null, failed: true });
        return null;
    }
    notify({ id: restaurantId, isFavorite: !wasFavorite });
    return !wasFavorite;
}

/** Keeps this tab in sync when favorites change in another tab. */
export function watchOtherTabs(target = globalThis) {
    target.addEventListener?.('storage', event => {
        if (event.key === STORAGE_KEYS.FAVORITES || event.key === null) {
            notify({ id: null, isFavorite: null });
        }
    });
}
