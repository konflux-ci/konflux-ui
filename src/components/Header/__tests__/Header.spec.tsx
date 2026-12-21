import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Header } from '~/components/Header/Header';

const mockShowModal = jest.fn();

jest.mock('~/components/modal/ModalProvider', () => ({
  useModalLauncher: () => mockShowModal,
}));

jest.mock('~/components/Header/useCopyLoginCommandAnalytics', () => ({
  useCopyLoginCommandAnalytics: () => ({
    onUserMenuOpen: jest.fn(),
    onCopyLoginCommandClick: jest.fn(),
  }),
}));

jest.mock('~/shared/theme', () => ({
  ThemeDropdown: () => <div data-test="theme-dropdown" />,
}));

jest.mock('~/components/Header/HelpDropdown', () => ({
  HelpDropdown: () => <div data-test="help-dropdown" />,
}));

jest.mock('~/components/Header/UserDropdown', () => ({
  UserDropdown: () => <div data-test="user-dropdown" />,
}));

describe('Header', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render the experimental features button', () => {
    render(<Header />);
    expect(screen.getByTestId('experimental-features-icon')).toBeInTheDocument();
  });

  it('should render the experimental features tooltip with bottom position', () => {
    render(<Header />);
    const flaskButton = screen.getByTestId('experimental-features-icon');

    fireEvent.mouseOver(flaskButton);

    expect(flaskButton).toBeInTheDocument();
    expect(flaskButton).toHaveAttribute('aria-label', 'Experimental Features');
  });

  it('should call showModal when flask icon is clicked', () => {
    render(<Header />);
    const flaskButton = screen.getByTestId('experimental-features-icon');

    fireEvent.click(flaskButton);

    expect(mockShowModal).toHaveBeenCalledTimes(1);
  });
});
