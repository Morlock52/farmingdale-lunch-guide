/**
 * Pure filtering and sorting logic. Nothing here touches the DOM, storage or
 * the clock (the current time is passed in), so it is fully unit-testable.
 */
import { CATEGORIES, DIETARY_OPTIONS, PRICE_RANGES, SORT_OPTIONS, DEFAULT_SORT, labelFor, isOption } from '../config.js';
import { isOpenAt } from '../lib/schedule.js';

/**
 * @typedef {Object} Filters
 * @property {string[]} categories - Category values; empty means all
 * @property {string[]} dietary - Dietary tags that must ALL be offered; empty means none required
 * @property {string} price - '$' | '$$' | '$$$' | 'all'
 * @property {string} sort - One of SORT_OPTIONS
 * @property {string} search - Free-text query
 * @property {boolean} openNow - Only restaurants open at the supplied time
 * @property {number|null} maxDistance - Miles; null means any distance
 */

/** @returns {Filters} */
export function createFilters(overrides = {}) {
    return {
        categories: [],
        dietary: [],
        price: 'all',
        sort: DEFAULT_SORT,
        search: '',
        openNow: false,
        maxDistance: null,
        ...overrides
    };
}

const withoutAll = values => (Array.isArray(values) ? values.filter(value => value !== 'all') : []);

/**
 * Free-text search across everything a person might type: name, cuisine,
 * description, address, menu items and dietary options.
 */
export function searchRestaurants(query, restaurants) {
    if (!Array.isArray(restaurants)) {
        return [];
    }
    if (typeof query !== 'string') {
        return restaurants;
    }

    const needle = query.toLowerCase().trim();
    if (needle === '') {
        return restaurants;
    }

    return restaurants.filter(restaurant => {
        const haystack = [
            restaurant.name,
            restaurant.category,
            labelFor(CATEGORIES, restaurant.category),
            restaurant.description,
            restaurant.address,
            ...(restaurant.menuHighlights || []).map(item => item?.name),
            ...(restaurant.dietaryTags || []).map(tag => labelFor(DIETARY_OPTIONS, tag))
        ];
        return haystack.some(field => typeof field === 'string' && field.toLowerCase().includes(needle));
    });
}

/** Keeps restaurants in ANY of the given categories. */
export function filterByCategories(categories, restaurants) {
    if (!Array.isArray(restaurants)) {
        return [];
    }
    const wanted = withoutAll(categories).map(category => category.toLowerCase());
    if (wanted.length === 0) {
        return restaurants;
    }
    return restaurants.filter(restaurant => wanted.includes(String(restaurant.category).toLowerCase()));
}

/** Keeps restaurants with exactly this price level. Unknown levels are ignored. */
export function filterByPrice(priceRange, restaurants) {
    if (!Array.isArray(restaurants)) {
        return [];
    }
    if (!isOption(PRICE_RANGES, priceRange)) {
        return restaurants;
    }
    return restaurants.filter(restaurant => restaurant.price === priceRange);
}

/**
 * Keeps restaurants that cater to ALL of the given dietary needs — someone who
 * selects both "Vegan" and "Gluten-Free" needs a place offering both.
 */
export function filterByDietary(tags, restaurants) {
    if (!Array.isArray(restaurants)) {
        return [];
    }
    const required = withoutAll(tags).map(tag => tag.toLowerCase());
    if (required.length === 0) {
        return restaurants;
    }
    return restaurants.filter(restaurant => (
        Array.isArray(restaurant.dietaryTags) && required.every(tag => restaurant.dietaryTags.includes(tag))
    ));
}

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
const byRating = (a, b) => (b.rating || 0) - (a.rating || 0);
const distanceOf = restaurant => (typeof restaurant.distanceMiles === 'number' ? restaurant.distanceMiles : Infinity);
const priceOf = restaurant => String(restaurant.price || '').length;

