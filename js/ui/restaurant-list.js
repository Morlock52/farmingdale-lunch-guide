/**
 * The paginated grid of restaurant cards.
 */
import { CATEGORIES, DIETARY_OPTIONS, UI, labelFor } from '../config.js';
import { html, setHtml, delegate, qs, qsa } from '../lib/dom.js';
import { formatRating, formatDistance, highlightText, imageUrl } from '../lib/format.js';
import { getOpenStatus } from '../lib/schedule.js';
import { validateRestaurant } from '../lib/utils.js';
import { isFavorite, toggleFavorite } from '../core/favorites.js';
import { restaurantUrl } from '../core/url-state.js';

function statusBadge(restaurant, now) {
    const status = getOpenStatus(restaurant.schedule, now, UI.CLOSING_SOON_MINUTES);
    if (!status.known) {
        return '';
    }
    if (!status.isOpen) {
        return html`<span class="status-badge closed" title="${status.label}">Closed</span>`;
    }
    return status.closingSoon
        ? html`<span class="status-badge closing" title="${status.label}">Closes soon</span>`
        : html`<span class="status-badge open" title="${status.label}">Open</span>`;
}

function favoriteLabel(restaurant, favorite) {
    return `${favorite ? 'Remove' : 'Add'} ${restaurant.name} ${favorite ? 'from' : 'to'} favorites`;
}

function createCard(restaurant, { query, now, isCompared }) {
    const favorite = isFavorite(restaurant.id);
    const tags = Array.isArray(restaurant.dietaryTags) ? restaurant.dietaryTags : [];

    const card = document.createElement('li');
    card.className = 'restaurant-card';
    card.dataset.id = String(restaurant.id);
    // Lets the browser animate each card to its new place when the list changes
    card.style.viewTransitionName = `restaurant-${restaurant.id}`;

    setHtml(card, html`
        <div class="card-media">
            <img class="restaurant-image" alt="" loading="lazy" decoding="async" width="400" height="180"
                 src="${imageUrl(restaurant.image, 400)}"
                 srcset="${imageUrl(restaurant.image, 400)} 1x, ${imageUrl(restaurant.image, 800)} 2x">
            ${statusBadge(restaurant, now)}
        </div>
        <div class="restaurant-info">
            <div class="restaurant-header">
                <h3 class="restaurant-name">
                    <a class="card-link" href="${restaurantUrl(restaurant.id)}">${highlightText(restaurant.name, query)}</a>
                </h3>
                <button type="button" class="favorite-btn" aria-pressed="${favorite}"
                        aria-label="${favoriteLabel(restaurant, favorite)}">
                    <span aria-hidden="true">${favorite ? '♥' : '♡'}</span>
                </button>
            </div>
            <span class="restaurant-category pill">${labelFor(CATEGORIES, restaurant.category)}</span>
            <div class="restaurant-details">
                <span class="restaurant-price" title="Price level">${restaurant.price || 'N/A'}</span>
                <span class="restaurant-distance">${formatDistance(restaurant.distanceMiles)}</span>
                <span class="restaurant-rating" role="img"
                      aria-label="Rated ${restaurant.rating} out of 5">${formatRating(restaurant.rating)}</span>
            </div>
            ${tags.length ? html`
                <ul class="dietary-tags" aria-label="Dietary options">
                    ${tags.map(tag => html`<li class="dietary-tag">${labelFor(DIETARY_OPTIONS, tag)}</li>`)}
                </ul>` : ''}
            <p class="restaurant-description">${restaurant.description || ''}</p>
            <label class="compare-toggle">
                <input type="checkbox" class="compare-checkbox" ${isCompared ? html`checked` : ''}> Compare
            </label>
        </div>
    `);

    return card;
}

/**
 * @param {Object} options
 * @param {HTMLElement} options.container - The <ul> that holds the cards
 * @param {HTMLElement} options.loadMore - Wrapper around the "load more" button
 * @param {(restaurant: Object) => void} options.onOpen
 * @param {{has: (id: number) => boolean, toggle: (id: number) => boolean}} options.compare
 * @param {(message: string) => void} options.onCompareRejected
 * @param {() => Date} [options.now]
 */
