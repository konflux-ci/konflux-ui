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

  it('ignores the history list Menu when looking for a row options menu', () => {
    const historyList = document.createElement('div');
    historyList.className = 'pf-chatbot__history-menu';
    historyList.setAttribute('role', 'menu');
    document.body.appendChild(historyList);

    expect(hasOpenMenu()).toBe(false);
  });

  it('detects an expanded conversation options toggle', () => {
    expect(hasOpenMenu()).toBe(false);

    const toggle = document.createElement('button');
    toggle.className = 'pf-chatbot__history-actions';
    toggle.setAttribute('aria-expanded', 'true');
    document.body.appendChild(toggle);

    expect(hasOpenMenu()).toBe(true);
  });
});
