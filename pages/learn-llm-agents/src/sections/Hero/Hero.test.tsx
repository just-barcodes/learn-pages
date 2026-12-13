import { act, render, screen, within } from '@testing-library/react';
import { GlossaryProvider } from '../../components/glossary/GlossaryProvider.tsx';
import page from '../../../page.json';
import { Hero } from './Hero.tsx';

function renderHero() {
  return render(
    <GlossaryProvider>
      <Hero />
    </GlossaryProvider>,
  );
}

describe('Hero', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('renders the page title and intro', () => {
    renderHero();
    expect(
      screen.getByRole('heading', { level: 1, name: /what is an ai agent\?/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('LLM')).toBeInTheDocument();
  });

  it('types the prompt in over time', () => {
    renderHero();
    // Advance enough ticks that the typed prompt is longer than any single
    // token, so the match is unambiguous.
    act(() => {
      vi.advanceTimersByTime(95 * 12);
    });
    expect(screen.getByText(/what should/)).toBeInTheDocument();
  });

  it('states the audience from page.json', () => {
    renderHero();
    expect(screen.getByText(/^Audience:/).textContent).toContain(page.audience);
  });

  it.each([
    [
      'MCP specification 2026-07-28',
      'https://modelcontextprotocol.io/specification/2026-07-28',
    ],
    ['A2A specification 1.0.0', 'https://a2a-protocol.org/v1.0.0/specification/'],
  ])('links the %s', (name, href) => {
    renderHero();
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  });

  it.each([
    ['fine-tuning', 'https://huggingface.co/docs/transformers/training'],
    [
      'evaluating agents',
      'https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents',
    ],
    [
      'agent frameworks',
      'https://www.anthropic.com/engineering/building-effective-agents',
    ],
    [
      'memory',
      'https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool',
    ],
  ])('links what the scope note leaves out: %s', (name, href) => {
    renderHero();
    const scopeNote = screen.getByText(/^Not covered here:/);
    expect(within(scopeNote).getByRole('link', { name })).toHaveAttribute('href', href);
  });
});
