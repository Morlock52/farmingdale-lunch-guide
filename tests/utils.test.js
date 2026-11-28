/**
 * Unit tests for lib/utils.js and rating formatting
 */
import { jest } from '@jest/globals';
import { safeJsonParse, debounce, escapeHtml, validateRestaurant } from '../js/lib/utils.js';
import { formatRating } from '../js/lib/format.js';

describe('Utils', () => {
    describe('safeJsonParse', () => {
        test('should parse valid JSON string', () => {
            const result = safeJsonParse('{"name": "test"}', {});
            expect(result).toEqual({ name: 'test' });
        });

        test('should return default value for invalid JSON', () => {
            const result = safeJsonParse('invalid json', { default: true });
            expect(result).toEqual({ default: true });
        });

        test('should return default value for non-string input', () => {
            const result = safeJsonParse(123, 'default');
            expect(result).toBe('default');
        });

        test('should return default value for empty string', () => {
            const result = safeJsonParse('', 'default');
            expect(result).toBe('default');
        });

        test('should handle null default value', () => {
            const result = safeJsonParse('invalid');
            expect(result).toBeNull();
        });
    });

    describe('escapeHtml', () => {
        test('should escape HTML characters', () => {
            const result = escapeHtml('<script>alert("xss")</script>');
            expect(result).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
        });

        test('should escape ampersand', () => {
            const result = escapeHtml('Tom & Jerry');
            expect(result).toBe('Tom &amp; Jerry');
        });

        test('should escape quotes', () => {
            const result = escapeHtml("It's a \"test\"");
            expect(result).toBe('It&#39;s a &quot;test&quot;');
        });

        test('should return empty string for null', () => {
            const result = escapeHtml(null);
            expect(result).toBe('');
        });

        test('should return empty string for undefined', () => {
            const result = escapeHtml(undefined);
            expect(result).toBe('');
        });

        test('should convert numbers to string', () => {
            const result = escapeHtml(123);
            expect(result).toBe('123');
        });
    });

    describe('validateRestaurant', () => {
        const validRestaurant = {
            id: 1,
            name: 'Test Restaurant',
            category: 'pizza',
            price: '$$',
            rating: 4.5
        };

        test('should validate correct restaurant data', () => {
            const result = validateRestaurant(validRestaurant);
            expect(result.valid).toBe(true);
            expect(result.errors).toHaveLength(0);
        });

        test('should fail for null input', () => {
            const result = validateRestaurant(null);
            expect(result.valid).toBe(false);
            expect(result.errors).toContain('Restaurant data must be an object');
        });

        test('should fail for missing required fields', () => {
            const result = validateRestaurant({ id: 1 });
            expect(result.valid).toBe(false);
            expect(result.errors).toContain('Missing required field: name');
            expect(result.errors).toContain('Missing required field: category');
            expect(result.errors).toContain('Missing required field: price');
        });

        test('should fail for invalid id type', () => {
            const result = validateRestaurant({ ...validRestaurant, id: 'abc' });
            expect(result.valid).toBe(false);
            expect(result.errors).toContain('Field "id" must be a number');
        });

        test('should fail for invalid rating range', () => {
            const result = validateRestaurant({ ...validRestaurant, rating: 10 });
            expect(result.valid).toBe(false);
            expect(result.errors).toContain('Field "rating" must be a number between 0 and 5');
        });

        test('should accept rating of 0', () => {
            const result = validateRestaurant({ ...validRestaurant, rating: 0 });
            expect(result.valid).toBe(true);
        });

        test('should accept rating of 5', () => {
            const result = validateRestaurant({ ...validRestaurant, rating: 5 });
            expect(result.valid).toBe(true);
        });
    });

    describe('formatRating', () => {
        test('should format rating with stars', () => {
            const result = formatRating(4.5);
            expect(result).toContain('4.5');
            expect(result).toContain('\u2605');
        });

        test('should return N/A for invalid rating', () => {
            const result = formatRating('invalid');
            expect(result).toBe('N/A');
        });

        test('should return N/A for NaN', () => {
            const result = formatRating(NaN);
            expect(result).toBe('N/A');
        });

        test('should clamp rating below 0', () => {
            const result = formatRating(-1);
            expect(result).toContain('0.0');
        });

        test('should clamp rating above 5', () => {
            const result = formatRating(6);
            expect(result).toContain('5.0');
        });

        test('should format whole number rating', () => {
            const result = formatRating(4);
            expect(result).toContain('4.0');
        });
    });

    describe('debounce', () => {
        const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

        test('should delay function execution', async () => {
            const mockFn = jest.fn();
            const debouncedFn = debounce(mockFn, 50);

            debouncedFn();
            expect(mockFn).not.toHaveBeenCalled();

            await delay(100);
            expect(mockFn).toHaveBeenCalledTimes(1);
        });

        test('should only call once for multiple rapid calls', async () => {
            const mockFn = jest.fn();
            const debouncedFn = debounce(mockFn, 50);

            debouncedFn();
            debouncedFn();
            debouncedFn();

            await delay(100);
            expect(mockFn).toHaveBeenCalledTimes(1);
        });

        test('should return empty function for non-function input', () => {
            const result = debounce('not a function', 50);
            expect(typeof result).toBe('function');
            result();
        });

        test('should use default wait time for invalid wait', async () => {
            const mockFn = jest.fn();
            const debouncedFn = debounce(mockFn, -100);

            debouncedFn();
            await delay(350); // Default is 300ms
            expect(mockFn).toHaveBeenCalledTimes(1);
        });
    });
});
