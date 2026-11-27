/**
 * DOM helpers, including an auto-escaping HTML template tag.
 */
import { escapeHtml } from './utils.js';

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

/** Marks a string as already-safe HTML. Only the {@link html} tag creates these. */
class SafeHtml {
    constructor(value) {
        this.value = value;
    }

    toString() {
        return this.value;
    }
}

function toHtml(value) {
    if (value instanceof SafeHtml) {
        return value.value;
    }
    if (Array.isArray(value)) {
        return value.map(toHtml).join('');
    }
    if (value === null || value === undefined || value === false) {
        return '';
    }
    return escapeHtml(value);
}

/**
 * Template tag that escapes every interpolated value unless it is itself the
 * result of `html` (or an array of them). Use it for anything that ends up in
 * `innerHTML`.
 *
 *     setHtml(el, html`<h3>${restaurant.name}</h3>`);
 */
export function html(strings, ...values) {
    let out = strings[0];
    values.forEach((value, index) => {
        out += toHtml(value) + strings[index + 1];
    });
    return new SafeHtml(out);
}

/** Sets an element's content from an `html` template result (plain strings are escaped). */
export function setHtml(element, content) {
    element.innerHTML = toHtml(content);
    return element;
}

/**
 * Event delegation: calls `handler(event, matchedElement)` when the event
 * originated inside a descendant of `root` matching `selector`.
 */
export function delegate(root, type, selector, handler) {
    root.addEventListener(type, event => {
        const origin = event.target instanceof Element ? event.target.closest(selector) : null;
        if (origin && root.contains(origin)) {
            handler(event, origin);
        }
    });
}

/** True when the user asked the OS to minimise animation. */
export function prefersReducedMotion() {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Runs a DOM update inside a view transition where the browser supports it,
 * so elements animate between their old and new positions.
 */
export function withViewTransition(update) {
    if (typeof document.startViewTransition === 'function' && !prefersReducedMotion()) {
        document.startViewTransition(update);
    } else {
        update();
    }
}

/**
 * Fills a <select> from an option list.
 * @param {HTMLSelectElement} select
 * @param {{value: string, label: string}[]} options
 * @param {string} [allLabel] - When given, prepends an "all" option with this label
 */
export function setOptions(select, options, allLabel) {
    return setHtml(select, html`
        ${allLabel ? html`<option value="all">${allLabel}</option>` : ''}
        ${options.map(option => html`<option value="${option.value}">${option.label}</option>`)}
    `);
}
