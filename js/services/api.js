/**
 * Loads restaurant data, turning every failure mode into an {@link ApiError}
 * with a stable code so the UI can show a helpful message and retry sensibly.
 */
import { API, ERROR_MESSAGES } from '../config.js';
import { validateRestaurant } from '../lib/utils.js';

export class ApiError extends Error {
    /**
     * @param {string} message - Developer-facing description
     * @param {string} code - One of the keys of ERROR_MESSAGES
     * @param {Error|null} [originalError]
     */
    constructor(message, code, originalError = null) {
        super(message);
        this.name = 'ApiError';
        this.code = code;
        this.originalError = originalError;
        this.timestamp = new Date().toISOString();
    }
}

/** @returns {boolean} True when a failure with this code is worth retrying */
export function isRetryableError(errorCode) {
    return API.RETRYABLE_ERRORS.includes(errorCode);
}

/** @returns {string} A message suitable for showing to the user */
export function getErrorMessage(error) {
    if (error instanceof ApiError) {
        return ERROR_MESSAGES[error.code] || error.message;
    }
    return ERROR_MESSAGES.UNEXPECTED_ERROR;
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function requestJson(url, { fetchImpl, timeoutMs }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
        response = await fetchImpl(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    } catch (error) {
        if (error?.name === 'AbortError') {
            throw new ApiError(`Request timed out after ${timeoutMs}ms`, 'TIMEOUT', error);
        }
        throw new ApiError('Network request failed', 'NETWORK_ERROR', error);
    } finally {
        clearTimeout(timer);
    }

    if (!response.ok) {
        const code = response.status >= 500 ? 'SERVICE_UNAVAILABLE' : 'DATA_SOURCE_UNAVAILABLE';
        throw new ApiError(`Request failed with HTTP ${response.status}`, code);
    }

    try {
        return await response.json();
    } catch (error) {
        throw new ApiError('Response was not valid JSON', 'INVALID_DATA_FORMAT', error);
    }
}

function extractRestaurants(payload) {
    const list = Array.isArray(payload) ? payload : payload?.restaurants;
    if (!Array.isArray(list)) {
        throw new ApiError('Restaurant data is not in the expected format', 'INVALID_DATA_FORMAT');
    }

    const valid = [];
    list.forEach((restaurant, index) => {
        const { valid: isValid, errors } = validateRestaurant(restaurant);
        if (isValid) {
            valid.push(restaurant);
        } else {
            console.warn(`Api: skipping invalid restaurant at index ${index}:`, errors);
        }
    });

    if (valid.length === 0) {
        throw new ApiError('No valid restaurant data available', 'NO_VALID_DATA');
    }
    return valid;
}

/**
 * Fetches and validates the restaurant list, retrying transient failures.
 *
 * @param {Object} [options]
 * @param {string} [options.url]
 * @param {typeof fetch} [options.fetchImpl] - Injectable for tests
 * @param {number} [options.maxRetries]
 * @param {number} [options.retryDelayMs] - Base delay; grows linearly per attempt
 * @param {number} [options.timeoutMs]
 * @returns {Promise<Object[]>} Valid restaurant records
 * @throws {ApiError}
 */
export async function fetchRestaurants({
    url = API.DATA_URL,
    fetchImpl = (...args) => fetch(...args),
    maxRetries = API.MAX_RETRIES,
    retryDelayMs = API.RETRY_DELAY_MS,
    timeoutMs = API.TIMEOUT_MS
} = {}) {
    for (let attempt = 0; ; attempt++) {
        try {
            return extractRestaurants(await requestJson(url, { fetchImpl, timeoutMs }));
        } catch (error) {
            const apiError = error instanceof ApiError
                ? error
                : new ApiError('Unexpected error while loading restaurants', 'UNEXPECTED_ERROR', error);

            if (attempt >= maxRetries || !isRetryableError(apiError.code)) {
                throw apiError;
            }
            await delay(retryDelayMs * (attempt + 1));
        }
    }
}
