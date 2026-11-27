/**
 * Opening-hours logic.
 *
 * A schedule is a list of rules, each `{ days, open, close }`:
 *   - `days`  — "Mon-Fri", "Sat", "Mon,Wed,Fri" or an array of those.
 *               Omitted means every day.
 *   - `open` / `close` — 24-hour "HH:MM". A close at or before the open time
 *               means the rule runs past midnight.
 *
 * A single rule object is accepted in place of a list.
 */

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // display weeks Monday-first
const MINUTES_PER_DAY = 24 * 60;

function dayIndex(name) {
    const key = String(name).trim().slice(0, 3).toLowerCase();
    return DAY_NAMES.findIndex(day => day.toLowerCase() === key);
}

/**
 * Parses a day specification into a set of day numbers (0 = Sunday).
 * @param {string|string[]} spec - e.g. "Mon-Fri", "Sat", "Fri-Mon", ["Mon", "Wed"]
 * @returns {Set<number>}
 */
export function parseDays(spec) {
    const days = new Set();
    const parts = Array.isArray(spec) ? spec : String(spec ?? '').split(',');

    parts.forEach(part => {
        const [from, to] = String(part).split('-').map(dayIndex);
        if (from === undefined || from < 0) {
            return;
        }
        if (to === undefined) {
            days.add(from);
            return;
        }
        if (to < 0) {
            return;
        }
        // Inclusive range, wrapping through the weekend (e.g. Fri-Mon)
        for (let day = from; ; day = (day + 1) % 7) {
            days.add(day);
            if (day === to) {
                break;
            }
        }
    });

    return days;
}

function parseTime(value) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? '').trim());
    if (!match) {
        return null;
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) {
        return null;
    }
    return (hours * 60 + minutes) % MINUTES_PER_DAY;
}

/**
 * Converts a raw schedule into validated rules. Malformed rules are dropped.
 * @returns {{days: Set<number>, open: number, close: number}[]}
 */
export function normalizeSchedule(schedule) {
    const rules = Array.isArray(schedule)
        ? schedule
        : (schedule && typeof schedule === 'object' ? [schedule] : []);

    return rules
        .filter(rule => rule && typeof rule === 'object')
        .map(rule => ({
            days: rule.days === undefined || rule.days === null ? new Set(WEEK_ORDER) : parseDays(rule.days),
            open: parseTime(rule.open),
            close: parseTime(rule.close)
        }))
        .filter(rule => rule.days.size > 0 && rule.open !== null && rule.close !== null);
}

function minutesOfDay(date) {
    return date.getHours() * 60 + date.getMinutes();
}

function ruleCovers(rule, day, minutes) {
    if (rule.close > rule.open) {
        return rule.days.has(day) && minutes >= rule.open && minutes < rule.close;
    }
    // Runs past midnight: tonight's opening, or the tail of yesterday's
    return (rule.days.has(day) && minutes >= rule.open)
        || (rule.days.has((day + 6) % 7) && minutes < rule.close);
}

/**
 * @param {Object|Object[]} schedule
 * @param {Date} [date] - Moment to test; defaults to now
 * @returns {boolean} True when the schedule covers that moment
 */
export function isOpenAt(schedule, date = new Date()) {
    const day = date.getDay();
    const minutes = minutesOfDay(date);
    return normalizeSchedule(schedule).some(rule => ruleCovers(rule, day, minutes));
}

/** Formats minutes-after-midnight as "7am", "11:30am", "12pm". */
export function formatTime(minutes) {
    const hours24 = Math.floor(minutes / 60) % 24;
    const mins = minutes % 60;
    const suffix = hours24 < 12 ? 'am' : 'pm';
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return `${hours12}${mins ? `:${String(mins).padStart(2, '0')}` : ''}${suffix}`;
}

/**
 * Describes whether a place is open and when that next changes.
 * @param {Object|Object[]} schedule
 * @param {Date} [date]
 * @param {number} [closingSoonMinutes] - Threshold for `closingSoon`
 * @returns {{known: boolean, isOpen: boolean, closingSoon: boolean, label: string}}
 */
export function getOpenStatus(schedule, date = new Date(), closingSoonMinutes = 30) {
    const rules = normalizeSchedule(schedule);
    if (rules.length === 0) {
        return { known: false, isOpen: false, closingSoon: false, label: 'Hours unavailable' };
    }

    const day = date.getDay();
    const minutes = minutesOfDay(date);
    const active = rules.find(rule => ruleCovers(rule, day, minutes));

    if (active) {
        if (active.open === active.close) {
            return { known: true, isOpen: true, closingSoon: false, label: 'Open 24 hours' };
        }
        const closesIn = (active.close - minutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
        return {
            known: true,
            isOpen: true,
            closingSoon: closesIn <= closingSoonMinutes,
            label: `Open · closes ${formatTime(active.close)}`
        };
    }

    // Find the next opening time, looking up to a week ahead
    for (let offset = 0; offset <= 7; offset++) {
        const target = (day + offset) % 7;
        const nextOpen = rules
            .filter(rule => rule.days.has(target))
            .map(rule => rule.open)
            .filter(open => offset > 0 || open > minutes)
            .sort((a, b) => a - b)[0];

        if (nextOpen !== undefined) {
            const when = offset === 0 ? '' : (offset === 1 ? 'tomorrow ' : `${DAY_NAMES[target]} `);
            return {
                known: true,
                isOpen: false,
                closingSoon: false,
                label: `Closed · opens ${when}${formatTime(nextOpen)}`
            };
        }
    }

    return { known: true, isOpen: false, closingSoon: false, label: 'Closed' };
}

function formatDays(days) {
    if (days.size === 7) {
        return 'Daily';
    }

    // Collapse consecutive days (Monday-first) into ranges
    const runs = [];
    WEEK_ORDER.forEach((day, position) => {
        if (!days.has(day)) {
            return;
        }
        const last = runs[runs.length - 1];
        if (last && last.end === position - 1) {
            last.end = position;
        } else {
            runs.push({ start: position, end: position });
        }
    });

    return runs
        .map(({ start, end }) => {
            const first = DAY_NAMES[WEEK_ORDER[start]];
            return start === end ? first : `${first}–${DAY_NAMES[WEEK_ORDER[end]]}`;
        })
        .join(', ');
}

/**
 * Human-readable opening hours, e.g. "Mon–Sat 10am–10pm, Sun 11am–9pm".
 * @returns {string} Empty string when the schedule has no valid rules
 */
export function formatSchedule(schedule) {
    return normalizeSchedule(schedule)
        .map(rule => (rule.open === rule.close
            ? `${formatDays(rule.days)} open 24 hours`
            : `${formatDays(rule.days)} ${formatTime(rule.open)}–${formatTime(rule.close)}`))
        .join(', ');
}
