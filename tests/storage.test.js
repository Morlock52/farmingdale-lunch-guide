/**
 * Unit tests for services/storage.js
 */
import { jest } from '@jest/globals';
import * as Storage from '../js/services/storage.js';
import { STORAGE_KEYS } from '../js/config.js';

describe('Storage', () => {
    describe('isAvailable', () => {
        test('should return true when localStorage is available', () => {
            expect(Storage.isAvailable()).toBe(true);
        });
    });

    describe('get and set', () => {
        test('should store and retrieve data', () => {
            Storage.set('testKey', { value: 'test' });
            const result = Storage.get('testKey');
            expect(result).toEqual({ value: 'test' });
        });

        test('should return default value for non-existent key', () => {
            const result = Storage.get('nonExistent', 'default');
            expect(result).toBe('default');
        });

        test('should return null default for non-existent key', () => {
            const result = Storage.get('nonExistent');
            expect(result).toBeNull();
        });

        test('should handle invalid key', () => {
            const result = Storage.get('', 'default');
            expect(result).toBe('default');
        });

        test('should return false for invalid key in set', () => {
            const result = Storage.set('', 'value');
            expect(result).toBe(false);
        });
    });

    describe('remove', () => {
        test('should remove stored data', () => {
            Storage.set('testKey', 'value');
            Storage.remove('testKey');
            const result = Storage.get('testKey', 'default');
            expect(result).toBe('default');
        });

        test('should handle invalid key', () => {
            const result = Storage.remove('');
            expect(result).toBe(false);
        });
    });

    describe('getFavorites and setFavorites', () => {
        test('should return empty array when no favorites', () => {
            const favorites = Storage.getFavorites();
            expect(favorites).toEqual([]);
        });

        test('should add favorite', () => {
            Storage.addFavorite(1);
            const favorites = Storage.getFavorites();
            expect(favorites).toContain(1);
        });

        test('should not duplicate favorites', () => {
            Storage.addFavorite(1);
            Storage.addFavorite(1);
            const favorites = Storage.getFavorites();
            expect(favorites).toHaveLength(1);
        });

        test('should remove favorite', () => {
            Storage.addFavorite(1);
            Storage.addFavorite(2);
            Storage.removeFavorite(1);
            const favorites = Storage.getFavorites();
            expect(favorites).not.toContain(1);
            expect(favorites).toContain(2);
        });

        test('should handle invalid restaurant ID in addFavorite', () => {
            const result = Storage.addFavorite('invalid');
            expect(result).toBe(false);
        });

        test('should handle invalid restaurant ID in removeFavorite', () => {
            const result = Storage.removeFavorite('invalid');
            expect(result).toBe(false);
        });
    });

    describe('isFavorite', () => {
        test('should return true for favorite restaurant', () => {
            Storage.addFavorite(1);
            expect(Storage.isFavorite(1)).toBe(true);
        });

        test('should return false for non-favorite restaurant', () => {
            expect(Storage.isFavorite(999)).toBe(false);
        });

        test('should return false for invalid ID', () => {
            expect(Storage.isFavorite('invalid')).toBe(false);
        });
    });

    describe('recent searches', () => {
        test('adds searches most-recent-first and de-duplicates', () => {
            Storage.addRecentSearch('pizza');
            Storage.addRecentSearch('sushi');
            Storage.addRecentSearch('pizza');
            expect(Storage.getRecentSearches()).toEqual(['pizza', 'sushi']);
        });

        test('caps the list at five', () => {
            ['a', 'b', 'c', 'd', 'e', 'f'].forEach(query => Storage.addRecentSearch(query));
            expect(Storage.getRecentSearches()).toEqual(['f', 'e', 'd', 'c', 'b']);
        });

        test('ignores blank searches', () => {
            expect(Storage.addRecentSearch('   ')).toBe(false);
            expect(Storage.getRecentSearches()).toEqual([]);
        });

        test('clears', () => {
            Storage.addRecentSearch('thing');
            Storage.clearRecentSearches();
            expect(Storage.getRecentSearches()).toEqual([]);
        });
    });

    describe('notes', () => {
        test('saves and retrieves a trimmed note', () => {
            expect(Storage.setNote(1, '  Great hummus ')).toBe(true);
            expect(Storage.getNote(1)).toBe('Great hummus');
        });

        test('deletes a note when set to blank', () => {
            Storage.setNote(1, 'temp');
            Storage.setNote(1, '   ');
            expect(Storage.getNote(1)).toBe('');
        });

        test('returns an empty string for unknown or invalid restaurants', () => {
            expect(Storage.getNote(999)).toBe('');
            expect(Storage.getNote('1')).toBe('');
        });
    });

    describe('visits', () => {
        test('counts visits and records when the last one happened', () => {
            Storage.markVisited(2, new Date('2026-11-01T12:00:00Z'));
            Storage.markVisited(2, new Date('2026-11-20T12:00:00Z'));

            expect(Storage.getVisit(2)).toEqual({ count: 2, lastVisited: '2026-11-20T12:00:00.000Z' });
        });

        test('reports unvisited restaurants', () => {
            expect(Storage.getVisit(7)).toEqual({ count: 0, lastVisited: null });
            expect(Storage.getVisit('7')).toEqual({ count: 0, lastVisited: null });
        });
    });

    describe('default view', () => {
        test('has sensible defaults', () => {
            expect(Storage.getDefaultView()).toEqual({ defaultSort: 'rating', defaultCategory: 'all' });
        });

        test('merges saved settings', () => {
            Storage.setDefaultView({ defaultSort: 'name' });
            Storage.setDefaultView({ defaultCategory: 'pizza' });
            expect(Storage.getDefaultView()).toEqual({ defaultSort: 'name', defaultCategory: 'pizza' });
        });

        test('rejects non-objects', () => {
            expect(Storage.setDefaultView(null)).toBe(false);
        });
    });

    describe('theme', () => {
        test('is null until the user chooses, so the system setting applies', () => {
            expect(Storage.getTheme()).toBeNull();
        });

        test('stores light or dark only', () => {
            expect(Storage.setTheme('dark')).toBe(true);
            expect(Storage.getTheme()).toBe('dark');
            expect(Storage.setTheme('purple')).toBe(false);
            expect(Storage.getTheme()).toBe('dark');
        });
    });

    describe('resilience', () => {
        test('ignores corrupt stored data', () => {
            localStorage.setItem(STORAGE_KEYS.FAVORITES, '{not json');
            expect(Storage.getFavorites()).toEqual([]);

            localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify([1, 'two', null, 3]));
            expect(Storage.getFavorites()).toEqual([1, 3]);

            localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(['array', 'not', 'map']));
            expect(Storage.getNote(1)).toBe('');
        });

        test('reports failure instead of throwing when storage is full', () => {
            const setItem = jest.spyOn(Object.getPrototypeOf(localStorage), 'setItem').mockImplementation(() => {
                throw new DOMException('Quota exceeded', 'QuotaExceededError');
            });

            expect(Storage.set('key', 'value')).toBe(false);
            expect(Storage.addFavorite(5)).toBe(false);
            expect(Storage.setNote(1, 'note')).toBe(false);

            setItem.mockRestore();
        });

        test('falls back to defaults when storage cannot be read', () => {
            Storage.addFavorite(1);
            const getItem = jest.spyOn(Object.getPrototypeOf(localStorage), 'getItem').mockImplementation(() => {
                throw new Error('SecurityError');
            });

            expect(Storage.get('anything', 'fallback')).toBe('fallback');
            expect(Storage.getFavorites()).toEqual([]);
            expect(Storage.isFavorite(1)).toBe(false);

            getItem.mockRestore();
        });

        test('does not store undefined', () => {
            expect(Storage.set('key', undefined)).toBe(false);
        });
    });
});
