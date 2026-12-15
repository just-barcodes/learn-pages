import type { TabItem } from '../../components/Tabs/Tabs.tsx';
import { ConversationPanel } from './ConversationPanel.tsx';
import { ToolsPanel } from './ToolsPanel.tsx';
import { RagPanel } from './RagPanel.tsx';
import { OrchestrationPanel } from './OrchestrationPanel.tsx';
import { SafetyPanel } from './SafetyPanel.tsx';
import { ProtocolsPanel } from './ProtocolsPanel.tsx';

/** The walkthrough's tabs; other sections link to one as #tab-<id>. */
export const tabs: TabItem[] = [
  { id: 'chat', label: '1 · LLM chat', render: () => <ConversationPanel /> },
  { id: 'tools', label: '2 · Simple agent (tools)', render: () => <ToolsPanel /> },
  { id: 'rag', label: '3 · Retrieval (RAG)', render: () => <RagPanel /> },
  { id: 'orch', label: '4 · Orchestration', render: () => <OrchestrationPanel /> },
  { id: 'safety', label: '5 · Safety & limits', render: () => <SafetyPanel /> },
  { id: 'proto', label: '6 · Protocols', render: () => <ProtocolsPanel /> },
];
