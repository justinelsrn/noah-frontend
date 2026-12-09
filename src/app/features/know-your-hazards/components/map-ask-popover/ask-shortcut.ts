/**
 * True when a key press is the ? shortcut that opens the map's Ask popover.
 * It is not the shortcut while the user is typing, where ? is just a
 * character, or with Ctrl, Alt or Cmd held, which belong to the browser.
 */
export function isAskShortcut(event: KeyboardEvent): boolean {
  return (
    (event.key === '?' || 
      event.key === '/'
    ) &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    !event.defaultPrevented &&
    !isTextEntry(event.target)
  );
}

/** Input types that take no typing, so ? still works on them. */
const NON_TEXT_INPUTS = [
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
];

/** True for a field the user types in. */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target.isContentEditable) {
    return true;
  }

  if (target instanceof HTMLInputElement) {
    return !NON_TEXT_INPUTS.includes(target.type);
  }

  return (
    target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
  );
}
