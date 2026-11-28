/**
 * Project-level consistency checks: things that live in more than one file
 * and would otherwise drift apart silently.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRestaurant } from '../js/lib/utils.js';
import { normalizeSchedule, formatSchedule } from '../js/lib/schedule.js';
import { CATEGORIES, DIETARY_OPTIONS, PRICE_RANGES, STORAGE_KEYS, isOption } from '../js/config.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8');

function listFiles(dir) {
    return readdirSync(join(root, dir)).flatMap(name => {
        const path = join(dir, name);
        return statSync(join(root, path)).isDirectory() ? listFiles(path) : [path.split(sep).join('/')];
    });
}

describe('restaurant data', () => {
    const { restaurants } = JSON.parse(read('data/restaurants.json'));

    test('has restaurants with unique ids', () => {
        expect(restaurants.length).toBeGreaterThan(0);
        expect(new Set(restaurants.map(r => r.id)).size).toBe(restaurants.length);
    });

    test.each(restaurants.map(r => [r.name, r]))('%s is complete and valid', (name, restaurant) => {
        expect(validateRestaurant(restaurant)).toEqual({ valid: true, errors: [] });

        expect(isOption(CATEGORIES, restaurant.category)).toBe(true);
        expect(isOption(PRICE_RANGES, restaurant.price)).toBe(true);
        restaurant.dietaryTags.forEach(tag => expect(isOption(DIETARY_OPTIONS, tag)).toBe(true));

        expect(restaurant.distanceMiles).toBeGreaterThan(0);
        expect(typeof restaurant.address).toBe('string');
        expect(restaurant.image).toMatch(/^https:\/\//);
        expect(restaurant.menuHighlights.length).toBeGreaterThan(0);

        // Every rule in the schedule must be usable, or opening hours go missing
        expect(normalizeSchedule(restaurant.schedule)).toHaveLength(restaurant.schedule.length);
        expect(formatSchedule(restaurant.schedule)).not.toBe('');
    });
});

describe('service worker', () => {
    const source = read('sw.js');
    const precached = [...source.matchAll(/^\s+'([^']+)',?$/gm)].map(match => match[1]);

    test('pre-caches every script, so the app starts offline', () => {
        const scripts = listFiles('js');
        expect(scripts.length).toBeGreaterThan(5);
        expect(precached).toEqual(expect.arrayContaining(scripts));
    });

    test('pre-caches the page, styles, data, manifest and icons', () => {
        expect(precached).toEqual(expect.arrayContaining([
            './', 'index.html', 'css/styles.css', 'data/restaurants.json', 'manifest.json', ...listFiles('icons')
        ]));
    });

    test('only lists files that exist', () => {
        precached.filter(url => url !== './').forEach(url => {
            expect(() => statSync(join(root, url))).not.toThrow();
        });
    });

    // Root-absolute paths break when the site is hosted under a sub-path
    test('uses only relative URLs', () => {
        precached.forEach(url => expect(url.startsWith('/')).toBe(false));
        expect(source).not.toMatch(/['"`]\/(?!\/)[\w.]/);
    });
});

describe('web app manifest', () => {
    const manifest = JSON.parse(read('manifest.json'));

    test('is relative to wherever the site is hosted', () => {
        expect(manifest.start_url).toBe('./');
        expect(manifest.scope).toBe('./');
    });

    test('references icons that exist', () => {
        expect(manifest.icons.length).toBeGreaterThan(0);
        manifest.icons.forEach(icon => {
            expect(icon.src.startsWith('/')).toBe(false);
            expect(() => statSync(join(root, icon.src))).not.toThrow();
        });
    });
});

describe('index.html', () => {
    const page = read('index.html');

    test('loads the entry module and the pre-paint theme script', () => {
        expect(page).toMatch(/<script type="module" src="js\/main\.js"><\/script>/);
        expect(page).toMatch(/<script src="js\/theme-init\.js"><\/script>/);
    });

    test('has no inline scripts, styles or event handlers (required by the CSP)', () => {
        expect(page).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
        expect(page).not.toMatch(/<style[\s>]/);
        expect(page).not.toMatch(/\son[a-z]+\s*=/i);
        expect(page).not.toMatch(/\sstyle\s*=/i);
    });

    test('every label points at a control that exists', () => {
        const ids = new Set([...page.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]));
        const targets = [...page.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map(match => match[1]);

        expect(targets.length).toBeGreaterThan(0);
        targets.forEach(target => expect(ids.has(target)).toBe(true));
    });

    test('references local files that exist', () => {
        const urls = [...page.matchAll(/\s(?:src|href)="([^"#]+)"/g)]
            .map(match => match[1])
            .filter(url => !/^[a-z]+:/i.test(url));

        expect(urls.length).toBeGreaterThan(3);
        urls.forEach(url => expect(() => statSync(join(root, url))).not.toThrow());
    });
});

describe('theme-init.js', () => {
    // It runs before modules load, so it cannot import the key from config.js
    test('reads the same storage key as the rest of the app', () => {
        expect(read('js/theme-init.js')).toContain(`'${STORAGE_KEYS.THEME}'`);
    });
});

describe('source modules', () => {
    test('import only files that exist', () => {
        listFiles('js').filter(file => file !== 'js/theme-init.js').forEach(file => {
            const imports = [...read(file).matchAll(/from '(\.[^']+)'/g)].map(match => match[1]);
            imports.forEach(specifier => {
                const target = relative(root, join(root, file, '..', specifier));
                expect(() => statSync(join(root, target))).not.toThrow();
            });
        });
    });
});
