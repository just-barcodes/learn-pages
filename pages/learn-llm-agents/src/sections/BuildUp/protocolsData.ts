import { sources, type SourceLink } from '../../data/sources.ts';

export interface RelatedStandard {
  name: string;
  desc: string;
  sourceLinks: SourceLink[];
}

export const RELATED_STANDARDS: RelatedStandard[] = [
  {
    name: 'Tool / function-calling schemas',
    desc: "Each model API defines a JSON shape for declaring tools and emitting tool_use calls. MCP is separate: JSON-RPC 2.0 messages with JSON Schema tool definitions, which the host translates into its model's format.",
    sourceLinks: [
      sources.anthropicToolUse,
      sources.openaiFunctionCalling,
      sources.mcpSpec,
      sources.mcpTools,
    ],
  },
  {
    name: 'OpenAPI',
    desc: 'The long-standing way REST APIs describe themselves.',
    sourceLinks: [sources.openapiSpec],
  },
  {
    name: 'Agent Cards',
    desc: "A2A's discovery document: a public JSON file where an agent advertises its skills, endpoints, and auth so others can find it.",
    sourceLinks: [sources.a2aAgentCard],
  },
];
