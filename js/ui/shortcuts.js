/**
 * Single-key keyboard shortcuts and the dialog that documents them.
 */
import { setupDialog, openDialog } from './dialog.js';

const isTypingTarget = element => element instanceof HTMLElement
    && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));

/**
 * @param {Object} options
 * @param {HTMLDialogElement} options.dialog - The shortcut help
 * @param {HTMLElement} [options.openButton]
 * @param {HTMLInputElement} options.searchInput
 * @param {HTMLElement} options.favoritesSection
 * @param {() => void} options.onToggleTheme
 */
export function initShortcuts({ dialog, openButton, searchInput, favoritesSection, onToggleTheme }) {
    setupDialog(dialog);
    openButton?.addEventListener('click', () => openDialog(dialog));

    const actions = {
        '/': () => searchInput.focus(),
        d: onToggleTheme,
        f: () => {
            favoritesSection.scrollIntoView({ behavior: 'smooth' });
            favoritesSection.focus({ preventScroll: true });
        },
        '?': () => openDialog(dialog)
    };

    document.addEventListener('keydown', event => {
        // Escape in the search box clears it (dialogs handle their own Escape)
        if (event.key === 'Escape' && event.target === searchInput && searchInput.value !== '') {
            event.preventDefault();
            searchInput.value = '';
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }

        // Never shadow browser or OS shortcuts such as Ctrl+D or Cmd+F
        if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) {
            return;
        }
        if (isTypingTarget(event.target) || document.querySelector('dialog[open]')) {
            return;
        }

        const action = actions[event.key];
        if (action) {
            event.preventDefault();
            action();
        }
    });
}
