/**
 * End-to-end tests for Farmingdale Lunch Guide.
 *
 * These assert on user-visible behaviour (what is on screen, what is focused,
 * what persists) rather than on implementation details such as CSS class
 * names, so they keep working when the internals are refactored.
 */

import { test, expect } from '@playwright/test';

const TOTAL_RESTAURANTS = 10;
const PAGE_SIZE = 6;

/** Loads the app and waits for the first page of restaurants. */
async function openApp(page, path = '/') {
    await page.goto(path);
    await page.waitForSelector('.restaurant-card', { timeout: 10000 });
}

/** Freezes "now" before the app loads so open/closed status is deterministic. */
async function openAppAt(page, date, path = '/') {
    await page.clock.install({ time: date });
    await openApp(page, path);
}

const cards = page => page.locator('.restaurant-card');
const detail = page => page.locator('#restaurant-modal');

/** Shows every restaurant matching the current filters (clicks "load more" until gone). */
async function loadAll(page) {
    const more = page.locator('#load-more-btn');
    while (await more.isVisible()) {
        await more.click();
    }
}

/** True when the page background is rendered dark. */
async function hasDarkBackground(page) {
    return page.evaluate(() => {
        const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g).map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.35;
    });
}

async function selectInDropdown(page, dropdown, value) {
    await page.click(`#${dropdown}-trigger`);
    await page.check(`#${dropdown}-dropdown input[value="${value}"]`);
    // Close the dropdown by clicking elsewhere
    await page.locator('header h1').click();
}

async function setMaxDistance(page, miles) {
    await page.locator('#distance-slider').evaluate((slider, value) => {
        slider.value = String(value);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        slider.dispatchEvent(new Event('change', { bubbles: true }));
    }, miles);
}

