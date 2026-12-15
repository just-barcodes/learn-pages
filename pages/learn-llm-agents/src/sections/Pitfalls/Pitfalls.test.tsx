import { render, screen, within } from '@testing-library/react';
import { GlossaryProvider } from '../../components/glossary/GlossaryProvider.tsx';
import { tabs } from '../BuildUp/tabs.tsx';
import { Pitfalls } from './Pitfalls.tsx';

function renderPitfalls() {
  render(
    <GlossaryProvider>
      <Pitfalls />
    </GlossaryProvider>,
  );
  return screen.getAllByRole('article');
}

describe('Pitfalls', () => {
  it('is a section linkable as #pitfalls, with five items', () => {
    const items = renderPitfalls();
    expect(
      screen.getByRole('region', { name: 'Common misunderstandings' }),
    ).toHaveAttribute('id', 'pitfalls');
    expect(items).toHaveLength(5);
  });

  it('gives each item what goes wrong, why and what to do', () => {
    for (const item of renderPitfalls()) {
      const scoped = within(item);
      expect(scoped.getByRole('heading', { level: 3 })).toBeInTheDocument();
      for (const label of ['What goes wrong:', 'Why:', 'What to do:']) {
        expect(scoped.getByText(label)).toBeInTheDocument();
      }
    }
  });

  it('links each item to an existing tab, by its label', () => {
    for (const item of renderPitfalls()) {
      const link = within(item)
        .getByText(/^See it in the tab/)
        .querySelector('a');
      const id = link?.getAttribute('href')?.replace('#tab-', '');
      const tab = tabs.find((t) => t.id === id);
      expect(tab).toBeDefined();
      expect(link).toHaveTextContent(tab?.label ?? '');
    }
  });

  it('marks the simplified memory, tools, retrieval and MCP items', () => {
    renderPitfalls();
    for (const name of [/remembers/, /More tools/, /Retrieval stops/, /MCP is/]) {
      const item = screen.getByRole('article', { name });
      expect(within(item).getByText(/^Simplified:/)).toBeInTheDocument();
    }
  });

  it('cites at least one source per item', () => {
    for (const item of renderPitfalls()) {
      const sourcesLine = within(item).getByText(/^Sources:/);
      expect(within(sourcesLine).getAllByRole('link').length).toBeGreaterThan(0);
    }
  });
});
