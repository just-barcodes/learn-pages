import { Section } from '../../components/Section/Section.tsx';
import { SourceLinks } from '../../components/SourceLinks/SourceLinks.tsx';
import { Term } from '../../components/glossary/Term.tsx';
import { tabHash } from '../../components/Tabs/tabHash.ts';
import { sources, type SourceLink } from '../../data/sources.ts';
import { tabs } from '../BuildUp/tabs.tsx';
import text from '../../styles/text.module.css';
import styles from './Pitfalls.module.css';

interface Pitfall {
  id: string;
  title: string;
  symptom: React.ReactNode;
  why: React.ReactNode;
  fix: React.ReactNode;
  /** What the "why" leaves out, shown as a "Simplified:" note. */
  simplified?: React.ReactNode;
  /** The id of the tab above that shows the mechanism. */
  tabId: string;
  links: SourceLink[];
}

const pitfalls: Pitfall[] = [
  {
    id: 'memory',
    title: '“The model remembers what I said earlier”',
    symptom:
      'In a long chat, the assistant starts to ignore things you said at the start.',
    why: (
      <>
        The model keeps nothing between turns. The harness sends the whole conversation
        again with every message. When it is larger than the{' '}
        <Term term="context">context window</Term>, the model’s service refuses the
        request, so the harness has to shorten it first. It drops the oldest turns or has
        them summarized. Either way, the model no longer sees the original text.
      </>
    ),
    fix: 'Repeat what matters, or start a new chat with a short summary of the old one.',
    simplified:
      'some harnesses add a memory tool. The model uses it to save notes to files and read them back in a later chat. The harness keeps the files; the model itself still keeps nothing.',
    tabId: 'chat',
    links: [
      sources.anthropicMessages,
      sources.anthropicContextWindows,
      sources.agentMemory,
    ],
  },
  {
    id: 'tools',
    title: '“More tools make a better agent”',
    symptom: 'An agent with dozens of tools picks the wrong one or takes needless steps.',
    why: 'The description of every tool goes into the prompt, on every turn. More tools mean more text to read and more similar choices to mix up.',
    fix: 'Give the agent a few tools, each with one clear job and a clear name. Merge steps that always go together into one tool.',
    simplified:
      'some harnesses first give the model only a way to search the tools, and add a tool’s description once the model finds it. That is a fix for this same problem.',
    tabId: 'tools',
    links: [
      sources.anthropicWritingTools,
      sources.anthropicToolUse,
      sources.anthropicToolSearch,
    ],
  },
  {
    id: 'rag',
    title: '“Retrieval stops the model from making things up”',
    symptom: 'An answer cites your own documents and still contains a wrong fact.',
    why: (
      <>
        Retrieval only adds the passages it found to the prompt. The search can find the
        wrong passage, or none. The model can still misread the text or add things that
        are not in it, a <Term term="hallucination">hallucination</Term>.
      </>
    ),
    fix: 'Show which passage each answer comes from, tell the model it may say it does not know, and check answers that matter.',
    simplified:
      'real retrieval ranks the passages and adds only the top few. A passage cut out of its document can also lose the context it needs.',
    tabId: 'rag',
    links: [
      sources.anthropicContextualRetrieval,
      sources.anthropicHallucinations,
      sources.openaiHallucination,
    ],
  },
  {
    id: 'safety',
    title: '“Rules in the system prompt keep the agent safe”',
    symptom:
      'The agent reads a web page or an email with hidden instructions in it, and follows them.',
    why: (
      <>
        To the model, the <Term term="sysprompt">system prompt</Term> and the text it
        reads are all just text in one prompt. Hidden instructions, called{' '}
        <Term term="injection">prompt injection</Term>, can win. It is unclear whether any
        method blocks them reliably.
      </>
    ),
    fix: 'Put the hard limits outside the model. Give each tool only the access it needs, and ask a person before any action that cannot be undone.',
    tabId: 'safety',
    links: [sources.owaspPromptInjection],
  },
  {
    id: 'mcp',
    title: '“MCP is something the model does”',
    symptom:
      'People look for a model that “supports MCP”, or expect a new model to be needed.',
    why: (
      <>
        <Term term="mcp">MCP</Term> connects the harness to programs that offer tools. The
        harness asks them for their list of tools and makes the calls the model asks for.
        The model only reads what it is sent and writes back text or a request to run a
        tool.
      </>
    ),
    fix: 'Look for MCP support in the harness, the app or framework you use, not in the model.',
    simplified:
      'under MCP, the harness keeps a separate connection to each program. MCP says how to list and call tools. How the tool list reaches the model is up to the harness.',
    tabId: 'proto',
    links: [sources.mcpTools, sources.mcpArchitecture],
  },
];

function findTabLabel(id: string): string {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) throw new Error(`No tab with id ${id}`);
  return tab.label;
}

/** Common misunderstandings about agents, each linked to the tab that shows why. */
export function Pitfalls() {
  return (
    <Section label="Common misunderstandings" id="pitfalls">
      <h2 className={text.h2}>Common misunderstandings</h2>
      <p className={text.lead}>
        Each one follows from the same fact: the model only reads what it is sent and
        writes back text or a request to run a tool. Everything else is the{' '}
        <Term term="harness">harness</Term>, the software around it.
      </p>
      {pitfalls.map((p) => (
        <article key={p.id} className={styles.item} aria-labelledby={`pitfall-${p.id}`}>
          <h3 id={`pitfall-${p.id}`} className={text.h4}>
            {p.title}
          </h3>
          <p className={styles.line}>
            <b>What goes wrong:</b> {p.symptom}
          </p>
          <p className={styles.line}>
            <b>Why:</b> {p.why}
          </p>
          <p className={styles.line}>
            <b>What to do:</b> {p.fix}
          </p>
          {p.simplified && <p className={text.note}>Simplified: {p.simplified}</p>}
          <p className={`${text.note} ${text.linksInMutedText}`}>
            See it in the tab <a href={tabHash(p.tabId)}>{findTabLabel(p.tabId)}</a>.
          </p>
          <SourceLinks links={p.links} />
        </article>
      ))}
    </Section>
  );
}
