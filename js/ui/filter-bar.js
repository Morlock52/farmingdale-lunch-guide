/**
 * The filter form: search, category/dietary multi-selects, price, sort,
 * distance and "open now", plus the result count and active-filter chips.
 */
import { CATEGORIES, DIETARY_OPTIONS, PRICE_RANGES, SORT_OPTIONS, UI, labelFor, isOption } from '../config.js';
import { qs, qsa, html, setHtml, setOptions, delegate } from '../lib/dom.js';
import { debounce } from '../lib/utils.js';
import { createFilters, describeFilters, removeFilter, clearFilters, normalizeSort } from '../core/filters.js';
import * as Storage from '../services/storage.js';

/**
 * A checkbox group inside a <details> disclosure. An "All" box represents
 * "no restriction": it is ticked exactly when nothing else is.
 */
function createMultiSelect({ details, panel, options, allLabel, noun }) {
    const summary = qs('summary', details);

    panel.insertAdjacentHTML('beforeend', html`
        ${[{ value: 'all', label: allLabel }, ...options].map(option => html`
            <label class="multi-select-option">
                <input type="checkbox" value="${option.value}"> ${option.label}
            </label>
        `)}
    `);

    const boxes = () => qsa('input[type="checkbox"]', panel);
    const get = () => boxes().filter(box => box.checked && box.value !== 'all').map(box => box.value);

    function set(values) {
        const wanted = new Set(values);
        boxes().forEach(box => {
            box.checked = box.value === 'all' ? wanted.size === 0 : wanted.has(box.value);
        });

        const selected = get();
        if (selected.length === 0) {
            summary.textContent = allLabel;
        } else if (selected.length === 1) {
            summary.textContent = labelFor(options, selected[0]);
        } else {
            summary.textContent = `${selected.length} ${noun}`;
        }
    }

    // Runs before the form-level listener, so it always sees a consistent group.
    panel.addEventListener('input', event => {
        set(event.target.value === 'all' ? [] : get());
    });

    details.addEventListener('keydown', event => {
        if (event.key === 'Escape' && details.open) {
            details.open = false;
            summary.focus();
        }
    });

    document.addEventListener('click', event => {
        if (details.open && !details.contains(event.target)) {
            details.open = false;
        }
    });

    set([]);
    return { get, set };
}

const pluralize = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/**
 * @param {Object} options
 * @param {HTMLFormElement} options.form
 * @param {HTMLElement} options.countElement - Receives "3 of 10 restaurants"
 * @param {HTMLElement} options.chipsElement - Receives the active-filter chips
 * @param {(filters: import('../core/filters.js').Filters) => void} options.onChange
 */
export function initFilterBar({ form, countElement, chipsElement, onChange }) {
    const search = qs('#search-input', form);
    const recentList = qs('#recent-searches', form);
    const price = qs('#price-filter', form);
    const sort = qs('#sort-select', form);
    const slider = qs('#distance-slider', form);
    const distanceOutput = qs('#distance-value', form);
    const openNow = qs('#open-now-toggle', form);

    setOptions(price, PRICE_RANGES, 'All Prices');
    setOptions(sort, SORT_OPTIONS);
    slider.max = String(UI.MAX_DISTANCE_MILES);

    const categories = createMultiSelect({
        details: qs('#category-container', form),
        panel: qs('#category-dropdown', form),
        options: CATEGORIES,
        allLabel: 'All Categories',
        noun: 'categories'
    });
    const dietary = createMultiSelect({
        details: qs('#dietary-container', form),
        panel: qs('#dietary-dropdown', form),
        options: DIETARY_OPTIONS,
        allLabel: 'All Dietary',
        noun: 'dietary needs'
    });

    function getFilters() {
        const distance = Number.parseFloat(slider.value);
        return createFilters({
            categories: categories.get(),
            dietary: dietary.get(),
            price: isOption(PRICE_RANGES, price.value) ? price.value : 'all',
            sort: normalizeSort(sort.value),
            search: search.value,
            openNow: openNow.checked,
            // The slider's maximum means "any distance"
            maxDistance: distance < UI.MAX_DISTANCE_MILES ? distance : null
        });
    }

    function updateDistanceLabel() {
        const { maxDistance } = getFilters();
        distanceOutput.textContent = maxDistance === null ? 'Any' : `within ${maxDistance.toFixed(1)} mi`;
        slider.setAttribute('aria-valuetext', maxDistance === null ? 'Any distance' : `Within ${maxDistance.toFixed(1)} miles`);
    }

    /** Sets every control from a filters object without notifying `onChange`. */
    function setFilters(filters) {
        const f = createFilters(filters);
        categories.set(f.categories);
        dietary.set(f.dietary);
        price.value = isOption(PRICE_RANGES, f.price) ? f.price : 'all';
        sort.value = normalizeSort(f.sort);
        search.value = f.search;
        openNow.checked = f.openNow;
        slider.value = String(f.maxDistance ?? UI.MAX_DISTANCE_MILES);
        updateDistanceLabel();
    }

    function renderRecentSearches() {
        setHtml(recentList, html`${Storage.getRecentSearches().map(query => html`<option value="${query}"></option>`)}`);
    }

    /** Remembers a search once the user commits it (Enter or leaving the field). */
    function commitSearch() {
        if (Storage.addRecentSearch(search.value)) {
            renderRecentSearches();
        }
    }

    const emit = () => onChange(getFilters());
    const emitDebounced = debounce(emit, UI.DEBOUNCE_MS);

    form.addEventListener('input', event => {
        if (event.target === slider) {
            updateDistanceLabel();
        }
        // Typing and dragging fire continuously; everything else is a single choice.
        if (event.target === search || event.target === slider) {
            emitDebounced();
        } else {
            emit();
        }
    });

    search.addEventListener('change', commitSearch);

    form.addEventListener('submit', event => {
        event.preventDefault();
        commitSearch();
        emit();
    });

    delegate(chipsElement, 'click', '.filter-chip', (event, chip) => {
        const current = getFilters();
        setFilters(chip.dataset.type === 'all'
            ? clearFilters(current)
            : removeFilter(current, chip.dataset.type, chip.dataset.value));
        emit();
        // The chip that had focus is gone; park focus on the result count.
        countElement.focus();
    });

    /** Renders "3 of 10 restaurants" and one removable chip per active filter. */
    function renderSummary(shown, total, filters) {
        countElement.textContent = shown === total
            ? pluralize(total, 'restaurant')
            : `${shown} of ${pluralize(total, 'restaurant')}`;

        const chips = describeFilters(filters);
        setHtml(chipsElement, html`
            ${chips.map(chip => html`
                <button type="button" class="filter-chip" data-type="${chip.type}" data-value="${chip.value}"
                        aria-label="Remove filter: ${chip.label}">
                    ${chip.label} <span class="chip-x" aria-hidden="true">✕</span>
                </button>
            `)}
            ${chips.length > 1 ? html`<button type="button" class="filter-chip clear-all-chip" data-type="all">Clear all</button>` : ''}
        `);
    }

    renderRecentSearches();
    updateDistanceLabel();

    return { getFilters, setFilters, renderSummary, renderRecentSearches, searchInput: search };
}
