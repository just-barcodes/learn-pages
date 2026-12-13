import { render, screen } from '@testing-library/react';
import { SourceLinks } from './SourceLinks.tsx';

const A = { label: 'A', href: 'https://a.example/' };
const B = { label: 'B', href: 'https://b.example/' };

describe('SourceLinks', () => {
  it('separates several sources with commas', () => {
    render(<SourceLinks links={[A, B]} />);
    expect(screen.getByText(/^Sources:/).textContent).toBe('Sources: A, B');
  });

  it('shows a single source without a separator', () => {
    render(<SourceLinks links={[A]} />);
    expect(screen.getByText(/^Sources:/).textContent).toBe('Sources: A');
  });

  it('links each label to its href', () => {
    render(<SourceLinks links={[A, B]} />);
    expect(screen.getByRole('link', { name: 'A' })).toHaveAttribute('href', A.href);
    expect(screen.getByRole('link', { name: 'B' })).toHaveAttribute('href', B.href);
  });

  it('adds a size class when given one', () => {
    render(<SourceLinks links={[A]} className="extra" />);
    expect(screen.getByText(/^Sources:/)).toHaveClass('extra');
  });
});
