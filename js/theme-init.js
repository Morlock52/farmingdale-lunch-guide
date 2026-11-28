/*
 * Chooses the theme before the first paint so the page never flashes the
 * wrong colours: the saved choice if there is one, otherwise the system
 * setting. Loaded as a blocking classic script from <head>, so it cannot
 * import config.js: the storage key below must match STORAGE_KEYS.THEME
 * (a unit test enforces this).
 */
(function () {
    var theme = null;
    try {
        theme = JSON.parse(localStorage.getItem('farmingdale_lunch_theme'));
    } catch (error) {
        // Storage unavailable or value corrupt: fall through to the system setting.
    }
    if (theme !== 'dark' && theme !== 'light') {
        theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.dataset.theme = theme;
}());
