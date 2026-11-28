/**
 * The restaurant detail dialog: photos, menu highlights, hours, a personal
 * note, visit tracking, sharing and directions.
 */
import { CATEGORIES, DIETARY_OPTIONS, UI, labelFor } from '../config.js';
import { qs, qsa, html, setHtml, delegate } from '../lib/dom.js';
import { formatRating, formatDistance, estimateWalkingTime, formatDate, imageUrl, telHref } from '../lib/format.js';
import { getOpenStatus, formatSchedule } from '../lib/schedule.js';
import * as Storage from '../services/storage.js';
import { isFavorite, toggleFavorite } from '../core/favorites.js';
import { restaurantUrl } from '../core/url-state.js';
import { setupDialog, openDialog } from './dialog.js';

/** Google Maps walking directions to a restaurant. */
export function directionsUrl(restaurant) {
    const destination = typeof restaurant.lat === 'number' && typeof restaurant.lng === 'number'
        ? `${restaurant.lat},${restaurant.lng}`
        : (restaurant.address || restaurant.name || '');
    return `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${encodeURIComponent(destination)}`;
}

/**
 * @param {Object} options
 * @param {HTMLDialogElement} options.dialog
 * @param {(restaurant: Object) => void} [options.onOpen]
 * @param {() => void} [options.onClose]
 * @param {{success: Function, error: Function, info: Function}} options.notify
 * @param {() => Date} [options.now]
 */
