/**
 * Unit tests for lib/format.js and the html template helpers in lib/dom.js
 */
import { formatDistance, estimateWalkingTime, highlightText, formatDate, imageUrl, telHref } from '../js/lib/format.js';
import { html, setHtml, setOptions, delegate } from '../js/lib/dom.js';

describe('format', () => {
    describe('formatDistance', () => {
        test('formats miles to one decimal', () => {
            expect(formatDistance(0.5)).toBe('0.5 mi');
            expect(formatDistance(2)).toBe('2.0 mi');
        });

        test('returns N/A for missing or invalid distances', () => {
            expect(formatDistance(undefined)).toBe('N/A');
            expect(formatDistance('0.5 miles')).toBe('N/A');
            expect(formatDistance(-1)).toBe('N/A');
            expect(formatDistance(Infinity)).toBe('N/A');
        });
    });

    describe('estimateWalkingTime', () => {
        test('estimates at three miles per hour', () => {
            expect(estimateWalkingTime(0.5)).toBe('10 min walk');
            expect(estimateWalkingTime(1)).toBe('20 min walk');
        });

        test('accepts a different walking speed', () => {
            expect(estimateWalkingTime(1, 4)).toBe('15 min walk');
        });

        test('never shows zero minutes', () => {
            expect(estimateWalkingTime(0.01)).toBe('< 1 min walk');
        });

        test('returns N/A for invalid input', () => {
            expect(estimateWalkingTime({})).toBe('N/A');
            expect(estimateWalkingTime('0.5 miles')).toBe('N/A');
            expect(estimateWalkingTime(-2)).toBe('N/A');
        });
    });

    describe('highlightText', () => {
        test('wraps matches in <mark>, ignoring case', () => {
            expect(String(highlightText('Campus Pizza', 'pizza'))).toBe('Campus <mark>Pizza</mark>');
            expect(String(highlightText('Pizza pizza', 'PIZZA'))).toBe('<mark>Pizza</mark> <mark>pizza</mark>');
        });

        test('escapes the text around and inside matches', () => {
            expect(String(highlightText('<b>Tom & Jerry</b>', 'tom')))
                .toBe('&lt;b&gt;<mark>Tom</mark> &amp; Jerry&lt;/b&gt;');
        });

        test('treats the query as literal text, not a pattern', () => {
            expect(String(highlightText('Price (cheap) $', '(cheap)'))).toBe('Price <mark>(cheap)</mark> $');
            expect(String(highlightText('a.b', '.'))).toBe('a<mark>.</mark>b');
        });

        test('returns escaped text when there is no query', () => {
            expect(String(highlightText('Tom & Jerry', ''))).toBe('Tom &amp; Jerry');
            expect(String(highlightText('Plain', undefined))).toBe('Plain');
            expect(String(highlightText(null, 'x'))).toBe('');
        });
    });

    describe('formatDate', () => {
        test('formats a timestamp and tolerates bad input', () => {
            expect(formatDate('2026-11-20T12:00:00.000Z')).toMatch(/2026/);
            expect(formatDate(null)).toBe('');
            expect(formatDate('not a date')).toBe('');
        });
    });

    describe('imageUrl', () => {
        test('requests a sized, compressed rendition from the image CDN', () => {
            const url = new URL(imageUrl('https://images.unsplash.com/photo-123', 800));
            expect(url.searchParams.get('w')).toBe('800');
            expect(url.searchParams.get('auto')).toBe('format');
        });

        test('leaves other hosts and invalid URLs alone', () => {
            expect(imageUrl('https://example.com/a.jpg', 800)).toBe('https://example.com/a.jpg');
            expect(imageUrl('not a url', 800)).toBe('not a url');
            expect(imageUrl(undefined, 800)).toBe('');
        });
    });

    describe('telHref', () => {
        test('builds a dialable link from a formatted US number', () => {
            expect(telHref('(516) 555-0101')).toBe('tel:+15165550101');
        });

        test('returns an empty string when there is no usable number', () => {
            expect(telHref('')).toBe('');
            expect(telHref(undefined)).toBe('');
            expect(telHref('call us')).toBe('');
        });
    });
});

describe('dom helpers', () => {
    describe('html', () => {
        test('escapes interpolated values', () => {
            const name = '<img src=x onerror=alert(1)>';
            expect(String(html`<p title="${'"quoted"'}">${name}</p>`))
                .toBe('<p title="&quot;quoted&quot;">&lt;img src=x onerror=alert(1)&gt;</p>');
        });

        test('does not double-escape nested templates or arrays of them', () => {
            const items = ['a & b', '<c>'].map(item => html`<li>${item}</li>`);
            expect(String(html`<ul>${items}</ul>`)).toBe('<ul><li>a &amp; b</li><li>&lt;c&gt;</li></ul>');
        });

        test('renders nothing for null, undefined and false, but keeps zero', () => {
            expect(String(html`[${null}${undefined}${false}${0}]`)).toBe('[0]');
        });
    });

    describe('setHtml', () => {
        test('renders template results and escapes plain strings', () => {
            const element = document.createElement('div');

            setHtml(element, html`<b>${'<i>'}</b>`);
            expect(element.querySelector('b').textContent).toBe('<i>');

            setHtml(element, '<script>alert(1)</script>');
            expect(element.querySelector('script')).toBeNull();
            expect(element.textContent).toBe('<script>alert(1)</script>');
        });
    });

    describe('setOptions', () => {
        test('fills a select, optionally with an "all" option first', () => {
            const select = document.createElement('select');
            setOptions(select, [{ value: 'a', label: 'A & B' }], 'Everything');

            expect([...select.options].map(option => [option.value, option.textContent])).toEqual([
                ['all', 'Everything'],
                ['a', 'A & B']
            ]);
        });
    });

    describe('delegate', () => {
        test('calls the handler with the matching ancestor of the event target', () => {
            const root = document.createElement('div');
            root.innerHTML = '<button class="hit"><span>inner</span></button><button class="miss"></button>';
            const calls = [];
            delegate(root, 'click', '.hit', (event, element) => calls.push(element.className));

            root.querySelector('span').click();
            root.querySelector('.miss').click();

            expect(calls).toEqual(['hit']);
        });
    });
});
