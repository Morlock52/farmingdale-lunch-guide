/**
 * Display formatting for restaurant data.
 */
import { UI } from '../config.js';
import { html } from './dom.js';

/**
 * Formats a 0-5 rating as stars plus the number, e.g. "★★★★½ 4.5".
 * @param {number} rating
 * @returns {string} "N/A" when the rating is not a number
 */
export function formatRating(rating) {
    if (typeof rating !== 'number' || Number.isNaN(rating)) {
        return 'N/A';
    }

    const clamped = Math.max(0, Math.min(5, rating));
    const fullStars = Math.floor(clamped);
    const hasHalfStar = clamped % 1 >= 0.5 && fullStars < 5;

    return `${'★'.repeat(fullStars)}${hasHalfStar ? '½' : ''} ${clamped.toFixed(1)}`;
}

/**
 * @param {number} miles
 * @returns {string} e.g. "0.3 mi", or "N/A"
 */
export function formatDistance(miles) {
    if (typeof miles !== 'number' || !Number.isFinite(miles) || miles < 0) {
        return 'N/A';
    }
    return `${miles.toFixed(1)} mi`;
}

/**
 * Estimates how long a distance takes on foot.
 * @param {number} miles
 * @param {number} [speedMph]
 * @returns {string} e.g. "10 min walk", "< 1 min walk", or "N/A"
 */
export function estimateWalkingTime(miles, speedMph = UI.WALKING_SPEED_MPH) {
    if (typeof miles !== 'number' || !Number.isFinite(miles) || miles < 0) {
        return 'N/A';
    }

    const minutes = Math.round((miles / speedMph) * 60);
    return minutes < 1 ? '< 1 min walk' : `${minutes} min walk`;
}

/**
 * Wraps case-insensitive matches of `query` in <mark>, escaping everything else.
 * @param {string} text
 * @param {string} query
 * @returns {{toString(): string}} Safe HTML for use with `setHtml`/`html`
 */
export function highlightText(text, query) {
    const source = typeof text === 'string' ? text : '';
    const needle = typeof query === 'string' ? query.trim() : '';
    if (!source || !needle) {
        return html`${source}`;
    }

    const pattern = new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return html`${source.split(pattern).map((part, index) => (
        index % 2 === 1 ? html`<mark>${part}</mark>` : html`${part}`
    ))}`;
}

/**
 * Formats an ISO timestamp as a short local date, e.g. "Nov 27, 2026".
 * @returns {string} Empty string for missing or invalid input
 */
export function formatDate(iso) {
    const date = new Date(iso);
    if (!iso || Number.isNaN(date.getTime())) {
        return '';
    }
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

/**
 * Requests a specific rendition of an image where the host supports it
 * (Unsplash's image CDN); other URLs are returned unchanged.
 * @param {string} url
 * @param {number} width - Desired pixel width
 */
export function imageUrl(url, width) {
    try {
        const parsed = new URL(url);
        if (parsed.hostname !== 'images.unsplash.com') {
            return url;
        }
        parsed.searchParams.set('w', String(width));
        parsed.searchParams.set('q', '70');
        parsed.searchParams.set('auto', 'format');
        parsed.searchParams.set('fit', 'crop');
        return parsed.href;
    } catch {
        return url || '';
    }
}

/** Digits-only `tel:` link target for a formatted US phone number. */
export function telHref(phone) {
    const digits = String(phone ?? '').replace(/\D/g, '');
    if (digits.length < 7) {
        return '';
    }
    return `tel:${digits.length === 10 ? `+1${digits}` : digits}`;
}
