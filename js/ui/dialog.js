/**
 * Shared behaviour for native <dialog> elements. The browser already provides
 * focus trapping, Escape-to-close, the backdrop and focus restoration; this
 * adds close buttons, click-on-backdrop and a prompt "closed" notification.
 */

/** @type {WeakMap<HTMLDialogElement, {onClose?: () => void, pending: boolean}>} */
const registry = new WeakMap();

/**
 * Reports a close exactly once per open. The native `close` event is
 * dispatched asynchronously; calling this from the user action itself keeps
 * dependent state (such as the URL) from lagging behind what is on screen.
 */
function notifyClosed(dialog) {
    const entry = registry.get(dialog);
    if (entry?.pending) {
        entry.pending = false;
        entry.onClose?.();
    }
}

/** Closes a dialog and reports it immediately. */
export function closeDialog(dialog) {
    dialog.close();
    notifyClosed(dialog);
}

/**
 * Wires `[data-close]` buttons, backdrop clicks and Escape.
 * @param {HTMLDialogElement} dialog
 * @param {Object} [options]
 * @param {() => void} [options.onClose] - Called once each time the dialog closes
 * @returns {HTMLDialogElement}
 */
export function setupDialog(dialog, { onClose } = {}) {
    registry.set(dialog, { onClose, pending: false });

    // A backdrop click is reported on the <dialog> element itself. Require the
    // press to start there too, so dragging a text selection out of the
    // content and releasing over the backdrop does not close the dialog.
    let pressedOnBackdrop = false;

    dialog.addEventListener('pointerdown', event => {
        pressedOnBackdrop = event.target === dialog;
    });

    dialog.addEventListener('click', event => {
        const closeButton = event.target instanceof Element && event.target.closest('[data-close]');
        if (closeButton || (event.target === dialog && pressedOnBackdrop)) {
            closeDialog(dialog);
        }
        pressedOnBackdrop = false;
    });

    // Escape fires `cancel` synchronously, just before the dialog closes
    dialog.addEventListener('cancel', () => notifyClosed(dialog));
    // Catch-all for any other way of closing
    dialog.addEventListener('close', () => notifyClosed(dialog));

    return dialog;
}

/** Opens a dialog modally (no-op when it is already open). */
export function openDialog(dialog) {
    if (!dialog.open) {
        dialog.showModal();
    }
    const entry = registry.get(dialog);
    if (entry) {
        entry.pending = true;
    }
}
