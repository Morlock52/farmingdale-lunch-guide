/**
 * Light/dark theme. Until the user picks one with the toggle, the page
 * follows the system setting (including live changes to it).
 */
import * as Storage from '../services/storage.js';

const systemQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);
const systemTheme = () => (systemQuery()?.matches ? 'dark' : 'light');

/** @returns {'light'|'dark'} The theme currently in effect */
export function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function apply(theme, button) {
    document.documentElement.dataset.theme = theme;
    button?.setAttribute('aria-pressed', String(theme === 'dark'));
}

/**
 * @param {HTMLElement} button - The toggle; its aria-pressed tracks dark mode
 * @param {(theme: 'light'|'dark') => void} [onChange] - Called after the user toggles
 * @returns {() => void} A function that toggles the theme
 */
export function initTheme(button, onChange) {
    let chosen = Storage.getTheme();
    apply(chosen ?? systemTheme(), button);

    const toggle = () => {
        chosen = currentTheme() === 'dark' ? 'light' : 'dark';
        Storage.setTheme(chosen);
        apply(chosen, button);
        onChange?.(chosen);
    };

    button?.addEventListener('click', toggle);
    systemQuery()?.addEventListener?.('change', () => {
        if (!chosen) {
            apply(systemTheme(), button);
        }
    });

    return toggle;
}
