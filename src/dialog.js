// A question on screen, as Canvas asks before deleting a conversation, for
// Alt+Delete to ask, in place of the browser's own confirm().
// Also in openhands-app-voice; keep the two in step.

import { button, el, FOCUS_RING, OWN_ATTR } from './dom.js';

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

// The keys that move between its buttons, back or forward, going round;
// Tab goes back with Shift. With Alt, Ctrl or Meta they're the browser's,
// e.g. Alt+← going back a page.
const BACK = ['ArrowLeft', 'ArrowUp'];
const FORWARD = ['ArrowRight', 'ArrowDown'];

// Which way a key moves: -1 back, 1 forward, or 0 if it doesn't.
function step(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return 0;
  if (event.key === 'Tab') return event.shiftKey ? -1 : 1;
  if (BACK.includes(event.key)) return -1;
  return FORWARD.includes(event.key) ? 1 : 0;
}

// The open dialog's close().
let closeOpen = null;

// Asks the question, with a button to confirm, which has focus, and one to
// cancel. Cancelling is also Esc or a click outside it. Without confirm, it
// only tells you something, with the one button. Keys stay in the dialog
// while it's open, so Canvas's shortcuts don't run; Tab and the arrow keys
// go round its buttons, and Enter and Space press the one with focus, as
// the browser does. It calls onAnswer(true) or (false) once, and goes;
// returns a close() that takes it away without an answer. Focus goes back
// to where it was as it closes. The page behind it is inert while it's
// open. There's one at a time. It's aria-modal, so
// Extras' own shortcuts leave keys to it, as they do Canvas's dialogs.
export function confirmDialog({ title, description, confirm, cancel, onAnswer }) {
  closeOpen?.();
  const before = document.activeElement;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    if (closeOpen === close) closeOpen = null;
    window.removeEventListener('keydown', onKeyDown, true);
    for (const element of madeInert) element.removeAttribute('inert');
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
  const cancelButton = button('extras-dialog-cancel', `${BUTTON_CLASS} ${SECONDARY_CLASS}`, cancel, () =>
    answer(false),
  );
  const confirmButton =
    confirm &&
    button('extras-dialog-confirm', `${BUTTON_CLASS} ${DANGER_CLASS}`, confirm, () => answer(true));
  const buttons = confirmButton ? [cancelButton, confirmButton] : [cancelButton];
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
        el('div', 'flex justify-end gap-2 w-full', ...buttons),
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
    const by = step(event);
    if (event.key === 'Escape') {
      event.preventDefault();
      answer(false);
    } else if (by) {
      event.preventDefault();
      const at = buttons.indexOf(document.activeElement);
      const to = at === -1 ? (by > 0 ? 0 : buttons.length - 1) : (at + by + buttons.length) % buttons.length;
      buttons[to].focus();
    }
  }
  window.addEventListener('keydown', onKeyDown, true);
  // Makes the rest of the page inert, leaving what already was for close()
  // to leave as it was.
  const madeInert = [...document.body.children].filter((element) => !element.hasAttribute('inert'));
  for (const element of madeInert) element.setAttribute('inert', '');
  document.body.append(root);
  buttons.at(-1).focus();
  closeOpen = close;
  return close;
}
