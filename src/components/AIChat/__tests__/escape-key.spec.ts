import {
  AI_CHAT_ESCAPE_HOTKEY_OPTIONS,
  hasOpenMenu,
  hasOpenModalDialog,
} from '~/components/AIChat/escape-key';

describe('escape-key helpers', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('enables Escape on INPUT so history search can close the drawer', () => {
    expect(AI_CHAT_ESCAPE_HOTKEY_OPTIONS.enableOnFormTags).toEqual(['INPUT']);
  });

  it('detects an open PatternFly modal box', () => {
    expect(hasOpenModalDialog()).toBe(false);

    const modal = document.createElement('div');
    modal.className = 'pf-v6-c-modal-box';
    document.body.appendChild(modal);

    expect(hasOpenModalDialog()).toBe(true);
  });

  it('ignores the history drawer dialog when looking for modals', () => {
    const drawer = document.createElement('div');
    drawer.setAttribute('role', 'dialog');
    document.body.appendChild(drawer);

    expect(hasOpenModalDialog()).toBe(false);
  });

  it('detects an open conversation options menu by role', () => {
    expect(hasOpenMenu()).toBe(false);

    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    document.body.appendChild(menu);

    expect(hasOpenMenu()).toBe(true);
  });
});
