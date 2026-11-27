/**
 * Unit tests for services/api.js
 */
import { jest } from '@jest/globals';
import * as Api from '../js/services/api.js';

const validRestaurant = { id: 1, name: 'Test Deli', category: 'deli', price: '$', rating: 4.5 };

const jsonResponse = (body, { ok = true, status = 200 } = {}) => ({
    ok,
    status,
    json: async () => body
});

/** Fetch options that make retries instant. */
const fast = fetchImpl => ({ fetchImpl, retryDelayMs: 0, url: 'https://example.test/data.json' });

describe('Api', () => {
    describe('getErrorMessage', () => {
        test('should return user-friendly message for known error codes', () => {
            const error = new Api.ApiError('Test', 'NOT_FOUND');
            const message = Api.getErrorMessage(error);
            expect(message).toBe('Restaurant not found.');
        });

        test('should return generic message for unknown error', () => {
            const error = new Error('Unknown error');
            const message = Api.getErrorMessage(error);
            expect(message).toBe('An unexpected error occurred. Please try again.');
        });

        test('should handle NETWORK_ERROR', () => {
            const error = new Api.ApiError('Test', 'NETWORK_ERROR');
            const message = Api.getErrorMessage(error);
            expect(message).toBe('Network error. Please check your connection.');
        });

        test('falls back to the error message for an unrecognised code', () => {
            expect(Api.getErrorMessage(new Api.ApiError('Specific detail', 'SOMETHING_NEW'))).toBe('Specific detail');
        });
    });

    describe('isRetryableError', () => {
        test('should return true for NETWORK_ERROR', () => {
            expect(Api.isRetryableError('NETWORK_ERROR')).toBe(true);
        });

        test('should return true for TIMEOUT', () => {
            expect(Api.isRetryableError('TIMEOUT')).toBe(true);
        });

        test('should return false for NOT_FOUND', () => {
            expect(Api.isRetryableError('NOT_FOUND')).toBe(false);
        });
    });

    describe('ApiError', () => {
        test('carries a code, the original error and a timestamp', () => {
            const cause = new Error('boom');
            const error = new Api.ApiError('Failed', 'TIMEOUT', cause);

            expect(error).toBeInstanceOf(Error);
            expect(error.name).toBe('ApiError');
            expect(error.code).toBe('TIMEOUT');
            expect(error.originalError).toBe(cause);
            expect(Number.isNaN(Date.parse(error.timestamp))).toBe(false);
        });
    });

    describe('fetchRestaurants', () => {
        test('returns the valid restaurants from a { restaurants: [...] } payload', async () => {
            const fetchImpl = jest.fn(async () => jsonResponse({ restaurants: [validRestaurant] }));

            await expect(Api.fetchRestaurants(fast(fetchImpl))).resolves.toEqual([validRestaurant]);
            expect(fetchImpl).toHaveBeenCalledTimes(1);
            expect(fetchImpl.mock.calls[0][0]).toBe('https://example.test/data.json');
        });

        test('accepts a bare array payload', async () => {
            const fetchImpl = async () => jsonResponse([validRestaurant]);
            await expect(Api.fetchRestaurants(fast(fetchImpl))).resolves.toHaveLength(1);
        });

        test('skips invalid records but keeps the rest', async () => {
            const fetchImpl = async () => jsonResponse({
                restaurants: [validRestaurant, { id: 'bad' }, { ...validRestaurant, id: 2, rating: 9 }]
            });

            const restaurants = await Api.fetchRestaurants(fast(fetchImpl));
            expect(restaurants.map(r => r.id)).toEqual([1]);
        });

        test('fails with NO_VALID_DATA when every record is invalid', async () => {
            const fetchImpl = async () => jsonResponse({ restaurants: [{ id: 'bad' }] });
            await expect(Api.fetchRestaurants(fast(fetchImpl))).rejects.toMatchObject({ code: 'NO_VALID_DATA' });
        });

        test('fails with INVALID_DATA_FORMAT for an unexpected payload shape', async () => {
            const fetchImpl = async () => jsonResponse({ items: [] });
            await expect(Api.fetchRestaurants(fast(fetchImpl))).rejects.toMatchObject({ code: 'INVALID_DATA_FORMAT' });
        });

        test('fails with INVALID_DATA_FORMAT when the body is not JSON', async () => {
            const fetchImpl = async () => ({
                ok: true,
                status: 200,
                json: async () => {
                    throw new SyntaxError('Unexpected token <');
                }
            });
            await expect(Api.fetchRestaurants(fast(fetchImpl))).rejects.toMatchObject({ code: 'INVALID_DATA_FORMAT' });
        });

        test('retries a network failure and then succeeds', async () => {
            const fetchImpl = jest.fn()
                .mockRejectedValueOnce(new TypeError('Failed to fetch'))
                .mockResolvedValueOnce(jsonResponse({ restaurants: [validRestaurant] }));

            await expect(Api.fetchRestaurants(fast(fetchImpl))).resolves.toHaveLength(1);
            expect(fetchImpl).toHaveBeenCalledTimes(2);
        });

        test('gives up with NETWORK_ERROR after the configured retries', async () => {
            const fetchImpl = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));

            await expect(Api.fetchRestaurants({ ...fast(fetchImpl), maxRetries: 2 }))
                .rejects.toMatchObject({ name: 'ApiError', code: 'NETWORK_ERROR' });
            expect(fetchImpl).toHaveBeenCalledTimes(3); // first attempt + 2 retries
        });

        test('retries a server error (5xx)', async () => {
            const fetchImpl = jest.fn()
                .mockResolvedValueOnce(jsonResponse(null, { ok: false, status: 503 }))
                .mockResolvedValueOnce(jsonResponse({ restaurants: [validRestaurant] }));

            await expect(Api.fetchRestaurants(fast(fetchImpl))).resolves.toHaveLength(1);
            expect(fetchImpl).toHaveBeenCalledTimes(2);
        });

        test('does not retry a missing data file (4xx)', async () => {
            const fetchImpl = jest.fn().mockResolvedValue(jsonResponse(null, { ok: false, status: 404 }));

            await expect(Api.fetchRestaurants(fast(fetchImpl)))
                .rejects.toMatchObject({ code: 'DATA_SOURCE_UNAVAILABLE' });
            expect(fetchImpl).toHaveBeenCalledTimes(1);
        });

        test('times out a request that never answers', async () => {
            // Resolves only when aborted, like a hung connection
            const fetchImpl = jest.fn((url, { signal }) => new Promise((resolve, reject) => {
                signal.addEventListener('abort', () => {
                    reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
                });
            }));

            await expect(Api.fetchRestaurants({ ...fast(fetchImpl), timeoutMs: 10, maxRetries: 0 }))
                .rejects.toMatchObject({ code: 'TIMEOUT' });
        });
    });
});
