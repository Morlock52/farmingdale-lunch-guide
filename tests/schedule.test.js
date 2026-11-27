/**
 * Unit tests for lib/schedule.js (opening hours)
 */
import { parseDays, normalizeSchedule, isOpenAt, getOpenStatus, formatSchedule, formatTime } from '../js/lib/schedule.js';

// November 2026: the 22nd is a Sunday, the 25th a Wednesday, the 28th a Saturday
const at = (day, hours, minutes = 0) => new Date(2026, 10, day, hours, minutes);
const SUN = 22;
const MON = 23;
const WED = 25;
const FRI = 27;
const SAT = 28;

const weekdays = { days: 'Mon-Fri', open: '07:00', close: '18:00' };
const splitWeek = [
    { days: 'Mon-Sat', open: '10:00', close: '22:00' },
    { days: 'Sun', open: '11:00', close: '21:00' }
];

describe('schedule', () => {
    describe('parseDays', () => {
        const days = spec => [...parseDays(spec)].sort();

        test('parses a range', () => {
            expect(days('Mon-Fri')).toEqual([1, 2, 3, 4, 5]);
        });

        test('parses a single day', () => {
            expect(days('Sat')).toEqual([6]);
        });

        test('parses a range that wraps through the weekend', () => {
            expect(days('Fri-Mon')).toEqual([0, 1, 5, 6]);
        });

        test('parses comma lists, full names and any letter case', () => {
            expect(days('mon, Wednesday,FRI')).toEqual([1, 3, 5]);
            expect(days(['Sat-Sun', 'Wed'])).toEqual([0, 3, 6]);
        });

        test('ignores unknown names', () => {
            expect(days('Funday')).toEqual([]);
            expect(days('Mon-Funday')).toEqual([]);
            expect(days(undefined)).toEqual([]);
        });
    });

    describe('isOpenAt', () => {
        test('is open within hours on an active day', () => {
            expect(isOpenAt(weekdays, at(WED, 12, 30))).toBe(true);
        });

        test('is closed before opening and from closing time onward', () => {
            expect(isOpenAt(weekdays, at(WED, 6, 59))).toBe(false);
            expect(isOpenAt(weekdays, at(WED, 7, 0))).toBe(true);
            expect(isOpenAt(weekdays, at(WED, 17, 59))).toBe(true);
            expect(isOpenAt(weekdays, at(WED, 18, 0))).toBe(false);
        });

        // Regression: "Mon-Fri" was missing from the day check, so weekday-only
        // places were reported open all weekend.
        test('a Mon-Fri place is closed at the weekend', () => {
            expect(isOpenAt(weekdays, at(SAT, 12, 0))).toBe(false);
            expect(isOpenAt(weekdays, at(SUN, 12, 0))).toBe(false);
            expect(isOpenAt(weekdays, at(MON, 12, 0))).toBe(true);
        });

        // Regression: only one rule per restaurant was stored, so separate
        // weekend hours were lost and the place showed closed all Sunday.
        test('honours separate weekend hours', () => {
            expect(isOpenAt(splitWeek, at(SUN, 10, 30))).toBe(false);
            expect(isOpenAt(splitWeek, at(SUN, 12, 0))).toBe(true);
            expect(isOpenAt(splitWeek, at(SUN, 21, 30))).toBe(false);
            expect(isOpenAt(splitWeek, at(SAT, 21, 30))).toBe(true);
        });

        test('handles hours that run past midnight', () => {
            const lateNight = { days: 'Fri-Sat', open: '18:00', close: '02:00' };
            expect(isOpenAt(lateNight, at(FRI, 23, 0))).toBe(true);
            expect(isOpenAt(lateNight, at(SAT, 1, 30))).toBe(true); // still Friday's session
            expect(isOpenAt(lateNight, at(SAT, 3, 0))).toBe(false);
            expect(isOpenAt(lateNight, at(FRI, 1, 0))).toBe(false); // Thursday night is not covered
        });

        test('treats a rule without days as every day', () => {
            expect(isOpenAt({ open: '09:00', close: '17:00' }, at(SUN, 10, 0))).toBe(true);
        });

        test('is closed for a missing or malformed schedule', () => {
            expect(isOpenAt(null, at(WED, 12, 0))).toBe(false);
            expect(isOpenAt('9 to 5', at(WED, 12, 0))).toBe(false);
            expect(isOpenAt({ days: 'Mon-Fri', open: 'nine', close: '17:00' }, at(WED, 12, 0))).toBe(false);
            expect(isOpenAt({ days: 'Mon-Fri' }, at(WED, 12, 0))).toBe(false);
        });

        test('defaults to the current time', () => {
            expect(typeof isOpenAt(weekdays)).toBe('boolean');
        });
    });

    describe('normalizeSchedule', () => {
        test('drops malformed rules and keeps valid ones', () => {
            const rules = normalizeSchedule([weekdays, { days: 'Sat', open: '25:00', close: '26:00' }, null]);
            expect(rules).toHaveLength(1);
            expect(rules[0]).toMatchObject({ open: 420, close: 1080 });
        });
    });

    describe('getOpenStatus', () => {
        test('says when an open place closes', () => {
            expect(getOpenStatus(weekdays, at(WED, 12, 0))).toMatchObject({
                known: true, isOpen: true, closingSoon: false, label: 'Open · closes 6pm'
            });
        });

        test('flags a place that is about to close', () => {
            expect(getOpenStatus(weekdays, at(WED, 17, 40)).closingSoon).toBe(true);
            expect(getOpenStatus(weekdays, at(WED, 17, 20)).closingSoon).toBe(false);
        });

        test('says when a closed place opens later today', () => {
            expect(getOpenStatus(weekdays, at(WED, 6, 0)).label).toBe('Closed · opens 7am');
        });

        test('says "tomorrow" for the next morning', () => {
            expect(getOpenStatus(weekdays, at(WED, 20, 0)).label).toBe('Closed · opens tomorrow 7am');
        });

        test('names the day when the next opening is further away', () => {
            expect(getOpenStatus(weekdays, at(FRI, 20, 0)).label).toBe('Closed · opens Mon 7am');
        });

        test('uses the right rule for the next opening', () => {
            // Saturday night: next opening is Sunday at its own, later, time
            expect(getOpenStatus(splitWeek, at(SAT, 23, 0)).label).toBe('Closed · opens tomorrow 11am');
        });

        test('reports unknown hours', () => {
            expect(getOpenStatus(undefined, at(WED, 12, 0))).toEqual({
                known: false, isOpen: false, closingSoon: false, label: 'Hours unavailable'
            });
        });

        test('recognises a 24-hour place', () => {
            expect(getOpenStatus({ open: '00:00', close: '00:00' }, at(WED, 3, 0)).label).toBe('Open 24 hours');
        });
    });

    describe('formatting', () => {
        test('formats times', () => {
            expect(formatTime(0)).toBe('12am');
            expect(formatTime(7 * 60)).toBe('7am');
            expect(formatTime(11 * 60 + 30)).toBe('11:30am');
            expect(formatTime(12 * 60)).toBe('12pm');
            expect(formatTime(21 * 60 + 30)).toBe('9:30pm');
        });

        test('formats a schedule as readable hours', () => {
            expect(formatSchedule(splitWeek)).toBe('Mon–Sat 10am–10pm, Sun 11am–9pm');
            expect(formatSchedule({ days: 'Mon-Sun', open: '11:00', close: '22:00' })).toBe('Daily 11am–10pm');
            expect(formatSchedule({ days: 'Tue-Sun', open: '11:00', close: '22:00' })).toBe('Tue–Sun 11am–10pm');
            expect(formatSchedule({ days: 'Mon,Wed,Fri', open: '09:00', close: '17:00' })).toBe('Mon, Wed, Fri 9am–5pm');
        });

        test('returns an empty string when there is nothing to show', () => {
            expect(formatSchedule(null)).toBe('');
        });
    });
});
