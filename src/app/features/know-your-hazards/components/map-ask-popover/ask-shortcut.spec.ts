import { isAskShortcut } from './ask-shortcut';

describe('isAskShortcut', () => {
  let field: HTMLElement;

  /** Presses a key with this element as the target. */
  const press = (
    target: HTMLElement,
    init: KeyboardEventInit = { key: '?' }
  ): KeyboardEvent => {
    let pressed: KeyboardEvent;
    target.addEventListener('keydown', (e) => (pressed = e), { once: true });
    target.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    );
    return pressed;
  };

  /** Adds an element to the page, where it is removed after each test. */
  const add = <T extends HTMLElement>(element: T): T => {
    field.appendChild(element);
    return element;
  };

  beforeEach(() => {
    field = document.createElement('div');
    document.body.appendChild(field);
  });

  afterEach(() => field.remove());

  it('opens on ? pressed on the page, a button or the map', () => {
    expect(isAskShortcut(press(document.body))).toBeTrue();
    expect(isAskShortcut(press(add(document.createElement('button'))))).toBe(
      true
    );
    const checkbox = add(document.createElement('input'));
    checkbox.type = 'checkbox';
    expect(isAskShortcut(press(checkbox))).toBeTrue();
  });

  it('opens on / pressed on the page, a button or the map', () => {
    expect(isAskShortcut(press(document.body, { key: '/' }))).toBeTrue();
    expect(isAskShortcut(press(add(document.createElement('button')), { key: '/' }))).toBe(
      true
    );
    const checkbox = add(document.createElement('input'));
    checkbox.type = 'checkbox';
    expect(isAskShortcut(press(checkbox, { key: '/' }))).toBeTrue();
  });

  it('leaves ? alone while typing in a box', () => {
    const text = add(document.createElement('input'));
    const search = add(document.createElement('input'));
    search.type = 'search';
    const textarea = add(document.createElement('textarea'));
    const editable = add(document.createElement('div'));
    editable.contentEditable = 'true';

    for (const target of [text, search, textarea, editable]) {
      expect(isAskShortcut(press(target)))
        .withContext(target.tagName)
        .toBe(false);
    }
  });

  it('leaves other keys, and ? or / with Ctrl, Alt or Cmd, to the browser', () => {
    expect(
      isAskShortcut(press(document.body, { key: '?', ctrlKey: true }))
    ).toBeFalse();
    expect(
      isAskShortcut(press(document.body, { key: '?', altKey: true }))
    ).toBeFalse();
    expect(
      isAskShortcut(press(document.body, { key: '?', metaKey: true }))
    ).toBeFalse();
    expect(
      isAskShortcut(press(document.body, { key: '/', ctrlKey: true }))
    ).toBeFalse();
    expect(
      isAskShortcut(press(document.body, { key: '/', altKey: true }))
    ).toBeFalse();
    expect(
      isAskShortcut(press(document.body, { key: '/', metaKey: true }))
    ).toBeFalse();
  });

  it('does nothing when something else already handled the key', () => {
    const button = add(document.createElement('button'));
    button.addEventListener('keydown', (e) => e.preventDefault());

    expect(isAskShortcut(press(button))).toBeFalse();
  });
});
