import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { GlossaryProvider } from '../../components/glossary/GlossaryProvider.tsx';
import { glossary } from '../../data/glossary.ts';
import { ProtocolsPanel } from './ProtocolsPanel.tsx';
import { RELATED_STANDARDS } from './protocolsData.ts';
import { SafetyPanel } from './SafetyPanel.tsx';
import { ToolsPanel } from './ToolsPanel.tsx';

function renderPanel(panel: ReactNode) {
  return render(<GlossaryProvider>{panel}</GlossaryProvider>);
}

/** The one "Sources:" line in the card or group that holds the element. */
function sourcesInGroupOf(el: HTMLElement) {
  const group = el.parentElement;
  if (!group) throw new Error('element has no parent');
  return within(within(group).getByText(/^Sources:/));
}

describe('Tools tab', () => {
  it.each([
    [
      'Anthropic: Tool use',
      'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview',
    ],
    [
      'OpenAI: Function calling',
      'https://developers.openai.com/api/docs/guides/function-calling',
    ],
  ])('marks the tool list as simplified and links %s', (name, href) => {
    renderPanel(<ToolsPanel />);
    const note = screen.getByText(
      /^Simplified: model APIs such as Anthropic’s and OpenAI’s take the tool list/,
    );
    expect(sourcesInGroupOf(note).getByRole('link', { name })).toHaveAttribute(
      'href',
      href,
    );
  });
});

describe('Safety tab', () => {
  it('marks "no notion of truth" as simplified and links the source', () => {
    renderPanel(<SafetyPanel />);
    const note = screen.getByText(/^Simplified: “no notion of truth”/);
    expect(
      sourcesInGroupOf(note).getByRole('link', {
        name: 'OpenAI: Why language models hallucinate',
      }),
    ).toHaveAttribute(
      'href',
      'https://openai.com/index/why-language-models-hallucinate/',
    );
  });
});

const MCP_META = /Anthropic, 2024 · now at the Linux Foundation’s Agentic AI Foundation$/;
const A2A_META = /Google, 2025 · now at the Linux Foundation$/;
const MCP_SPEC = 'https://modelcontextprotocol.io/specification/2026-07-28';

describe('Protocols tab', () => {
  it.each([
    { card: 'MCP', name: 'MCP specification 2026-07-28', href: MCP_SPEC },
    {
      card: 'MCP',
      name: 'Anthropic: Introducing the Model Context Protocol (2024)',
      href: 'https://www.anthropic.com/news/model-context-protocol',
    },
    {
      card: 'MCP',
      name: 'Linux Foundation: Agentic AI Foundation and MCP',
      href: 'https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation',
    },
    {
      card: 'A2A',
      name: 'A2A specification 1.0.0',
      href: 'https://a2a-protocol.org/v1.0.0/specification/',
    },
    {
      card: 'A2A',
      name: 'Google: Announcing A2A (2025)',
      href: 'https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/',
    },
    {
      card: 'A2A',
      name: 'Linux Foundation: A2A',
      href: 'https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year',
    },
  ])(
    'the $card card states its origin and host and links $name',
    ({ card, name, href }) => {
      renderPanel(<ProtocolsPanel />);
      const meta = screen.getByText(card === 'MCP' ? MCP_META : A2A_META);
      expect(sourcesInGroupOf(meta).getByRole('link', { name })).toHaveAttribute(
        'href',
        href,
      );
    },
  );

  it('describes the A2A transports the spec defines', () => {
    renderPanel(<ProtocolsPanel />);
    expect(
      screen.getByText(/exchange results over HTTP \(JSON-RPC, gRPC or REST\)/),
    ).toBeInTheDocument();
  });

  it.each([
    [
      'Tool / function-calling schemas',
      'Anthropic: Tool use',
      'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview',
    ],
    [
      'Tool / function-calling schemas',
      'OpenAI: Function calling',
      'https://developers.openai.com/api/docs/guides/function-calling',
    ],
    ['Tool / function-calling schemas', 'MCP specification 2026-07-28', MCP_SPEC],
    ['Tool / function-calling schemas', 'MCP: Tools', `${MCP_SPEC}/server/tools`],
    ['OpenAPI', 'OpenAPI Specification', 'https://spec.openapis.org/oas/latest.html'],
    [
      'Agent Cards',
      'A2A: The Agent Card',
      'https://a2a-protocol.org/v1.0.0/specification/#8-agent-discovery-the-agent-card',
    ],
  ])('the %s card links %s', (card, name, href) => {
    renderPanel(<ProtocolsPanel />);
    const title = screen.getByText(card, { exact: true });
    expect(sourcesInGroupOf(title).getByRole('link', { name })).toHaveAttribute(
      'href',
      href,
    );
  });

  it.each(RELATED_STANDARDS.map((s) => s.name))(
    'shows at least one source on the %s card',
    (card) => {
      renderPanel(<ProtocolsPanel />);
      const title = screen.getByText(card, { exact: true });
      expect(sourcesInGroupOf(title).getAllByRole('link').length).toBeGreaterThan(0);
    },
  );
});

describe('glossary', () => {
  it.each([
    ['mcp', 'now hosted by the Linux Foundation’s Agentic AI Foundation'],
    ['a2a', 'now hosted by the Linux Foundation'],
  ] as const)('states who hosts %s now', (term, host) => {
    expect(glossary[term].definition).toContain(host);
  });

  it('describes the A2A transports the spec defines', () => {
    expect(glossary.a2a.definition).toContain('over HTTP (JSON-RPC, gRPC or REST)');
  });
});
