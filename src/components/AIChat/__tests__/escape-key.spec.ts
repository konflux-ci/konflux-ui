import { hasOpenModalDialog, isUnhandledEscapeKey } from '~/components/AIChat/escape-key';

describe('escape-key', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('treats PatternFly modal boxes as open modals', () => {
    const modal = document.createElement('div');
    modal.className = 'pf-v6-c-modal-box';
    document.body.appendChild(modal);

    expect(hasOpenModalDialog()).toBe(true);
  });

  it('detects modals inside the app modal portal', () => {
    const portal = document.createElement('div');
    portal.id = 'hacDev-modal-container';
    const modal = document.createElement('div');
    modal.className = 'pf-v6-c-modal-box';
    portal.appendChild(modal);
    document.body.appendChild(portal);

    expect(hasOpenModalDialog()).toBe(true);
  });

  it('ignores the history drawer focus-trap dialog', () => {
    const drawerDialog = document.createElement('div');
    drawerDialog.setAttribute('role', 'dialog');
    drawerDialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(drawerDialog);

    expect(hasOpenModalDialog()).toBe(false);
  });

  it('detects unhandled Escape keydowns', () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape' });

    expect(isUnhandledEscapeKey(event)).toBe(true);
  });

  it('ignores Escape when default is already prevented', () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    event.preventDefault();

    expect(isUnhandledEscapeKey(event)).toBe(false);
  });
});
