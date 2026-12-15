import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tabs, type TabItem } from './Tabs.tsx';

const items: TabItem[] = [
  { id: 'a', label: 'First', render: () => <p>Panel A</p> },
  { id: 'b', label: 'Second', render: () => <p>Panel B</p> },
  { id: 'c', label: 'Third', render: () => <p>Panel C</p> },
];

/** Sets the hash and fires hashchange at once (jsdom fires it asynchronously). */
function navigateToHash(hash: string) {
  act(() => {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('Tabs', () => {
  // Selecting a tab writes the hash; start every test from a clean URL.
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('mounts only the active panel', () => {
    render(<Tabs items={items} />);
    expect(screen.getByText('Panel A')).toBeInTheDocument();
    expect(screen.queryByText('Panel B')).not.toBeInTheDocument();
  });

  it('switches panel on click', async () => {
    const user = userEvent.setup();
    render(<Tabs items={items} />);
    await user.click(screen.getByRole('tab', { name: 'Second' }));
    expect(screen.getByText('Panel B')).toBeInTheDocument();
    expect(screen.queryByText('Panel A')).not.toBeInTheDocument();
  });

  it('navigates with arrow keys (roving tabindex)', async () => {
    const user = userEvent.setup();
    render(<Tabs items={items} />);
    await user.click(screen.getByRole('tab', { name: 'First' }));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    // Wraps around to the last tab.
    expect(screen.getByRole('tab', { name: 'Third' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('selects the tab the URL hash names on first render', () => {
    window.history.replaceState(null, '', '#tab-c');
    render(<Tabs items={items} />);
    expect(screen.getByText('Panel C')).toBeInTheDocument();
  });

  it('selects and focuses the tab when the hash changes to it', () => {
    render(<Tabs items={items} />);
    navigateToHash('#tab-b');
    const second = screen.getByRole('tab', { name: 'Second' });
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(second).toHaveFocus();
  });

  it('keeps the current tab when the hash names no tab', () => {
    render(<Tabs items={items} />);
    navigateToHash('#tab-b');
    navigateToHash('#pitfalls');
    expect(screen.getByText('Panel B')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('writes the selected tab to the hash without a new history entry', async () => {
    const user = userEvent.setup();
    render(<Tabs items={items} />);
    const before = window.history.length;
    await user.click(screen.getByRole('tab', { name: 'Third' }));
    expect(window.location.hash).toBe('#tab-c');
    expect(window.history.length).toBe(before);
  });

  it('writes the hash when the arrow keys select a tab', async () => {
    const user = userEvent.setup();
    render(<Tabs items={items} />);
    await user.click(screen.getByRole('tab', { name: 'First' }));
    const before = window.history.length;
    await user.keyboard('{ArrowRight}');
    expect(window.location.hash).toBe('#tab-b');
    expect(window.history.length).toBe(before);
  });
});
