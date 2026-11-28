/**
 * Keeps the filters and the open restaurant in the URL query string, so a
 * view survives a reload and can be shared as a link.
 *
 *   ?q=pizza&category=pizza,deli&dietary=vegan&price=2&open=1&within=0.5&sort=name&restaurant=7
 */
import { CATEGORIES, DIETARY_OPTIONS, PRICE_RANGES, UI, isOption } from '../config.js';
import { createFilters, normalizeSort } from './filters.js';

const PRICE_BY_LEVEL = { 1: '$', 2: '$$', 3: '$$$' };

const listParam = (params, name, options) => (params.get(name) || '')
    .split(',')
    .map(value => value.trim())
    .filter(value => isOption(options, value));

const FILTER_PARAMS = ['q', 'category', 'dietary', 'price', 'open', 'within', 'sort'];

/** True when the query string sets any filter (the `restaurant` param alone does not count). */
export function hasFilterParams(search) {
    const params = new URLSearchParams(search);
    return FILTER_PARAMS.some(name => params.has(name));
}

/**
 * Parses a query string. Unknown or malformed values are ignored.
 * @param {string} search - e.g. `location.search`
 * @param {string} defaultSort - Sort order to use when the URL has none
 * @returns {{filters: import('./filters.js').Filters, restaurantId: number|null}}
 */
export function parseUrlState(search, defaultSort) {
    const params = new URLSearchParams(search);

    const within = Number.parseFloat(params.get('within'));
    const restaurantId = Number.parseInt(params.get('restaurant'), 10);
    const price = PRICE_BY_LEVEL[params.get('price')];

    return {
        filters: createFilters({
            categories: listParam(params, 'category', CATEGORIES),
            dietary: listParam(params, 'dietary', DIETARY_OPTIONS),
            price: isOption(PRICE_RANGES, price) ? price : 'all',
            sort: normalizeSort(params.get('sort'), normalizeSort(defaultSort)),
            search: (params.get('q') || '').trim(),
            openNow: params.get('open') === '1',
            maxDistance: within > 0 && within < UI.MAX_DISTANCE_MILES ? within : null
        }),
        restaurantId: Number.isInteger(restaurantId) ? restaurantId : null
    };
}

/**
 * Serialises state to a query string, omitting anything at its default.
 * @returns {string} Query string including the leading "?", or '' when empty
 */
export function buildQuery({ filters, restaurantId = null }, defaultSort) {
    const f = createFilters(filters);
    const params = new URLSearchParams();

    if (f.search.trim()) {
        params.set('q', f.search.trim());
    }
    if (f.categories.length) {
        params.set('category', f.categories.join(','));
    }
    if (f.dietary.length) {
        params.set('dietary', f.dietary.join(','));
    }
    if (isOption(PRICE_RANGES, f.price)) {
        params.set('price', String(f.price.length));
    }
    if (f.openNow) {
        params.set('open', '1');
    }
    if (typeof f.maxDistance === 'number' && Number.isFinite(f.maxDistance)) {
        params.set('within', String(f.maxDistance));
    }
    if (f.sort !== normalizeSort(defaultSort)) {
        params.set('sort', f.sort);
    }
    if (Number.isInteger(restaurantId)) {
        params.set('restaurant', String(restaurantId));
    }

    const query = params.toString().replace(/%2C/g, ',');
    return query ? `?${query}` : '';
}

/** Updates the address bar without adding a history entry. */
export function writeUrlState(state, defaultSort) {
    const url = `${location.pathname}${buildQuery(state, defaultSort)}${location.hash}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) {
        history.replaceState(history.state, '', url);
    }
}

/** A shareable link that opens one restaurant, independent of current filters. */
export function restaurantUrl(restaurantId, base = location.href) {
    const url = new URL(base);
    url.search = `?restaurant=${restaurantId}`;
    url.hash = '';
    return url.href;
}
