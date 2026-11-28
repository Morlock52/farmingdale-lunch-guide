/**
 * Unit tests for core/filters.js (search, filtering, sorting)
 */
import { readFileSync } from 'node:fs';
import * as Filters from '../js/core/filters.js';

const { restaurants: DATA } = JSON.parse(readFileSync(new URL('../data/restaurants.json', import.meta.url), 'utf8'));
const ids = list => list.map(r => r.id);
const names = list => list.map(r => r.name);

describe('Filters', () => {
    describe('searchRestaurants', () => {
        const restaurants = [
            { id: 1, name: 'Pizza Place', category: 'pizza', description: 'Great pizza', address: '123 Main St' },
            { id: 2, name: 'Sushi Bar', category: 'asian', description: 'Fresh sushi', address: '456 Oak Ave' },
            { id: 3, name: 'Burger Joint', category: 'fast-food', description: 'Juicy burgers', address: '789 Elm St' }
        ];

        test('should find restaurants by name', () => {
            const result = Filters.searchRestaurants('pizza', restaurants);
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Pizza Place');
        });

        test('should find restaurants by category', () => {
            const result = Filters.searchRestaurants('asian', restaurants);
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Sushi Bar');
        });

        test('should find restaurants by description', () => {
            const result = Filters.searchRestaurants('fresh', restaurants);
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Sushi Bar');
        });

        test('should be case insensitive', () => {
            const result = Filters.searchRestaurants('PIZZA', restaurants);
            expect(result).toHaveLength(1);
        });

        test('should return all restaurants for empty query', () => {
            const result = Filters.searchRestaurants('', restaurants);
            expect(result).toHaveLength(3);
        });

        test('should return empty array for no matches', () => {
            const result = Filters.searchRestaurants('mexican', restaurants);
            expect(result).toHaveLength(0);
        });

        test('should handle invalid query type', () => {
            const result = Filters.searchRestaurants(123, restaurants);
            expect(result).toEqual(restaurants);
        });

        test('should handle invalid restaurants array', () => {
            const result = Filters.searchRestaurants('pizza', null);
            expect(result).toEqual([]);
        });

        test('finds by address and by the category label people actually type', () => {
            expect(ids(Filters.searchRestaurants('oak ave', restaurants))).toEqual([2]);
            expect(ids(Filters.searchRestaurants('fast food', restaurants))).toEqual([3]);
        });

        // Regression: search only looked at name/category/description/address
        test('finds by menu item and dietary option', () => {
            expect(names(Filters.searchRestaurants('burrito', DATA))).toEqual(['Taco Town']);
            expect(names(Filters.searchRestaurants('tiramisu', DATA))).toEqual(["Napoli's Pizzeria"]);
            expect(ids(Filters.searchRestaurants('halal', DATA))).toEqual([9]);
        });
    });

    describe('filterByPrice', () => {
        const restaurants = [
            { id: 1, name: 'Cheap', price: '$' },
            { id: 2, name: 'Medium', price: '$$' },
            { id: 3, name: 'Expensive', price: '$$$' }
        ];

        test('should filter by price', () => {
            const result = Filters.filterByPrice('$$', restaurants);
            expect(result).toHaveLength(1);
            expect(result[0].price).toBe('$$');
        });

        test('should return all for "all" price', () => {
            const result = Filters.filterByPrice('all', restaurants);
            expect(result).toHaveLength(3);
        });

        test('should return all for invalid price', () => {
            const result = Filters.filterByPrice('$$$$', restaurants);
            expect(result).toHaveLength(3);
        });

        test('should handle invalid restaurants array', () => {
            const result = Filters.filterByPrice('$', null);
            expect(result).toEqual([]);
        });
    });

    describe('filterByCategories', () => {
        test('keeps restaurants in any of the chosen categories', () => {
            expect(ids(Filters.filterByCategories(['pizza', 'deli'], DATA)).sort((a, b) => a - b)).toEqual([1, 3, 7, 10]);
        });

        test('is case insensitive', () => {
            expect(Filters.filterByCategories(['PIZZA'], DATA)).toHaveLength(2);
        });

        test('treats an empty list or "all" as no restriction', () => {
            expect(Filters.filterByCategories([], DATA)).toHaveLength(DATA.length);
            expect(Filters.filterByCategories(['all'], DATA)).toHaveLength(DATA.length);
            expect(Filters.filterByCategories(undefined, DATA)).toHaveLength(DATA.length);
        });

        test('handles an invalid restaurants array', () => {
            expect(Filters.filterByCategories(['pizza'], null)).toEqual([]);
        });
    });

    describe('filterByDietary', () => {
        const restaurants = [
            { id: 1, dietaryTags: ['vegetarian', 'vegan'] },
            { id: 2, dietaryTags: ['gluten-free'] },
            { id: 3, dietaryTags: ['vegan', 'gluten-free'] },
            { id: 4, dietaryTags: [] },
            { id: 5 }
        ];

        test('filters by a single need', () => {
            expect(ids(Filters.filterByDietary(['vegan'], restaurants))).toEqual([1, 3]);
        });

        // Someone who needs vegan AND gluten-free food needs a place offering both
        test('requires every selected need', () => {
            expect(ids(Filters.filterByDietary(['vegan', 'gluten-free'], restaurants))).toEqual([3]);
        });

        test('treats an empty list or "all" as no restriction', () => {
            expect(Filters.filterByDietary([], restaurants)).toHaveLength(5);
            expect(Filters.filterByDietary(['all'], restaurants)).toHaveLength(5);
        });

        test('handles an invalid restaurants array', () => {
            expect(Filters.filterByDietary(['vegan'], null)).toEqual([]);
        });
    });

    describe('sortRestaurants', () => {
        test('sorts by rating, highest first', () => {
            const ratings = Filters.sortRestaurants(DATA, 'rating').map(r => r.rating);
            expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
            expect(ratings[0]).toBe(4.9);
        });

        test('sorts by distance, nearest first', () => {
            expect(names(Filters.sortRestaurants(DATA, 'distance')).slice(0, 2)).toEqual(['The Study Cafe', 'Campus Pizza']);
        });

        test('sorts by name', () => {
            const sorted = names(Filters.sortRestaurants(DATA, 'name'));
            expect(sorted).toEqual([...sorted].sort((a, b) => a.localeCompare(b)));
        });

        test('sorts by price in both directions', () => {
            const low = Filters.sortRestaurants(DATA, 'price-low').map(r => r.price.length);
            const high = Filters.sortRestaurants(DATA, 'price-high').map(r => r.price.length);
            expect(low).toEqual([...low].sort((a, b) => a - b));
            expect(high).toEqual([...high].sort((a, b) => b - a));
        });

        test('breaks ties by rating, then name, so the order is deterministic', () => {
            const tied = [
                { id: 1, name: 'Zed', price: '$', rating: 4.0 },
                { id: 2, name: 'Alpha', price: '$', rating: 4.0 },
                { id: 3, name: 'Mid', price: '$', rating: 4.5 }
            ];
            expect(names(Filters.sortRestaurants(tied, 'price-low'))).toEqual(['Mid', 'Alpha', 'Zed']);
            expect(names(Filters.sortRestaurants([...tied].reverse(), 'price-low'))).toEqual(['Mid', 'Alpha', 'Zed']);
        });

        test('falls back to rating for an unknown sort and does not mutate its input', () => {
            const input = [...DATA];
            const sorted = Filters.sortRestaurants(input, 'nonsense');
            expect(sorted[0].rating).toBe(4.9);
            expect(input).toEqual(DATA);
        });

        test('puts restaurants with an unknown distance last', () => {
            const list = [{ id: 1, name: 'Unknown' }, { id: 2, name: 'Near', distanceMiles: 0.1 }];
            expect(ids(Filters.sortRestaurants(list, 'distance'))).toEqual([2, 1]);
        });
    });

    describe('applyFilters', () => {
        const wednesdayLunch = new Date(2026, 10, 25, 12, 30);
        const sundayLunch = new Date(2026, 10, 22, 12, 30);

        test('returns everything, sorted by rating, with default filters', () => {
            const result = Filters.applyFilters(DATA, Filters.createFilters());
            expect(result).toHaveLength(DATA.length);
            expect(result[0].name).toBe("Tony's Italian Deli");
        });

        test('combines filters', () => {
            const result = Filters.applyFilters(DATA, Filters.createFilters({
                categories: ['cafe', 'deli'],
                dietary: ['gluten-free'],
                maxDistance: 0.3,
                sort: 'distance'
            }));
            expect(names(result)).toEqual(['The Study Cafe', 'Main Street Deli', 'Greenleaf Salads']);
        });

        test('filters by distance inclusively', () => {
            const result = Filters.applyFilters(DATA, Filters.createFilters({ maxDistance: 0.3 }));
            expect(result).toHaveLength(4);
            result.forEach(r => expect(r.distanceMiles).toBeLessThanOrEqual(0.3));
        });

        test('"open now" uses the supplied time', () => {
            const open = when => ids(Filters.applyFilters(DATA, Filters.createFilters({ openNow: true }), when))
                .sort((a, b) => a - b);

            expect(open(wednesdayLunch)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
            // Sunday: the weekday-only and Mon-Sat places are closed
            expect(open(sundayLunch)).toEqual([1, 2, 5, 6, 7, 8]);
            expect(open(new Date(2026, 10, 25, 23, 30))).toEqual([]);
        });

        test('tolerates partial or missing filters', () => {
            expect(Filters.applyFilters(DATA, { search: 'pizza' }).length).toBeGreaterThan(0);
            expect(Filters.applyFilters(DATA, undefined)).toHaveLength(DATA.length);
            expect(Filters.applyFilters(null, Filters.createFilters())).toEqual([]);
        });
    });

    describe('describeFilters / removeFilter / clearFilters', () => {
        const active = Filters.createFilters({
            categories: ['pizza', 'deli'],
            dietary: ['vegan'],
            price: '$$',
            openNow: true,
            maxDistance: 0.5,
            search: ' taco ',
            sort: 'name'
        });

        test('describes nothing when no filter is active', () => {
            expect(Filters.describeFilters(Filters.createFilters({ sort: 'name' }))).toEqual([]);
        });

        test('describes each active filter with a readable label', () => {
            expect(Filters.describeFilters(active).map(chip => chip.label)).toEqual([
                'Pizza', 'Deli', 'Vegan', 'Price: $$', 'Open now', 'Within 0.5 mi', '“taco”'
            ]);
        });

        test('removes one filter at a time', () => {
            expect(Filters.removeFilter(active, 'category', 'pizza').categories).toEqual(['deli']);
            expect(Filters.removeFilter(active, 'dietary', 'vegan').dietary).toEqual([]);
            expect(Filters.removeFilter(active, 'price').price).toBe('all');
            expect(Filters.removeFilter(active, 'openNow').openNow).toBe(false);
            expect(Filters.removeFilter(active, 'distance').maxDistance).toBeNull();
            expect(Filters.removeFilter(active, 'search').search).toBe('');
            expect(Filters.removeFilter(active, 'unknown')).toEqual(active);
        });

        test('removing every described filter leaves none active', () => {
            const cleared = Filters.describeFilters(active)
                .reduce((filters, chip) => Filters.removeFilter(filters, chip.type, chip.value), active);
            expect(Filters.describeFilters(cleared)).toEqual([]);
        });

        test('clearing keeps the sort order', () => {
            expect(Filters.clearFilters(active)).toEqual(Filters.createFilters({ sort: 'name' }));
        });
    });

    describe('normalizeSort', () => {
        test('accepts known values and falls back otherwise', () => {
            expect(Filters.normalizeSort('distance')).toBe('distance');
            expect(Filters.normalizeSort('bogus')).toBe('rating');
            expect(Filters.normalizeSort(undefined, 'name')).toBe('name');
        });
    });
});
