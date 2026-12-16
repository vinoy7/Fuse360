// Shared "Enter moves to next field" behaviour for form inputs.
// nextFieldId should be the id of the next focusable field (input, or a
// DropdownInput's trigger id). Passing no nextFieldId blurs the current field.
export function handleEnterKey(e, nextFieldId) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!nextFieldId) {
        e.target.blur();
        return;
    }
    focusFieldById(nextFieldId);
}

// Shared "Arrow Up/Down moves between rows" behaviour for grid-like inputs
// (e.g. a quantity column in a table). upFieldId/downFieldId are the ids of
// the field directly above/below in the same column; either may be null.
export function handleVerticalArrowKey(e, upFieldId, downFieldId) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const targetId = e.key === 'ArrowUp' ? upFieldId : downFieldId;
    if (!targetId) return;
    e.preventDefault();
    focusFieldById(targetId);
}

// Focuses the element with the given id, deferred by one frame.
// Selecting an option (or any state change in the same handler) can
// synchronously flip a reactive flag on the next field — e.g. isDisabled on a
// DropdownInput that only unlocks once the previous field has a value — and
// .focus() called in that same tick silently fails because the DOM hasn't
// re-rendered yet. Waiting a frame lets that update flush first.
export function focusFieldById(fieldId) {
    if (!fieldId) return;
    requestAnimationFrame(() => {
        const el = document.getElementById(fieldId);
        // preventScroll: without it, the browser auto-scrolls whichever
        // ancestor it decides is the right one to reveal the newly-focused
        // field — on a page with nested/adjacent scroll containers, that
        // guess is often wrong and the whole page visibly jumps. The field
        // being focused is normally right next to the control that was just
        // interacted with, so it's already in view; scrolling for it is
        // rarely needed and never worth the jump when it guesses wrong.
        if (!el || el.disabled) return;
        el.focus({ preventScroll: true });
        // ...except when it isn't: Enter down a long list (e.g. the order
        // items table) walks focus past the visible rows, leaving the user
        // typing into a field they can't see. So reveal it, but only within
        // its own nearest scroll container and only by the minimum needed.
        revealInScrollParent(el);
    });
}

const REVEAL_MARGIN_PX = 8;

// Scrolls just the closest scrollable ancestor so `el` is fully visible
// (plus a small margin), leaving every other ancestor and the page alone.
// No-op when `el` is already in view.
function revealInScrollParent(el) {
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
        const { overflowY } = getComputedStyle(parent);
        if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) break;
        parent = parent.parentElement;
    }
    if (!parent || parent === document.body) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
    }

    const elRect = el.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();
    if (elRect.bottom + REVEAL_MARGIN_PX > parentRect.bottom) {
        parent.scrollTop += elRect.bottom + REVEAL_MARGIN_PX - parentRect.bottom;
    } else if (elRect.top - REVEAL_MARGIN_PX < parentRect.top) {
        parent.scrollTop -= parentRect.top - (elRect.top - REVEAL_MARGIN_PX);
    }
}

// Call from an $effect once a form/step has finished loading, so the first
// field is focused (and, for a DropdownInput, opened) without the user
// having to click into it first. Pass a guard condition (e.g. !isLoading).
export function autofocusFirstField(fieldId, ready) {
    if (!ready) return;
    focusFieldById(fieldId);
}

// For hand-rolled popover triggers (calendar buttons, custom comboboxes) that
// aren't already a DropdownInput: mirrors its auto-open-on-keyboard-focus
// behavior. Landing on the trigger via Tab or an Enter-driven focusFieldById
// call should open the popover immediately, same as arriving at a dropdown —
// but a mouse click already opens it through the button's own onclick, so
// opening again from the focus event that click also fires would immediately
// toggle it closed. Spread the returned handlers onto the trigger element
// alongside its existing onclick.
//
//   const dateTrigger = createAutoOpenOnFocus(() => toggleCalendar(...), () => showCalendar);
//   <button onclick={...} {...dateTrigger}>
export function createAutoOpenOnFocus(openIfClosed, isOpen) {
    let suppressNextFocusOpen = false;
    return {
        onpointerdown: () => {
            suppressNextFocusOpen = true;
        },
        onfocus: (e) => {
            const shouldOpen = !suppressNextFocusOpen && !isOpen();
            suppressNextFocusOpen = false;
            if (shouldOpen) openIfClosed(e);
        }
    };
}
