import { Section } from '../../components/Section/Section.tsx';
import { Tabs } from '../../components/Tabs/Tabs.tsx';
import text from '../../styles/text.module.css';
import { tabs } from './tabs.tsx';

/** The tabbed walkthrough: a plain chat model grown into an agent, one capability per tab. */
export function BuildUp() {
  return (
    <Section label="How agents are built">
      <h2 className={text.h2}>From a chat box to a full agent</h2>
      <p className={text.lead}>
        Each tab adds capabilities. Switch between them to watch a plain chat model grow
        into an agent. Note that the model itself never changes, only the machinery
        wrapped around it.
      </p>
      <Tabs items={tabs} />
    </Section>
  );
}
