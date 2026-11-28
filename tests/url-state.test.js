/**
 * Unit tests for core/url-state.js and core/favorites.js
 */
import { jest } from '@jest/globals';
import { parseUrlState, buildQuery, hasFilterParams, restaurantUrl, writeUrlState } from '../js/core/url-state.js';
import { createFilters } from '../js/core/filters.js';
import * as Favorites from '../js/core/favorites.js';
import { STORAGE_KEYS } from '../js/config.js';

describe('url-state', () => {
    describe('buildQuery', () => {
        test('is empty for the default view', () => {
            expect(buildQuery({ filters: createFilters() }, 'rating')).toBe('');
        });

        test('writes only what differs from the defaults', () => {
            const filters = createFilters({
                search: 'taco',
                categories: ['pizza', 'deli'],
                dietary: ['vegan'],
                price: '$$',
                openNow: true,
                maxDistance: 0.5,
                sort: 'name'
            });

            expect(buildQuery({ filters, restaurantId: 7 }, 'rating'))
                .toBe('?q=taco&category=pizza,deli&dietary=vegan&price=2&open=1&within=0.5&sort=name&restaurant=7');
        });

        test('omits the sort when it matches the user\'s default sort', () => {
            expect(buildQuery({ filters: createFilters({ sort: 'name' }) }, 'name')).toBe('');
            expect(buildQuery({ filters: createFilters({ sort: 'rating' }) }, 'name')).toBe('?sort=rating');
        });
    });

    describe('parseUrlState', () => {
        test('returns defaults for an empty query', () => {
            expect(parseUrlState('', 'rating')).toEqual({ filters: createFilters(), restaurantId: null });
        });

        test('uses the supplied default sort when the URL has none', () => {
            expect(parseUrlState('', 'distance').filters.sort).toBe('distance');
            expect(parseUrlState('?sort=name', 'distance').filters.sort).toBe('name');
        });

        test('round-trips with buildQuery', () => {
            const state = {
                filters: createFilters({
                    search: 'fresh & hot',
                    categories: ['fast-food'],
                    dietary: ['gluten-free', 'halal'],
                    price: '$$$',
                    openNow: true,
                    maxDistance: 1.2,
                    sort: 'price-low'
                }),
                restaurantId: 3
            };
            expect(parseUrlState(buildQuery(state, 'rating'), 'rating')).toEqual(state);
        });

        test('ignores unknown and malformed values instead of failing', () => {
            const { filters, restaurantId } = parseUrlState(
                '?category=pizza,sushi-train&dietary=carnivore&price=9&sort=random&within=abc&open=yes&restaurant=seven',
                'rating'
            );

            expect(filters).toEqual(createFilters({ categories: ['pizza'] }));
            expect(restaurantId).toBeNull();
        });

        test('treats an out-of-range distance as "any distance"', () => {
            expect(parseUrlState('?within=2', 'rating').filters.maxDistance).toBeNull();
            expect(parseUrlState('?within=-1', 'rating').filters.maxDistance).toBeNull();
            expect(parseUrlState('?within=0.4', 'rating').filters.maxDistance).toBe(0.4);
        });
    });

    describe('hasFilterParams', () => {
        test('is false for an empty query or a restaurant link alone', () => {
            expect(hasFilterParams('')).toBe(false);
            expect(hasFilterParams('?restaurant=7')).toBe(false);
        });

        test('is true when any filter is present', () => {
            expect(hasFilterParams('?q=pizza')).toBe(true);
            expect(hasFilterParams('?restaurant=7&open=1')).toBe(true);
        });
    });

    describe('restaurantUrl', () => {
        // Regression: "Share" used to send the bare page address
        test('links straight to one restaurant, dropping unrelated filters', () => {
            expect(restaurantUrl(7, 'https://example.edu/lunch/?q=pizza&sort=name#top'))
                .toBe('https://example.edu/lunch/?restaurant=7');
        });
    });

    describe('writeUrlState', () => {
        test('updates the address bar in place', () => {
            const replaceState = jest.spyOn(history, 'replaceState');

            writeUrlState({ filters: createFilters({ search: 'deli' }), restaurantId: 10 }, 'rating');
            expect(location.search).toBe('?q=deli&restaurant=10');

            // Writing the same state again is a no-op
            writeUrlState({ filters: createFilters({ search: 'deli' }), restaurantId: 10 }, 'rating');
            expect(replaceState).toHaveBeenCalledTimes(1);

            writeUrlState({ filters: createFilters() }, 'rating');
            expect(location.search).toBe('');
        });
    });
});

describe('favorites', () => {
    test('toggling notifies subscribers with the new state', () => {
        const listener = jest.fn();
        const unsubscribe = Favorites.onFavoritesChange(listener);

        expect(Favorites.toggleFavorite(4)).toBe(true);
        expect(Favorites.isFavorite(4)).toBe(true);
        expect(listener).toHaveBeenLastCalledWith({ id: 4, isFavorite: true });

        expect(Favorites.toggleFavorite(4)).toBe(false);
        expect(Favorites.getFavorites()).toEqual([]);
        expect(listener).toHaveBeenLastCalledWith({ id: 4, isFavorite: false });

        unsubscribe();
        Favorites.toggleFavorite(4);
        expect(listener).toHaveBeenCalledTimes(2);
    });

    test('reports a failure when the change cannot be saved', () => {
        const listener = jest.fn();
        const unsubscribe = Favorites.onFavoritesChange(listener);
        const setItem = jest.spyOn(Object.getPrototypeOf(localStorage), 'setItem').mockImplementation(() => {
            throw new Error('full');
        });

        expect(Favorites.toggleFavorite(5)).toBeNull();
        expect(listener).toHaveBeenCalledWith({ id: 5, isFavorite: null, failed: true });

        setItem.mockRestore();
        unsubscribe();
    });

    test('refreshes when favorites change in another tab', () => {
        const listener = jest.fn();
        const unsubscribe = Favorites.onFavoritesChange(listener);
        const target = new EventTarget();
        Favorites.watchOtherTabs(target);

        const storageEvent = key => Object.assign(new Event('storage'), { key });
        target.dispatchEvent(storageEvent('unrelated_key'));
        expect(listener).not.toHaveBeenCalled();

        target.dispatchEvent(storageEvent(STORAGE_KEYS.FAVORITES));
        expect(listener).toHaveBeenCalledWith({ id: null, isFavorite: null });

        unsubscribe();
    });
});
