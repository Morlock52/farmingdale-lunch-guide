/**
 * The "Your Favorites" list, including printing it.
 */
import { CATEGORIES, labelFor } from '../config.js';
import { html, setHtml, delegate } from '../lib/dom.js';
import { formatDistance } from '../lib/format.js';
import { formatSchedule } from '../lib/schedule.js';
import { getFavorites, toggleFavorite } from '../core/favorites.js';

const PRINT_CLASS = 'print-favorites';

/**
 * @param {Object} options
 * @param {HTMLElement} options.container
 * @param {HTMLElement} options.printButton
 * @param {(id: number) => Object|undefined} options.getRestaurant
 * @param {(restaurant: Object) => void} options.onOpen
 * @param {(message: string) => void} options.onNothingToPrint
 */
export function initFavoritesPanel({ container, printButton, getRestaurant, onOpen, onNothingToPrint }) {
    const favorites = () => getFavorites().map(getRestaurant).filter(Boolean);

    function render() {
        const restaurants = favorites();

        if (restaurants.length === 0) {
            setHtml(container, html`<p class="empty-favorites">No favorites yet. Tap a heart to save a place here.</p>`);
            return;
        }

        setHtml(container, html`
            <ul class="favorite-list">
                ${restaurants.map(r => html`
                    <li class="favorite-item" data-id="${r.id}">
                        <div class="favorite-summary">
                            <button type="button" class="favorite-open link-button">${r.name}</button>
                            <span class="favorite-meta">
                                ${labelFor(CATEGORIES, r.category)} · ${r.price} · ${formatDistance(r.distanceMiles)}
                            </span>
                            <span class="print-only">
                                ${r.address || ''}${r.phone ? ` · ${r.phone}` : ''}${r.schedule ? ` · ${formatSchedule(r.schedule)}` : ''}
                            </span>
                        </div>
                        <button type="button" class="remove-favorite" aria-label="Remove ${r.name} from favorites">
                            <span aria-hidden="true">✕</span>
                        </button>
                    </li>
                `)}
            </ul>
        `);
    }

    const itemId = element => Number(element.closest('.favorite-item').dataset.id);

    delegate(container, 'click', '.favorite-open', (event, button) => {
        const restaurant = getRestaurant(itemId(button));
        if (restaurant) {
            onOpen(restaurant);
        }
    });

    delegate(container, 'click', '.remove-favorite', (event, button) => {
        toggleFavorite(itemId(button));
    });

    // Printing uses the page itself with a print stylesheet that hides
    // everything except this list, rather than a pop-up window.
    printButton.addEventListener('click', () => {
        if (favorites().length === 0) {
            onNothingToPrint('No favorites to print yet');
            return;
        }
        document.body.classList.add(PRINT_CLASS);
        window.addEventListener('afterprint', () => document.body.classList.remove(PRINT_CLASS), { once: true });
        window.print();
    });

    return { render };
}