test.describe('Farmingdale Lunch Guide', () => {
    test.describe('Initial load', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('displays the header', async ({ page }) => {
            await expect(page.locator('header h1')).toHaveText('Farmingdale Lunch Guide');
        });

        test('loads restaurants a page at a time', async ({ page }) => {
            await expect(cards(page)).toHaveCount(PAGE_SIZE);
            await page.click('#load-more-btn');
            await expect(cards(page)).toHaveCount(TOTAL_RESTAURANTS);
            await expect(page.locator('#load-more-btn')).toBeHidden();
        });

        test('shows the key facts on each card', async ({ page }) => {
            const firstCard = cards(page).first();
            await expect(firstCard.locator('.restaurant-name')).toBeVisible();
            await expect(firstCard.locator('.restaurant-category')).toBeVisible();
            await expect(firstCard.locator('.restaurant-price')).toBeVisible();
            await expect(firstCard.locator('.restaurant-distance')).toBeVisible();
            await expect(firstCard.locator('.restaurant-rating')).toBeVisible();
        });

        test('reports how many restaurants are shown', async ({ page }) => {
            await expect(page.locator('#results-count')).toHaveText(/^10 restaurants/);
        });

        test('runs without script errors or security-policy violations', async ({ page }) => {
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => {
                if (message.type() === 'error' && /Content Security Policy|Refused to/i.test(message.text())) {
                    errors.push(message.text());
                }
            });

            await page.reload();
            await page.waitForSelector('.restaurant-card');
            await loadAll(page);
            await page.fill('#search-input', 'pizza');
            await expect(page.locator('#results-count')).toHaveText(/ of 10/);
            await cards(page).first().locator('.favorite-btn').click();
            await cards(page).first().click();
            await expect(detail(page)).toBeVisible();
            await detail(page).locator('.gallery-thumb').nth(1).click();
            await page.keyboard.press('Escape');
            await page.click('#theme-toggle');
            await page.click('#settings-toggle');
            await expect(page.locator('#settings-panel')).toBeVisible();

            expect(errors).toEqual([]);
        });
    });

    test.describe('Filtering', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('filters by price', async ({ page }) => {
            await page.selectOption('#price-filter', '$');
            await expect(page.locator('#results-count')).toHaveText(/ of 10/);
            await loadAll(page);

            const prices = await cards(page).locator('.restaurant-price').allTextContents();
            expect(prices.length).toBeGreaterThan(0);
            prices.forEach(price => expect(price.trim()).toBe('$'));
        });

        test('filters by category using the multi-select', async ({ page }) => {
            await selectInDropdown(page, 'category', 'pizza');
            await expect(page.locator('#results-count')).toHaveText(/^2 of 10/);

            const categories = await cards(page).locator('.restaurant-category').allTextContents();
            categories.forEach(category => expect(category.trim().toLowerCase()).toBe('pizza'));
        });

        test('combines several categories', async ({ page }) => {
            await selectInDropdown(page, 'category', 'pizza');
            await selectInDropdown(page, 'category', 'deli');
            await expect(page.locator('#results-count')).toHaveText(/^4 of 10/);
        });

        test('filters by dietary need', async ({ page }) => {
            await selectInDropdown(page, 'dietary', 'vegan');
            await expect(page.locator('#results-count')).toHaveText(/^3 of 10/);
            await expect(cards(page)).toHaveCount(3);
        });

        test('requires every selected dietary need', async ({ page }) => {
            await selectInDropdown(page, 'dietary', 'vegan');
            await selectInDropdown(page, 'dietary', 'gluten-free');
            await expect(page.locator('#results-count')).toHaveText(/^2 of 10/);
            await expect(page.locator('.restaurant-name')).toHaveText(['The Study Cafe', 'Greenleaf Salads']);
        });

        test('limits results by distance', async ({ page }) => {
            await setMaxDistance(page, 0.3);
            await expect(page.locator('#results-count')).toHaveText(/^4 of 10/);

            const distances = await cards(page).locator('.restaurant-distance').allTextContents();
            distances.forEach(distance => expect(parseFloat(distance)).toBeLessThanOrEqual(0.3));
        });

        test('searches restaurants', async ({ page }) => {
            await page.fill('#search-input', 'pizza');
            await expect(page.locator('#results-count')).toHaveText(/ of 10/);
            expect(await cards(page).count()).toBeGreaterThan(0);
        });

        test('searches menu items, not just names', async ({ page }) => {
            await page.fill('#search-input', 'burrito');
            await expect(page.locator('#results-count')).toHaveText(/^1 of 10/);
            await expect(page.locator('.restaurant-name')).toHaveText(['Taco Town']);
        });

        test('remembers only searches the user committed', async ({ page }) => {
            const search = page.locator('#search-input');
            // Type slowly enough that each keystroke filters the list on its own
            await search.pressSequentially('piz', { delay: 400 });
            await search.pressSequentially('za');
            await search.press('Enter');

            const remembered = await page.locator('#recent-searches option').evaluateAll(
                options => options.map(option => option.value)
            );
            expect(remembered).toEqual(['pizza']);
        });

        test('shows a message when nothing matches', async ({ page }) => {
            await page.fill('#search-input', 'xyznonexistent');
            await expect(page.locator('.no-results')).toBeVisible();
            await expect(cards(page)).toHaveCount(0);
        });

        test('lists active filters as removable chips', async ({ page }) => {
            await page.selectOption('#price-filter', '$$');
            await page.fill('#search-input', 'deli');
            await expect(page.locator('.filter-chip')).not.toHaveCount(0);
            await expect(page.locator('#results-count')).toHaveText(/^1 of 10/);

            // Removing the search chip keeps the price filter
            await page.locator('.filter-chip', { hasText: 'deli' }).click();
            await expect(page.locator('#search-input')).toHaveValue('');
            await expect(page.locator('#price-filter')).toHaveValue('$$');

            // "Clear all" resets everything
            await page.fill('#search-input', 'deli');
            await page.locator('.filter-chip', { hasText: /clear all/i }).click();
            await expect(page.locator('#results-count')).toHaveText(/^10 restaurants/);
            await expect(page.locator('#price-filter')).toHaveValue('all');
        });
    });

    test.describe('Open now', () => {
        test('keeps restaurants that are open at lunchtime', async ({ page }) => {
            // Wednesday 12:30 — every restaurant is open
            await openAppAt(page, new Date(2026, 10, 25, 12, 30));
            await page.locator('label', { hasText: /open now/i }).click();
            await expect(page.locator('#results-count')).toHaveText(/^10 restaurants/);
        });

        test('uses weekend hours on a Sunday', async ({ page }) => {
            // Sunday 12:30 — weekday-only and Mon-Sat places are closed,
            // while places with Sunday hours are open
            await openAppAt(page, new Date(2026, 10, 22, 12, 30));
            await page.locator('label', { hasText: /open now/i }).click();
            await expect(page.locator('#results-count')).toHaveText(/^6 of 10/);

            await page.fill('#search-input', 'Campus Pizza');
            await expect(page.locator('.restaurant-name')).toHaveText(['Campus Pizza']);
            await page.fill('#search-input', 'Main Street Deli');
            await expect(page.locator('.no-results')).toBeVisible();
        });

        test('hides everything late at night', async ({ page }) => {
            // Wednesday 23:30 — every restaurant is closed
            await openAppAt(page, new Date(2026, 10, 25, 23, 30));
            await page.locator('label', { hasText: /open now/i }).click();
            await expect(page.locator('.no-results')).toBeVisible();
        });
    });

    test.describe('Sorting', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('sorts by rating by default', async ({ page }) => {
            await loadAll(page);
            const ratings = await page.locator('.restaurant-rating').allTextContents();
            const numeric = ratings.map(r => parseFloat(r.match(/\d\.\d/)[0]));

            expect(numeric).toHaveLength(TOTAL_RESTAURANTS);
            for (let i = 1; i < numeric.length; i++) {
                expect(numeric[i]).toBeLessThanOrEqual(numeric[i - 1]);
            }
        });

        test('sorts by name', async ({ page }) => {
            await page.selectOption('#sort-select', 'name');
            await expect(cards(page).first().locator('.restaurant-name')).toHaveText('Burger Barn');
            await loadAll(page);

            const names = await page.locator('.restaurant-name').allTextContents();
            expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
        });

        test('sorts by distance', async ({ page }) => {
            await page.selectOption('#sort-select', 'distance');
            await expect(cards(page).first().locator('.restaurant-name')).toHaveText('The Study Cafe');
            await loadAll(page);

            const distances = await page.locator('.restaurant-distance').allTextContents();
            const numeric = distances.map(d => parseFloat(d));
            for (let i = 1; i < numeric.length; i++) {
                expect(numeric[i]).toBeGreaterThanOrEqual(numeric[i - 1]);
            }
        });
    });

    test.describe('Favorites', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('adds a restaurant to favorites', async ({ page }) => {
            const favoriteBtn = cards(page).first().locator('.favorite-btn');
            await favoriteBtn.click();

            await expect(favoriteBtn).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('#favorites-container .favorite-item')).toHaveCount(1);
        });

        test('removes a restaurant from favorites', async ({ page }) => {
            const favoriteBtn = cards(page).first().locator('.favorite-btn');
            await favoriteBtn.click();
            await favoriteBtn.click();

            await expect(favoriteBtn).toHaveAttribute('aria-pressed', 'false');
            await expect(page.locator('.empty-favorites')).toBeVisible();
        });

        test('removes a favorite from the favorites section', async ({ page }) => {
            const favoriteBtn = cards(page).first().locator('.favorite-btn');
            await favoriteBtn.click();

            await page.locator('#favorites-container .remove-favorite').first().click();

            await expect(favoriteBtn).toHaveAttribute('aria-pressed', 'false');
            await expect(page.locator('#favorites-container .favorite-item')).toHaveCount(0);
        });

        test('keeps favorites after a reload', async ({ page }) => {
            const firstCard = cards(page).first();
            const name = await firstCard.locator('.restaurant-name').textContent();
            await firstCard.locator('.favorite-btn').click();

            await page.reload();
            await page.waitForSelector('.restaurant-card');

            await expect(cards(page).first().locator('.favorite-btn')).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('#favorites-container .favorite-item').first()).toContainText(name.trim());
        });

        test('confirms with a notification', async ({ page }) => {
            await cards(page).first().locator('.favorite-btn').click();
            const toast = page.locator('.toast').first();
            await expect(toast).toBeVisible();
            await expect(toast).toContainText('favorites');
        });
    });

    test.describe('Restaurant details', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('opens when a card is clicked', async ({ page }) => {
            await expect(detail(page)).toBeHidden();
            await cards(page).first().click();
            await expect(detail(page)).toBeVisible();
        });

        test('shows the details of the chosen restaurant', async ({ page }) => {
            const firstCard = cards(page).first();
            const name = (await firstCard.locator('.restaurant-name').textContent()).trim();
            await firstCard.click();

            await expect(detail(page).locator('.modal-name')).toHaveText(name);
            await expect(detail(page).locator('.menu-list li')).toHaveCount(3);
            await expect(detail(page).locator('.modal-walk-time')).toContainText('min walk');
            await expect(detail(page).locator('.modal-directions-btn'))
                .toHaveAttribute('href', /google\.com\/maps/);
        });

        test('closes with the close button', async ({ page }) => {
            await cards(page).first().click();
            await detail(page).locator('.modal-close').click();
            await expect(detail(page)).toBeHidden();
        });

        test('closes when the backdrop is clicked', async ({ page }) => {
            await cards(page).first().click();
            await expect(detail(page)).toBeVisible();
            // Top-left corner of the viewport is backdrop, not the content card
            await page.mouse.click(5, 5);
            await expect(detail(page)).toBeHidden();
        });

        test('closes with Escape', async ({ page }) => {
            await cards(page).first().click();
            await expect(detail(page)).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(detail(page)).toBeHidden();
        });

        test('toggles the favorite from inside the details', async ({ page }) => {
            const firstCard = cards(page).first();
            await firstCard.click();

            await detail(page).locator('.modal-favorite-btn').click();
            await expect(detail(page).locator('.modal-favorite-btn')).toContainText(/remove/i);

            await page.keyboard.press('Escape');
            await expect(firstCard.locator('.favorite-btn')).toHaveAttribute('aria-pressed', 'true');
        });

        test('saves a personal note', async ({ page }) => {
            const firstCard = cards(page).first();
            await firstCard.click();
            await detail(page).locator('.modal-note-input').fill('Ask for extra pesto');
            await detail(page).locator('.modal-save-note-btn').click();
            await page.keyboard.press('Escape');

            await page.reload();
            await page.waitForSelector('.restaurant-card');
            await cards(page).first().click();
            await expect(detail(page).locator('.modal-note-input')).toHaveValue('Ask for extra pesto');
        });

        test('tracks visits', async ({ page }) => {
            await cards(page).first().click();
            const visited = detail(page).locator('.modal-visited-btn');
            await expect(visited).toContainText(/mark visited/i);
            await visited.click();
            await expect(visited).not.toContainText(/mark visited/i);
            await expect(visited).toContainText(/visited/i);
        });
    });

    test.describe('Comparison', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('compares restaurants side by side', async ({ page }) => {
            const panel = page.locator('#comparison-panel');
            await expect(panel).toBeHidden();

            const names = await page.locator('.restaurant-name').allTextContents();
            await cards(page).nth(0).locator('.compare-checkbox').check();
            await cards(page).nth(1).locator('.compare-checkbox').check();

            await expect(panel).toBeVisible();
            await expect(panel).toContainText(names[0].trim());
            await expect(panel).toContainText(names[1].trim());

            await page.click('#clear-compare');
            await expect(panel).toBeHidden();
            await expect(cards(page).nth(0).locator('.compare-checkbox')).not.toBeChecked();
        });

        test('allows at most three restaurants', async ({ page }) => {
            for (let i = 0; i < 3; i++) {
                await cards(page).nth(i).locator('.compare-checkbox').check();
            }
            const fourth = cards(page).nth(3).locator('.compare-checkbox');
            await fourth.click();
            await expect(fourth).not.toBeChecked();
        });
    });

    test.describe('Settings', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('applies and remembers a default sort order', async ({ page }) => {
            const settings = page.locator('#settings-panel');
            await expect(settings).toBeHidden();
            await page.click('#settings-toggle');
            await expect(settings).toBeVisible();

            await page.selectOption('#default-sort', 'name');
            await page.click('#save-settings-btn');

            await expect(settings).toBeHidden();
            await expect(page.locator('#sort-select')).toHaveValue('name');
            await expect(cards(page).first().locator('.restaurant-name')).toHaveText('Burger Barn');

            await page.reload();
            await page.waitForSelector('.restaurant-card');
            await expect(page.locator('#sort-select')).toHaveValue('name');
        });
    });

    test.describe('Dark mode', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('switches the theme', async ({ page }) => {
            expect(await hasDarkBackground(page)).toBe(false);
            await page.click('#theme-toggle');
            await expect.poll(() => hasDarkBackground(page)).toBe(true);
        });

        test('remembers the theme after a reload', async ({ page }) => {
            await page.click('#theme-toggle');
            await expect.poll(() => hasDarkBackground(page)).toBe(true);

            await page.reload();
            await page.waitForSelector('.restaurant-card');
            await expect.poll(() => hasDarkBackground(page)).toBe(true);
        });
    });

    test.describe('System colour scheme', () => {
        test.use({ colorScheme: 'dark' });

        test('follows a dark system setting until the user chooses otherwise', async ({ page }) => {
            await openApp(page);
            expect(await hasDarkBackground(page)).toBe(true);
            await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-pressed', 'true');

            // An explicit choice wins over the system setting, and is remembered
            await page.click('#theme-toggle');
            await expect.poll(() => hasDarkBackground(page)).toBe(false);
            await page.reload();
            await page.waitForSelector('.restaurant-card');
            expect(await hasDarkBackground(page)).toBe(false);
        });

        test('switches live when the system setting changes', async ({ page }) => {
            await openApp(page);
            await page.emulateMedia({ colorScheme: 'light' });
            await expect.poll(() => hasDarkBackground(page)).toBe(false);
        });
    });

    test.describe('Keyboard and accessibility', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('offers a skip link as the first focusable element', async ({ page }) => {
            await page.keyboard.press('Tab');
            await expect(page.locator('.skip-link')).toBeFocused();
        });

        test('opens a restaurant from the keyboard', async ({ page }) => {
            // Tab forward until focus lands inside a restaurant card
            let insideCard = false;
            for (let i = 0; i < 40 && !insideCard; i++) {
                await page.keyboard.press('Tab');
                insideCard = await page.evaluate(
                    () => Boolean(document.activeElement && document.activeElement.closest('.restaurant-card'))
                );
            }
            expect(insideCard).toBe(true);

            await page.keyboard.press('Enter');
            await expect(detail(page)).toBeVisible();
        });

        test('focuses search with "/"', async ({ page }) => {
            await page.locator('header h1').click();
            await page.keyboard.press('/');
            await expect(page.locator('#search-input')).toBeFocused();
        });

        test('shows the shortcut help with "?"', async ({ page }) => {
            const help = page.locator('#shortcuts-modal');
            await expect(help).toBeHidden();
            await page.locator('header h1').click();
            await page.keyboard.press('?');
            await expect(help).toBeVisible();
        });

        test('leaves browser shortcuts such as Ctrl+D alone', async ({ page }) => {
            await page.locator('header h1').click();
            await page.keyboard.press('Control+d');
            await page.keyboard.press('Meta+d');
            expect(await hasDarkBackground(page)).toBe(false);

            await page.keyboard.press('d');
            await expect.poll(() => hasDarkBackground(page)).toBe(true);
        });

        test('ignores shortcuts while typing in the search box', async ({ page }) => {
            await page.locator('#search-input').pressSequentially('deli food?');
            await expect(page.locator('#search-input')).toHaveValue('deli food?');
            await expect(page.locator('#shortcuts-modal')).toBeHidden();
            expect(await hasDarkBackground(page)).toBe(false);
        });

        test('returns focus to the restaurant after closing its details', async ({ page }) => {
            const link = cards(page).nth(1).locator('.card-link');
            await link.focus();
            await page.keyboard.press('Enter');
            await expect(detail(page)).toBeVisible();

            // Focus is held inside the dialog while it is open
            for (let i = 0; i < 25; i++) {
                await page.keyboard.press('Tab');
            }
            expect(await page.evaluate(() => Boolean(document.activeElement.closest('#restaurant-modal')))).toBe(true);

            await page.keyboard.press('Escape');
            await expect(link).toBeFocused();
        });

        test('labels every filter control', async ({ page }) => {
            for (const id of ['search-input', 'price-filter', 'sort-select', 'distance-slider']) {
                expect(await page.locator(`#${id}`).evaluate(control => control.labels.length)).toBeGreaterThan(0);
            }
            await expect(page.getByRole('switch', { name: /open now/i })).toBeVisible();
        });
    });

    test.describe('Links and sharing', () => {
        test('opens a restaurant directly from its link', async ({ page }) => {
            await openApp(page, '/?restaurant=7');
            await expect(detail(page)).toBeVisible();
            await expect(detail(page).locator('.modal-name')).toHaveText("Napoli's Pizzeria");

            await page.keyboard.press('Escape');
            await expect(detail(page)).toBeHidden();
            expect(new URL(page.url()).search).toBe('');
        });

        test('puts the open restaurant in the address bar', async ({ page }) => {
            await openApp(page);
            await cards(page).first().click();
            await expect(detail(page)).toBeVisible();
            expect(new URL(page.url()).searchParams.get('restaurant')).toBe('10');
        });

        test('keeps filters in the address bar across a reload', async ({ page }) => {
            await openApp(page);
            await page.selectOption('#price-filter', '$');
            await page.selectOption('#sort-select', 'distance');
            await selectInDropdown(page, 'category', 'fast-food');
            await expect(page.locator('#results-count')).toHaveText(/^2 of 10/);

            const params = new URL(page.url()).searchParams;
            expect(params.get('price')).toBe('1');
            expect(params.get('sort')).toBe('distance');
            expect(params.get('category')).toBe('fast-food');

            await page.reload();
            await page.waitForSelector('.restaurant-card');
            await expect(page.locator('#results-count')).toHaveText(/^2 of 10/);
            await expect(page.locator('#price-filter')).toHaveValue('$');
            await expect(page.locator('#sort-select')).toHaveValue('distance');
            await expect(page.locator('.restaurant-name')).toHaveText(['Burger Barn', 'Taco Town']);
        });

        test('ignores a link to a restaurant that does not exist', async ({ page }) => {
            await openApp(page, '/?restaurant=999');
            await expect(detail(page)).toBeHidden();
            await expect(cards(page)).toHaveCount(PAGE_SIZE);
        });

        test.describe('share button', () => {
            test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

            test('copies a link that opens the same restaurant', async ({ page }) => {
                // Force the clipboard path so the test does not depend on a system share sheet
                await page.addInitScript(() => {
                    Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true });
                });
                await openApp(page);
                await page.fill('#search-input', 'taco');
                await expect(page.locator('#results-count')).toHaveText(/^1 of 10/);
                await cards(page).first().click();
                await detail(page).locator('.modal-share-btn').click();
                await expect(page.locator('.toast').first()).toContainText(/copied/i);

                const shared = await page.evaluate(() => navigator.clipboard.readText());
                expect(new URL(shared).search).toBe('?restaurant=8');

                await page.goto(shared);
                await expect(detail(page).locator('.modal-name')).toHaveText('Taco Town');
            });
        });
    });

    test.describe('Favorites list', () => {
        test.beforeEach(async ({ page }) => openApp(page));

        test('opens a favorite\'s details from the list', async ({ page }) => {
            const name = (await cards(page).nth(2).locator('.restaurant-name').textContent()).trim();
            await cards(page).nth(2).locator('.favorite-btn').click();

            await page.locator('#favorites-container .favorite-open').click();
            await expect(detail(page).locator('.modal-name')).toHaveText(name);
        });

        test('shows notifications above an open dialog', async ({ page }) => {
            await cards(page).first().click();
            await detail(page).locator('.modal-favorite-btn').click();

            const toast = page.locator('.toast').first();
            await expect(toast).toBeVisible();
            await expect(toast).toBeInViewport();
            // A modal dialog covers everything except the browser's top layer,
            // so the notifications must be promoted into it to stay visible
            expect(await page.locator('#toast-container').evaluate(
                container => container.matches(':popover-open')
            )).toBe(true);
        });
    });

    test.describe('Layout', () => {
        test.use({ viewport: { width: 360, height: 740 } });

        test('keeps the header buttons clear of the title on a phone', async ({ page }) => {
            await openApp(page);
            const title = await page.locator('header h1').boundingBox();
            const actions = await page.locator('.header-actions').boundingBox();

            const overlaps = title.x < actions.x + actions.width && actions.x < title.x + title.width
                && title.y < actions.y + actions.height && actions.y < title.y + title.height;
            expect(overlaps).toBe(false);
        });

        test('never scrolls sideways', async ({ page }) => {
            await openApp(page);
            await loadAll(page);
            const overflow = await page.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth
            );
            expect(overflow).toBeLessThanOrEqual(0);
        });
    });

    test.describe('Loading failure', () => {
        // Without this the service worker takes over part-way through and
        // fetches the data itself, bypassing the simulated outage
        test.use({ serviceWorkers: 'block' });

        test('shows an error with a working retry when the data cannot be loaded', async ({ page }) => {
            let failing = true;
            await page.route('**/data/restaurants.json', route => (
                failing ? route.fulfill({ status: 500, body: 'Server error' }) : route.continue()
            ));

            await page.goto('/');
            const error = page.locator('#error-display');
            await expect(error).toBeVisible({ timeout: 15000 });
            await expect(error).toContainText(/temporarily unavailable/i);
            await expect(cards(page)).toHaveCount(0);

            failing = false;
            await page.click('#retry-btn');
            await expect(cards(page)).toHaveCount(PAGE_SIZE);
            await expect(error).toBeHidden();
        });
    });

    test.describe('Offline', () => {
        test('still works offline after the first visit', async ({ page, context }) => {
            await openApp(page);
            // Wait until the service worker has cached the app and controls the page
            await page.evaluate(async () => {
                await navigator.serviceWorker.ready;
                if (!navigator.serviceWorker.controller) {
                    await new Promise(resolve => {
                        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
                    });
                }
            });

            await context.setOffline(true);
            await page.reload();

            await expect(cards(page)).toHaveCount(PAGE_SIZE);
            await expect(page.locator('#results-count')).toHaveText(/^10 restaurants/);
            await cards(page).first().click();
            await expect(detail(page).locator('.menu-list li')).toHaveCount(3);
        });
    });
});