export function initRestaurantList({ container, loadMore, onOpen, compare, onCompareRejected, now = () => new Date() }) {
    const loadMoreButton = qs('button', loadMore);
    let items = [];
    let query = '';
    let visibleCount = 0;

    const byId = id => items.find(restaurant => restaurant.id === id);
    const cardId = element => Number(element.closest('.restaurant-card').dataset.id);

    function buildCards(restaurants) {
        const fragment = document.createDocumentFragment();
        const renderedAt = now();
        restaurants.forEach(restaurant => {
            if (!validateRestaurant(restaurant).valid) {
                console.warn('RestaurantList: skipping invalid restaurant', restaurant);
                return;
            }
            fragment.append(createCard(restaurant, {
                query,
                now: renderedAt,
                isCompared: compare.has(restaurant.id)
            }));
        });
        return fragment;
    }

    function updateLoadMore() {
        const remaining = items.length - visibleCount;
        loadMore.hidden = remaining <= 0;
        if (remaining > 0) {
            loadMoreButton.textContent = `Load more (${remaining} more)`;
        }
    }

    /**
     * Replaces the list with the first page of `restaurants`.
     * @param {Object[]} restaurants - Already filtered and sorted
     * @param {Object} [options]
     * @param {string} [options.query] - Search text to highlight in names
     */
    function render(restaurants, { query: nextQuery = '' } = {}) {
        items = restaurants;
        query = nextQuery;
        visibleCount = Math.min(UI.PAGE_SIZE, items.length);

        if (items.length === 0) {
            setHtml(container, html`
                <li class="no-results">
                    <strong>No restaurants match your filters.</strong>
                    Try removing a filter or widening the distance.
                </li>
            `);
        } else {
            container.replaceChildren(buildCards(items.slice(0, visibleCount)));
        }
        updateLoadMore();
    }

    function showMore() {
        const nextCount = Math.min(visibleCount + UI.PAGE_SIZE, items.length);
        const fragment = buildCards(items.slice(visibleCount, nextCount));
        const firstNew = fragment.firstElementChild;
        container.append(fragment);
        visibleCount = nextCount;
        updateLoadMore();
        // The button may have just disappeared; continue from the first new card.
        firstNew?.querySelector('.card-link')?.focus({ preventScroll: true });
    }

    /** Updates heart buttons after a favorite changed (id null = refresh all). */
    function syncFavorites(id = null) {
        qsa('.restaurant-card', container).forEach(card => {
            const restaurant = byId(Number(card.dataset.id));
            if (!restaurant || (id !== null && restaurant.id !== id)) {
                return;
            }
            const favorite = isFavorite(restaurant.id);
            const button = qs('.favorite-btn', card);
            button.setAttribute('aria-pressed', String(favorite));
            button.setAttribute('aria-label', favoriteLabel(restaurant, favorite));
            button.firstElementChild.textContent = favorite ? '♥' : '♡';
        });
    }

    /** Re-ticks the compare boxes after the comparison changed elsewhere. */
    function syncCompare() {
        qsa('.restaurant-card', container).forEach(card => {
            qs('.compare-checkbox', card).checked = compare.has(Number(card.dataset.id));
        });
    }

    delegate(container, 'click', '.card-link', (event, link) => {
        // Leave modified clicks alone so "open in new tab" keeps working
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
            return;
        }
        event.preventDefault();
        const restaurant = byId(cardId(link));
        if (restaurant) {
            onOpen(restaurant);
        }
    });

    delegate(container, 'click', '.favorite-btn', (event, button) => {
        toggleFavorite(cardId(button));
    });

    delegate(container, 'change', '.compare-checkbox', (event, checkbox) => {
        const accepted = compare.toggle(cardId(checkbox), checkbox.checked);
        if (!accepted) {
            checkbox.checked = false;
            onCompareRejected(`You can compare up to ${UI.MAX_COMPARE} restaurants`);
        }
    });

    // "error" does not bubble, so listen in the capture phase
    container.addEventListener('error', event => {
        if (event.target instanceof HTMLImageElement) {
            event.target.closest('.card-media')?.classList.add('image-failed');
        }
    }, true);

    loadMoreButton.addEventListener('click', showMore);

    return { render, syncFavorites, syncCompare };
}
