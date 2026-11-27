/**
 * The settings dialog: default sort order and category.
 */
import { CATEGORIES, SORT_OPTIONS, isOption } from '../config.js';
import { qs, setOptions } from '../lib/dom.js';
import { normalizeSort } from '../core/filters.js';
import * as Storage from '../services/storage.js';
import { setupDialog, openDialog, closeDialog } from './dialog.js';

/**
 * @param {Object} options
 * @param {HTMLDialogElement} options.dialog
 * @param {HTMLElement} options.openButton
 * @param {(view: {defaultSort: string, defaultCategory: string}) => void} options.onSave
 * @param {() => void} options.onClearRecentSearches
 */
export function initSettings({ dialog, openButton, onSave, onClearRecentSearches }) {
    setupDialog(dialog);

    const sortSelect = qs('#default-sort', dialog);
    const categorySelect = qs('#default-category', dialog);

    setOptions(sortSelect, SORT_OPTIONS);
    setOptions(categorySelect, CATEGORIES, 'All Categories');

    openButton.addEventListener('click', () => {
        const view = Storage.getDefaultView();
        sortSelect.value = normalizeSort(view.defaultSort);
        categorySelect.value = isOption(CATEGORIES, view.defaultCategory) ? view.defaultCategory : 'all';
        openDialog(dialog);
    });

    qs('#save-settings-btn', dialog).addEventListener('click', () => {
        const view = { defaultSort: sortSelect.value, defaultCategory: categorySelect.value };
        const saved = Storage.setDefaultView(view);
        closeDialog(dialog);
        onSave(view, saved);
    });

    qs('#clear-recent-btn', dialog).addEventListener('click', () => {
        Storage.clearRecentSearches();
        onClearRecentSearches();
    });
}

/** The filters a fresh visit should start from, per the saved settings. */
export function defaultViewFilters() {
    const view = Storage.getDefaultView();
    return {
        sort: normalizeSort(view.defaultSort),
        categories: isOption(CATEGORIES, view.defaultCategory) ? [view.defaultCategory] : []
    };
}