const COMPARATORS = {
    rating: byRating,
    distance: (a, b) => distanceOf(a) - distanceOf(b),
    'price-low': (a, b) => priceOf(a) - priceOf(b),
    'price-high': (a, b) => priceOf(b) - priceOf(a),
    name: byName
};

/**
 * Returns a sorted copy. Ties are broken by rating, then name, so the order
 * is always deterministic.
 */
export function sortRestaurants(restaurants, sortBy = DEFAULT_SORT) {
    if (!Array.isArray(restaurants)) {
        return [];
    }
    const primary = COMPARATORS[sortBy] || COMPARATORS[DEFAULT_SORT];
    return [...restaurants].sort((a, b) => primary(a, b) || byRating(a, b) || byName(a, b));
}

/**
 * Applies every filter and the sort order.
 * @param {Object[]} restaurants
 * @param {Filters} filters
 * @param {Date} [now] - Used for the "open now" filter
 * @returns {Object[]} A new, sorted array
 */
export function applyFilters(restaurants, filters, now = new Date()) {
    if (!Array.isArray(restaurants)) {
        return [];
    }

    const f = createFilters(filters);
    let result = filterByCategories(f.categories, restaurants);
    result = filterByDietary(f.dietary, result);
    result = filterByPrice(f.price, result);

    if (f.openNow) {
        result = result.filter(restaurant => isOpenAt(restaurant.schedule, now));
    }
    if (typeof f.maxDistance === 'number' && Number.isFinite(f.maxDistance)) {
        result = result.filter(restaurant => distanceOf(restaurant) <= f.maxDistance);
    }

    result = searchRestaurants(f.search, result);
    return sortRestaurants(result, f.sort);
}

/**
 * Lists the active (non-default) filters for display as removable chips.
 * Sort order is a presentation choice, not a filter, so it is not included.
 * @returns {{type: string, value: string, label: string}[]}
 */
export function describeFilters(filters) {
    const f = createFilters(filters);
    const chips = [];

    withoutAll(f.categories).forEach(value => {
        chips.push({ type: 'category', value, label: labelFor(CATEGORIES, value) });
    });
    withoutAll(f.dietary).forEach(value => {
        chips.push({ type: 'dietary', value, label: labelFor(DIETARY_OPTIONS, value) });
    });
    if (isOption(PRICE_RANGES, f.price)) {
        chips.push({ type: 'price', value: f.price, label: `Price: ${f.price}` });
    }
    if (f.openNow) {
        chips.push({ type: 'openNow', value: 'true', label: 'Open now' });
    }
    if (typeof f.maxDistance === 'number' && Number.isFinite(f.maxDistance)) {
        chips.push({ type: 'distance', value: String(f.maxDistance), label: `Within ${f.maxDistance.toFixed(1)} mi` });
    }
    if (f.search.trim() !== '') {
        chips.push({ type: 'search', value: f.search, label: `“${f.search.trim()}”` });
    }

    return chips;
}

/**
 * Returns a copy of `filters` with one active filter removed.
 * @param {Filters} filters
 * @param {string} type - A chip type from {@link describeFilters}
 * @param {string} [value] - Which category / dietary tag to remove
 */
export function removeFilter(filters, type, value) {
    const f = createFilters(filters);
    switch (type) {
    case 'category':
        return { ...f, categories: f.categories.filter(category => category !== value) };
    case 'dietary':
        return { ...f, dietary: f.dietary.filter(tag => tag !== value) };
    case 'price':
        return { ...f, price: 'all' };
    case 'openNow':
        return { ...f, openNow: false };
    case 'distance':
        return { ...f, maxDistance: null };
    case 'search':
        return { ...f, search: '' };
    default:
        return f;
    }
}

/** Resets every filter while keeping the chosen sort order. */
export function clearFilters(filters) {
    return createFilters({ sort: createFilters(filters).sort });
}

/** Coerces arbitrary input into a valid sort value. */
export function normalizeSort(value, fallback = DEFAULT_SORT) {
    return isOption(SORT_OPTIONS, value) ? value : fallback;
}