export function initDetailDialog({ dialog, onOpen, onClose, notify, now = () => new Date() }) {
    setupDialog(dialog, { onClose });

    const el = selector => qs(selector, dialog);
    const image = el('.modal-image');
    const gallery = el('.modal-photo-gallery');
    const noteInput = el('.modal-note-input');
    const favoriteButton = el('.modal-favorite-btn');
    const visitedButton = el('.modal-visited-btn');
    const visitDetail = el('.modal-visit-detail');

    let current = null;

    function showPhoto(url) {
        image.src = imageUrl(url, 800);
    }

    function renderGallery(restaurant) {
        const photos = Array.isArray(restaurant.photos) && restaurant.photos.length
            ? restaurant.photos
            : [restaurant.image].filter(Boolean);

        gallery.hidden = photos.length <= 1;
        setHtml(gallery, html`${photos.map((photo, index) => html`
            <button type="button" class="gallery-thumb" data-photo="${photo}"
                    aria-label="Show photo ${index + 1} of ${photos.length}" aria-pressed="${index === 0}">
                <img src="${imageUrl(photo, 160)}" alt="" width="64" height="64" loading="lazy" decoding="async">
            </button>
        `)}`);

        el('.modal-media').classList.remove('image-failed');
        showPhoto(photos[0] || '');
    }

    function renderFavorite() {
        const favorite = isFavorite(current.id);
        favoriteButton.setAttribute('aria-pressed', String(favorite));
        setHtml(favoriteButton, html`
            <span class="heart-icon" aria-hidden="true">${favorite ? '♥' : '♡'}</span>
            ${favorite ? 'Remove from favorites' : 'Add to favorites'}
        `);
    }

    function renderVisits() {
        const visit = Storage.getVisit(current.id);
        const visited = visit.count > 0;
        visitedButton.classList.toggle('visited', visited);
        visitedButton.textContent = visited
            ? `✓ Visited${visit.count > 1 ? ` (${visit.count})` : ''}`
            : '✓ Mark visited';
        visitDetail.textContent = visited ? `Last visit: ${formatDate(visit.lastVisited)}` : '';
        visitDetail.hidden = !visited;
    }

    function render(restaurant) {
        const status = getOpenStatus(restaurant.schedule, now(), UI.CLOSING_SOON_MINUTES);
        const tags = Array.isArray(restaurant.dietaryTags) ? restaurant.dietaryTags : [];
        const menu = Array.isArray(restaurant.menuHighlights) ? restaurant.menuHighlights : [];
        const phoneLink = telHref(restaurant.phone);

        renderGallery(restaurant);

        el('.modal-name').textContent = restaurant.name;
        el('.modal-category').textContent = labelFor(CATEGORIES, restaurant.category);
        el('.modal-price').textContent = restaurant.price || 'N/A';

        const rating = el('.modal-rating');
        rating.textContent = formatRating(restaurant.rating);
        rating.setAttribute('aria-label', `Rated ${restaurant.rating} out of 5`);

        const statusEl = el('.modal-status');
        statusEl.textContent = status.label;
        statusEl.className = `modal-status ${status.isOpen ? (status.closingSoon ? 'closing' : 'open') : 'closed'}`;

        const tagList = el('.modal-dietary-tags');
        tagList.hidden = tags.length === 0;
        setHtml(tagList, html`${tags.map(tag => html`<li class="dietary-tag">${labelFor(DIETARY_OPTIONS, tag)}</li>`)}`);

        el('.modal-description').textContent = restaurant.description || '';

        el('.modal-menu-highlights').hidden = menu.length === 0;
        setHtml(el('.menu-list'), html`${menu.map(item => html`
            <li>
                <span class="menu-item-name">${item.name || ''}</span>
                <span class="menu-item-price">${item.price || ''}</span>
            </li>
        `)}`);

        el('.modal-address').textContent = restaurant.address || 'N/A';
        el('.modal-distance').textContent = formatDistance(restaurant.distanceMiles);
        el('.modal-walk-time').textContent = estimateWalkingTime(restaurant.distanceMiles);
        setHtml(el('.modal-phone'), phoneLink
            ? html`<a href="${phoneLink}">${restaurant.phone}</a>`
            : html`${restaurant.phone || 'N/A'}`);
        el('.modal-hours').textContent = formatSchedule(restaurant.schedule) || 'N/A';

        noteInput.value = Storage.getNote(restaurant.id);
        el('.modal-directions-btn').href = directionsUrl(restaurant);

        renderFavorite();
        renderVisits();
    }

    /** Shows the dialog for a restaurant. */
    function open(restaurant) {
        current = restaurant;
        render(restaurant);
        openDialog(dialog);
        dialog.scrollTop = 0;
        onOpen?.(restaurant);
    }

    async function share() {
        const data = {
            title: current.name,
            text: `Check out ${current.name} near Farmingdale State College`,
            url: restaurantUrl(current.id)
        };

        try {
            if (typeof navigator.share === 'function') {
                await navigator.share(data);
            } else if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(data.url);
                notify.success('Link copied to clipboard');
            } else {
                notify.info(data.url);
            }
        } catch (error) {
            // Dismissing the system share sheet is not an error
            if (error?.name !== 'AbortError') {
                console.warn('DetailDialog: share failed:', error);
                notify.error('Unable to share this restaurant');
            }
        }
    }

    delegate(gallery, 'click', '.gallery-thumb', (event, thumb) => {
        showPhoto(thumb.dataset.photo);
        qsa('.gallery-thumb', gallery).forEach(other => {
            other.setAttribute('aria-pressed', String(other === thumb));
        });
    });

    image.addEventListener('error', () => el('.modal-media').classList.add('image-failed'));
    image.addEventListener('load', () => el('.modal-media').classList.remove('image-failed'));

    favoriteButton.addEventListener('click', () => toggleFavorite(current.id));

    el('.modal-save-note-btn').addEventListener('click', () => {
        const note = noteInput.value;
        if (Storage.setNote(current.id, note)) {
            notify.success(note.trim() === '' ? 'Note cleared' : 'Note saved');
        } else {
            notify.error('Could not save your note');
        }
    });

    visitedButton.addEventListener('click', () => {
        if (Storage.markVisited(current.id, now())) {
            renderVisits();
            notify.success('Marked as visited');
        } else {
            notify.error('Could not record your visit');
        }
    });

    el('.modal-share-btn').addEventListener('click', share);

    return {
        open,
        /** Refreshes the favorite button after favorites changed elsewhere. */
        syncFavorite: () => {
            if (dialog.open && current) {
                renderFavorite();
            }
        }
    };
}
