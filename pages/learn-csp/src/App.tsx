import { TableOfContents } from "./components/TableOfContents";
import { MentalModel, Masthead, Syntax } from "./content/Intro";
import { PlaygroundSection } from "./content/PlaygroundSection";
import { ScriptSrcSection } from "./content/ScriptSrc";
import { NavigationSection, ReportingSection, RolloutSection } from "./content/Deploy";
import {
  PitfallsSection,
  SourcesSection,
  ThisPageSection,
  TrustedTypesSection,
} from "./content/Closing";
import { ThemeToggle } from "./theme/ThemeToggle";
import { useTheme } from "./theme/useTheme";

export function App() {
  const { resolved, toggle } = useTheme();
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <ThemeToggle resolved={resolved} onToggle={toggle} />
      </header>
      <div className="layout">
        <TableOfContents />
        <main id="main" className="main" tabIndex={-1}>
          <Masthead />
          <MentalModel />
          <Syntax />
          <PlaygroundSection />
          <ScriptSrcSection />
          <ReportingSection />
          <RolloutSection />
          <NavigationSection />
          <TrustedTypesSection />
          <PitfallsSection />
          <ThisPageSection />
          <SourcesSection />
          <footer className="footer">
            <p>This page covers CSP Level 3 (Editor&rsquo;s Draft).</p>
          </footer>
        </main>
      </div>
    </>
  );
}
