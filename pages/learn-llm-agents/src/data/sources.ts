export interface SourceLink {
  label: string;
  href: string;
}

/** Links the page cites: primary sources for its claims, and pointers for what it leaves out. */
export const sources = {
  mcpSpec: {
    label: 'MCP specification 2026-07-28',
    href: 'https://modelcontextprotocol.io/specification/2026-07-28',
  },
  mcpAnnouncement: {
    label: 'Anthropic: Introducing the Model Context Protocol (2024)',
    href: 'https://www.anthropic.com/news/model-context-protocol',
  },
  mcpTools: {
    label: 'MCP: Tools',
    href: 'https://modelcontextprotocol.io/specification/2026-07-28/server/tools',
  },
  mcpGovernance: {
    label: 'Linux Foundation: Agentic AI Foundation and MCP',
    href: 'https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation',
  },
  a2aSpec: {
    label: 'A2A specification 1.0.0',
    href: 'https://a2a-protocol.org/v1.0.0/specification/',
  },
  a2aAnnouncement: {
    label: 'Google: Announcing A2A (2025)',
    href: 'https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/',
  },
  a2aAgentCard: {
    label: 'A2A: The Agent Card',
    href: 'https://a2a-protocol.org/v1.0.0/specification/#8-agent-discovery-the-agent-card',
  },
  a2aGovernance: {
    label: 'Linux Foundation: A2A',
    href: 'https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year',
  },
  anthropicToolUse: {
    label: 'Anthropic: Tool use',
    href: 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview',
  },
  openaiFunctionCalling: {
    label: 'OpenAI: Function calling',
    href: 'https://developers.openai.com/api/docs/guides/function-calling',
  },
  openapiSpec: {
    label: 'OpenAPI Specification',
    href: 'https://spec.openapis.org/oas/latest.html',
  },
  anthropicToolSearch: {
    label: 'Anthropic: Tool search tool',
    href: 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool',
  },
  anthropicMessages: {
    label: 'Anthropic: Working with the Messages API',
    href: 'https://platform.claude.com/docs/en/build-with-claude/working-with-messages',
  },
  anthropicContextWindows: {
    label: 'Anthropic: Context windows',
    href: 'https://platform.claude.com/docs/en/build-with-claude/context-windows',
  },
  anthropicWritingTools: {
    label: 'Anthropic: Writing effective tools for agents',
    href: 'https://www.anthropic.com/engineering/writing-tools-for-agents',
  },
  anthropicHallucinations: {
    label: 'Anthropic: Reduce hallucinations',
    href: 'https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations',
  },
  anthropicContextualRetrieval: {
    label: 'Anthropic: Contextual retrieval',
    href: 'https://www.anthropic.com/engineering/contextual-retrieval',
  },
  mcpArchitecture: {
    label: 'MCP: Architecture',
    href: 'https://modelcontextprotocol.io/specification/2026-07-28/architecture',
  },
  owaspPromptInjection: {
    label: 'OWASP: LLM01 Prompt injection',
    href: 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/',
  },
  openaiHallucination: {
    label: 'OpenAI: Why language models hallucinate',
    href: 'https://openai.com/index/why-language-models-hallucinate/',
  },
  // Pointers for what the page leaves out (scope note in the hero).
  fineTuning: {
    label: 'Hugging Face: Fine-tuning',
    href: 'https://huggingface.co/docs/transformers/training',
  },
  agentEvals: {
    label: 'Anthropic: Demystifying evals for AI agents',
    href: 'https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents',
  },
  agentFrameworks: {
    label: 'Anthropic: Building effective agents',
    href: 'https://www.anthropic.com/engineering/building-effective-agents',
  },
  agentMemory: {
    label: 'Anthropic: Memory tool',
    href: 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool',
  },
} satisfies Record<string, SourceLink>;

/** Who hosts each protocol now (cited by mcpGovernance and a2aGovernance); the card meta
 * lines and the glossary both use it. */
export const protocolHost = {
  mcp: 'the Linux Foundation’s Agentic AI Foundation',
  a2a: 'the Linux Foundation',
} as const;
