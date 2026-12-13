import type { ReactNode } from 'react';
import { Term } from '../../components/glossary/Term.tsx';
import {
  GlobeIcon,
  IdCardIcon,
  InlineIcon,
  PeersIcon,
  PlugIcon,
  PuzzleIcon,
  WarningIcon,
} from '../../components/FlowDiagram/icons.tsx';
import text from '../../styles/text.module.css';
import panel from './ToolsPanel.module.css';
import { SourceLinks } from '../../components/SourceLinks/SourceLinks.tsx';
import { protocolHost, sources } from '../../data/sources.ts';
import { RELATED_STANDARDS } from './protocolsData.ts';
import styles from './ProtocolsPanel.module.css';

const STANDARD_ICONS: Record<string, ReactNode> = {
  'Tool / function-calling schemas': <PuzzleIcon size={20} />,
  OpenAPI: <GlobeIcon size={20} />,
  'Agent Cards': <IdCardIcon size={20} />,
};

/** Tab 6 — the open protocols (MCP, A2A) that let agents plug into everything. */
export function ProtocolsPanel() {
  return (
    <div className={panel.panel}>
      <h3 className={text.h3}>Getting agents to plug into everything</h3>
      <p className={text.body}>
        Once every team builds tools and agents their own way, connecting them becomes an
        M×N mess. A handful of open protocols fix that with shared plugs, so any agent can
        reach any tool, and any agent can talk to any other.
      </p>

      <div className={styles.protocols}>
        <div className={styles.protocol}>
          <div className={styles.protocolTitle} style={{ color: 'var(--accent)' }}>
            <InlineIcon>
              <PlugIcon size={16} />
            </InlineIcon>
            <Term term="mcp">MCP</Term> · agent ↔ tools
          </div>
          <div className={styles.protocolMeta}>
            Model Context Protocol · Anthropic, 2024 · now at {protocolHost.mcp}
          </div>
          <p className={styles.protocolBody}>
            One standard way for a tool or data source to describe itself to any agent,
            like USB-C for tools. An <b>MCP server</b> exposes its tools, resources, and
            prompts; the agent (the client) discovers and calls them without custom glue
            for each one.
          </p>
          <p className={styles.protocolNote}>
            Solves the M×N problem: wrap a service as an MCP server once, and every
            MCP-aware agent can use it.
          </p>
          <SourceLinks
            links={[sources.mcpSpec, sources.mcpAnnouncement, sources.mcpGovernance]}
          />
        </div>

        <div className={styles.protocol}>
          <div className={styles.protocolTitle} style={{ color: 'var(--purple)' }}>
            <InlineIcon>
              <PeersIcon size={16} />
            </InlineIcon>
            <Term term="a2a">A2A</Term> · agent ↔ agent
          </div>
          <div className={styles.protocolMeta}>
            Agent2Agent · Google, 2025 · now at {protocolHost.a2a}
          </div>
          <p className={styles.protocolBody}>
            A standard for agents built by <em>different</em> teams or vendors to work
            together: publish an Agent Card, discover each other, hand off a task, and
            exchange results over HTTP (JSON-RPC, gRPC or REST), without sharing code or
            memory.
          </p>
          <p className={styles.protocolNote}>
            Where MCP hooks an agent up to tools, A2A lets one agent delegate to another
            as a peer.
          </p>
          <SourceLinks
            links={[sources.a2aSpec, sources.a2aAnnouncement, sources.a2aGovernance]}
          />
        </div>
      </div>

      <h4 className={text.h4}>Related standards you’ll bump into</h4>
      <div className={styles.related}>
        {RELATED_STANDARDS.map((s) => (
          <div key={s.name} className={panel.example}>
            <div className={panel.exampleIcon}>{STANDARD_ICONS[s.name]}</div>
            <div className={panel.exampleName}>{s.name}</div>
            <div className={panel.exampleDesc}>{s.desc}</div>
            <SourceLinks links={s.sourceLinks} className={styles.relatedSources} />
          </div>
        ))}
      </div>

      <div className={panel.aside} style={{ marginTop: 0 }}>
        <div className={panel.asideTitle} style={{ color: 'var(--accent)' }}>
          <InlineIcon>
            <WarningIcon size={16} />
          </InlineIcon>
          Still early days
        </div>
        <p>
          These protocols are young and moving fast, adoption, security models, and even
          the specs are still shifting. The idea is durable even if the names change:
          agents need shared plugs, for tools and for each other, and underneath every one
          of them the traffic is still just text.
        </p>
      </div>
    </div>
  );
}
