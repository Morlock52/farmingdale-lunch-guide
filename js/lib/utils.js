/**
 * Small, dependency-free helpers.
 */

/**
 * Parses JSON without throwing.
 * @param {string} jsonString
 * @param {*} defaultValue - Returned when the input is not valid JSON
 */
export function safeJsonParse(jsonString, defaultValue = null) {
    if (typeof jsonString !== 'string' || jsonString.trim() === '') {
        return defaultValue;
    }

    try {
        return JSON.parse(jsonString);
    } catch (error) {
        console.warn('safeJsonParse: invalid JSON:', error.message);
        return defaultValue;
    }
}

/**
 * Returns a function that runs `func` once calls have stopped for `wait` ms.
 * @param {Function} func
 * @param {number} wait
 */
export function debounce(func, wait = 300) {
    if (typeof func !== 'function') {
        console.error('debounce: first argument must be a function');
        return () => {};
    }

    const delay = typeof wait === 'number' && wait >= 0 ? wait : 300;
    let timeoutId = null;

    return function debounced(...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Escapes text for safe insertion into HTML.
 * @param {*} text
 * @returns {string}
 */
export function escapeHtml(text) {
    if (text === null || text === undefined) {
        return '';
    }
    return String(text).replace(/[&<>"']/g, char => HTML_ESCAPES[char]);
}

const REQUIRED_RESTAURANT_FIELDS = ['id', 'name', 'category', 'price'];

/**
 * Validates the shape of a restaurant record.
 * @param {Object} restaurant
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validateRestaurant(restaurant) {
    if (!restaurant || typeof restaurant !== 'object') {
        return { valid: false, errors: ['Restaurant data must be an object'] };
    }

    const errors = [];

    REQUIRED_RESTAURANT_FIELDS.forEach(field => {
        if (!(field in restaurant)) {
            errors.push(`Missing required field: ${field}`);
        }
    });

    if (restaurant.id !== undefined && typeof restaurant.id !== 'number') {
        errors.push('Field "id" must be a number');
    }

    if (restaurant.name !== undefined && typeof restaurant.name !== 'string') {
        errors.push('Field "name" must be a string');
    }

    if (restaurant.rating !== undefined
        && (typeof restaurant.rating !== 'number' || restaurant.rating < 0 || restaurant.rating > 5)) {
        errors.push('Field "rating" must be a number between 0 and 5');
    }

    if (restaurant.distanceMiles !== undefined
        && (typeof restaurant.distanceMiles !== 'number' || !(restaurant.distanceMiles >= 0))) {
        errors.push('Field "distanceMiles" must be a non-negative number');
    }

    return { valid: errors.length === 0, errors };
}
