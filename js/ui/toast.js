/**
 * Non-blocking notifications.
 */
import { UI } from '../config.js';
import { html, setHtml } from '../lib/dom.js';

const ICONS = { success: '✓', error: '✗', warning: '⚠', info: 'ℹ' };
const DURATIONS = { error: 5000, warning: 4000 };
const EXIT_MS = 300;
const MAX_VISIBLE = 3;

let container = null;

/**
 * Modal dialogs render in the browser's top layer, above everything else on
 * the page. Promoting the container to the top layer (as a manual popover)
 * and re-showing it keeps a toast raised while a dialog is open.
 */
function raise() {
    if (typeof container.showPopover !== 'function') {
        return;
    }
    if (container.matches(':popover-open')) {
        container.hidePopover();
    }
    container.showPopover();
}

function lower() {
    if (typeof container.hidePopover === 'function' && container.matches(':popover-open')) {
        container.hidePopover();
    }
}

export function initToasts(element = document.getElementById('toast-container')) {
    container = element;
    if (container && 'popover' in container) {
        container.popover = 'manual';
    }
}

function dismiss(toast) {
    if (!toast.isConnected || toast.classList.contains('toast-hiding')) {
        return;
    }
    toast.classList.remove('toast-visible');
    toast.classList.add('toast-hiding');
    setTimeout(() => {
        toast.remove();
        if (container && container.childElementCount === 0) {
            lower();
        }
    }, EXIT_MS);
}

/**
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} [type]
 * @param {number} [duration] - Milliseconds before auto-dismiss; 0 keeps it open
 */
export function showToast(message, type = 'info', duration = DURATIONS[type] ?? UI.TOAST_MS) {
    if (!container || typeof message !== 'string' || message.trim() === '') {
        return;
    }
    const kind = type in ICONS ? type : 'info';

    const toast = document.createElement('div');
    toast.className = `toast toast-${kind}`;
    // Errors interrupt screen readers; everything else waits its turn.
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    setHtml(toast, html`
        <span class="toast-icon" aria-hidden="true">${ICONS[kind]}</span>
        <span class="toast-message">${message}</span>
        <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
    `);
    toast.querySelector('.toast-close').addEventListener('click', () => dismiss(toast));

    // Keep the stack short: the oldest notification makes room for the newest
    Array.from(container.children)
        .filter(existing => !existing.classList.contains('toast-hiding'))
        .slice(0, -(MAX_VISIBLE - 1) || undefined)
        .forEach(dismiss);

    container.append(toast);
    raise();
    requestAnimationFrame(() => toast.classList.add('toast-visible'));

    if (duration > 0) {
        setTimeout(() => dismiss(toast), duration);
    }
}

export const toast = {
    success: message => showToast(message, 'success'),
    error: message => showToast(message, 'error'),
    warning: message => showToast(message, 'warning'),
    info: message => showToast(message, 'info')
};
