/**
 * Side-by-side comparison of up to UI.MAX_COMPARE restaurants.
 */
import { CATEGORIES, DIETARY_OPTIONS, UI, labelFor } from '../config.js';
import { html, setHtml, delegate } from '../lib/dom.js';
import { formatRating, formatDistance, estimateWalkingTime } from '../lib/format.js';
import { getOpenStatus } from '../lib/schedule.js';

const ROWS = [
    { label: 'Category', value: r => labelFor(CATEGORIES, r.category) },
    { label: 'Price', value: r => r.price || 'N/A' },
    { label: 'Rating', value: r => formatRating(r.rating) },
    { label: 'Distance', value: r => `${formatDistance(r.distanceMiles)} (${estimateWalkingTime(r.distanceMiles)})` },
    { label: 'Right now', value: (r, now) => getOpenStatus(r.schedule, now).label },
    {
        label: 'Dietary',
        value: r => (r.dietaryTags || []).map(tag => labelFor(DIETARY_OPTIONS, tag)).join(', ') || 'None listed'
    }
];

/**
 * @param {Object} options
 * @param {HTMLElement} options.panel
 * @param {HTMLElement} options.content
 * @param {HTMLElement} options.countElement
 * @param {HTMLElement} options.clearButton
 * @param {(id: number) => Object|undefined} options.getRestaurant
 * @param {() => void} options.onChange - Called after the selection changes
 * @param {() => Date} [options.now]
 */
export function initCompare({ panel, content, countElement, clearButton, getRestaurant, onChange, now = () => new Date() }) {
    let ids = [];

    function render() {
        const restaurants = ids.map(getRestaurant).filter(Boolean);
        panel.hidden = restaurants.length === 0;
        countElement.textContent = `(${restaurants.length}/${UI.MAX_COMPARE})`;

        if (restaurants.length === 0) {
            content.replaceChildren();
            return;
        }

        const renderedAt = now();
        setHtml(content, html`
            <table class="comparison-table">
                <thead>
                    <tr>
                        <td></td>
                        ${restaurants.map(r => html`
                            <th scope="col">
                                ${r.name}
                                <button type="button" class="compare-remove" data-id="${r.id}"
                                        aria-label="Remove ${r.name} from comparison">✕</button>
                            </th>
                        `)}
                    </tr>
                </thead>
                <tbody>
                    ${ROWS.map(row => html`
                        <tr>
                            <th scope="row">${row.label}</th>
                            ${restaurants.map(r => html`<td>${row.value(r, renderedAt)}</td>`)}
                        </tr>
                    `)}
                </tbody>
            </table>
        `);
    }

    function setIds(next) {
        ids = next;
        render();
        onChange();
    }

    /**
     * Adds or removes a restaurant.
     * @param {number} id
     * @param {boolean} [selected] - Defaults to flipping the current state
     * @returns {boolean} False when adding was refused because the comparison is full
     */
    function toggle(id, selected = !ids.includes(id)) {
        if (selected === ids.includes(id)) {
            return true;
        }
        if (selected && ids.length >= UI.MAX_COMPARE) {
            return false;
        }
        setIds(selected ? [...ids, id] : ids.filter(existing => existing !== id));
        return true;
    }

    clearButton.addEventListener('click', () => setIds([]));
    delegate(content, 'click', '.compare-remove', (event, button) => toggle(Number(button.dataset.id), false));

    render();

    return { has: id => ids.includes(id), toggle, render };
}
