/**
 * Application configuration: the single source of truth for storage keys,
 * tunables and the option lists shown in the UI.
 */

function deepFreeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.values(value).forEach(deepFreeze);
        Object.freeze(value);
    }
    return value;
}

/** localStorage keys. Changing a value orphans data users already saved. */
export const STORAGE_KEYS = deepFreeze({
    FAVORITES: 'farmingdale_lunch_favorites',
    THEME: 'farmingdale_lunch_theme',
    RECENT_SEARCHES: 'farmingdale_lunch_recent_searches',
    NOTES: 'farmingdale_lunch_notes',
    VISITS: 'farmingdale_lunch_visits',
    DEFAULT_VIEW: 'farmingdale_lunch_default_view'
});

export const UI = deepFreeze({
    DEBOUNCE_MS: 300,
    TOAST_MS: 3000,
    PAGE_SIZE: 6,
    MAX_RECENT_SEARCHES: 5,
    MAX_COMPARE: 3,
    WALKING_SPEED_MPH: 3,
    BACK_TO_TOP_THRESHOLD: 300,
    MAX_DISTANCE_MILES: 2,
    CLOSING_SOON_MINUTES: 30
});

export const API = deepFreeze({
    DATA_URL: new URL('../data/restaurants.json', import.meta.url).href,
    TIMEOUT_MS: 8000,
    MAX_RETRIES: 2,
    RETRY_DELAY_MS: 600,
    RETRYABLE_ERRORS: ['NETWORK_ERROR', 'TIMEOUT', 'SERVICE_UNAVAILABLE']
});

export const CATEGORIES = deepFreeze([
    { value: 'pizza', label: 'Pizza' },
    { value: 'deli', label: 'Deli' },
    { value: 'asian', label: 'Asian' },
    { value: 'fast-food', label: 'Fast Food' },
    { value: 'cafe', label: 'Cafe' }
]);

export const DIETARY_OPTIONS = deepFreeze([
    { value: 'vegetarian', label: 'Vegetarian' },
    { value: 'vegan', label: 'Vegan' },
    { value: 'halal', label: 'Halal' },
    { value: 'gluten-free', label: 'Gluten-Free' }
]);

export const PRICE_RANGES = deepFreeze([
    { value: '$', label: '$ (Under $10)' },
    { value: '$$', label: '$$ ($10-$20)' },
    { value: '$$$', label: '$$$ (Over $20)' }
]);

export const SORT_OPTIONS = deepFreeze([
    { value: 'rating', label: 'Highest Rated' },
    { value: 'distance', label: 'Nearest' },
    { value: 'price-low', label: 'Price: Low to High' },
    { value: 'price-high', label: 'Price: High to Low' },
    { value: 'name', label: 'Name (A-Z)' }
]);

export const DEFAULT_SORT = 'rating';

export const ERROR_MESSAGES = deepFreeze({
    DATA_SOURCE_UNAVAILABLE: 'Unable to load restaurant data. Please refresh the page.',
    INVALID_DATA_FORMAT: 'Restaurant data is corrupted. Please contact support.',
    NO_VALID_DATA: 'No restaurants available at this time.',
    NOT_FOUND: 'Restaurant not found.',
    NETWORK_ERROR: 'Network error. Please check your connection.',
    TIMEOUT: 'Request timed out. Please try again.',
    SERVICE_UNAVAILABLE: 'The restaurant service is temporarily unavailable. Please try again.',
    UNEXPECTED_ERROR: 'An unexpected error occurred. Please try again.'
});

/**
 * Looks up the display label for an option value.
 * @param {{value: string, label: string}[]} options
 * @param {string} value
 * @returns {string} The label, or the raw value when it is not a known option
 */
export function labelFor(options, value) {
    return options.find(option => option.value === value)?.label ?? String(value ?? '');
}

/** True when `value` is one of the option values. */
export function isOption(options, value) {
    return options.some(option => option.value === value);
}
