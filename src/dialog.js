// A question on screen, as Canvas asks before deleting a conversation, for
// Alt+Delete to ask, in place of the browser's own confirm().
// Also in openhands-app-voice; keep the two in step.

import { el, FOCUS_RING, OWN_ATTR } from './dom.js';

const DIALOG_ID = 'openhands-extras-dialog';

// Class strings mirror Canvas's ModalBackdrop and the dialog it asks
// before deleting a conversation from its menu, so this one picks up the
// same compiled Tailwind styles, kept within a phone's screen. Its buttons
// are Canvas's BrandButton, in its secondary and danger looks.
const ROOT_CLASS = 'fixed inset-0 flex items-center justify-center outline-none z-60';
const BACKDROP_CLASS = 'fixed inset-0 bg-black opacity-60';
const BODY_CLASS =
  'bg-base-secondary flex flex-col gap-6 p-6 rounded-xl w-96 max-w-[90vw] items-start border border-border';
const TITLE_CLASS = 'text-xl leading-6 -tracking-[0.01em] font-medium text-modal-title';
const DESCRIPTION_CLASS = 'text-sm text-modal-muted';
const BUTTON_CLASS = `h-9 min-h-9 inline-flex w-fit cursor-pointer items-center justify-center gap-2 px-3 rounded-lg transition-[background-color,border-color,box-shadow,opacity] duration-75 motion-reduce:transition-none text-sm font-normal ${FOCUS_RING}`;
const SECONDARY_CLASS = 'border border-border bg-base-secondary text-contrast hover:bg-surface-raised';
const DANGER_CLASS = 'bg-feedback-error text-contrast-foreground hover:bg-feedback-error/90';

// The keys that go to the other button.
const MOVE_KEYS = ['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

function button(testid, text, look, onClick) {
  const element = el('button', `${BUTTON_CLASS} ${look}`, text);
  element.type = 'button';
  element.dataset.testid = testid;
  element.addEventListener('click', onClick);
  return element;
}

// Asks the question, with a button to confirm, which has focus, and one to
// cancel. Cancelling is also Esc or a click outside it. Without confirm, it
// only tells you something, with the one button. Keys stay in the dialog
// while it's open, so Canvas's shortcuts don't run; Tab and the arrow keys
// go round its buttons, and Enter and Space press the one with focus, as
// the browser does. It calls onAnswer(true) or (false) once, and goes;
// returns a close() that takes it away without an answer. Focus goes back
// to where it was as it closes. There's one at a time. It's aria-modal, so
// Extras' own shortcuts leave keys to it, as they do Canvas's dialogs.
export function confirmDialog({ title, description, confirm, cancel, onAnswer }) {
  document.getElementById(DIALOG_ID)?.remove();
  const before = document.activeElement;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    window.removeEventListener('keydown', onKeyDown, true);
    const hadFocus = root.contains(document.activeElement);
    root.remove();
    if (hadFocus && before?.isConnected) before.focus?.();
  };
  const answer = (yes) => {
    if (!open) return;
    close();
    onAnswer?.(yes);
  };

  const titleElement = el('span', TITLE_CLASS, title);
  titleElement.id = `${DIALOG_ID}-title`;
  const descriptionElement = el('span', DESCRIPTION_CLASS, description);
  descriptionElement.id = `${DIALOG_ID}-description`;
  const cancelButton = button('extras-dialog-cancel', cancel, SECONDARY_CLASS, () => answer(false));
  const confirmButton =
    confirm && button('extras-dialog-confirm', confirm, DANGER_CLASS, () => answer(true));
  const backdrop = el('div', BACKDROP_CLASS);
  backdrop.addEventListener('click', () => answer(false));
  const root = el(
    'div',
    ROOT_CLASS,
    backdrop,
    el(
      'div',
      'relative',
      el(
        'div',
        BODY_CLASS,
        el('div', 'flex flex-col gap-2', titleElement, descriptionElement),
        el('div', 'flex justify-end gap-2 w-full', cancelButton, ...(confirmButton ? [confirmButton] : [])),
      ),
    ),
  );
  root.id = DIALOG_ID;
  root.tabIndex = -1;
  root.setAttribute('role', 'alertdialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', titleElement.id);
  root.setAttribute('aria-describedby', descriptionElement.id);
  root.setAttribute(OWN_ATTR, '');

  function onKeyDown(event) {
    event.stopImmediatePropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      answer(false);
    } else if (MOVE_KEYS.includes(event.key)) {
      event.preventDefault();
      const next =
        confirmButton && document.activeElement === cancelButton ? confirmButton : cancelButton;
      next.focus();
    }
  }
  window.addEventListener('keydown', onKeyDown, true);
  document.body.append(root);
  (confirmButton || cancelButton).focus();
  return close;
}
