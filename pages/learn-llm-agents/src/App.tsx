import { useEffect } from 'react';
import { GlossaryProvider } from './components/glossary/GlossaryProvider.tsx';
import { ThemeToggle } from './components/ThemeToggle/ThemeToggle.tsx';
import { Hero } from './sections/Hero/Hero.tsx';
import { BuildUp } from './sections/BuildUp/BuildUp.tsx';
import { Pitfalls } from './sections/Pitfalls/Pitfalls.tsx';

export function App() {
  // The page renders after the browser has tried to scroll to the URL fragment, so a
  // link such as /#pitfalls or /#tab-safety would open at the top. Scroll here, and
  // again once the web fonts have swapped in and moved the text, unless the reader
  // has scrolled or picked another tab since.
  useEffect(() => {
    const hash = window.location.hash;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    target.scrollIntoView();
    const scrolledTo = window.scrollY;
    void document.fonts.ready.then(() => {
      if (window.scrollY === scrolledTo && window.location.hash === hash) {
        target.scrollIntoView();
      }
    });
  }, []);

  return (
    <GlossaryProvider>
      <ThemeToggle />
      <main>
        <Hero />
        <BuildUp />
        <Pitfalls />
      </main>
    </GlossaryProvider>
  );
}
