import { useEffect } from 'react'
import { Choosing } from './sections/Choosing'
import { ClusterSection } from './sections/ClusterSection'
import { Delivery } from './sections/Delivery'
import { FlowFileSection } from './sections/FlowFileSection'
import { LinkDownSection } from './sections/LinkDownSection'
import { Nifi2 } from './sections/Nifi2'
import { OneFlow } from './sections/OneFlow'
import { Opening } from './sections/Opening'
import { Pitfalls } from './sections/Pitfalls'
import { Provenance } from './sections/Provenance'
import { Sources } from './sections/Sources'
import { TwentySites } from './sections/TwentySites'
import { Versioning } from './sections/Versioning'
import { useTheme } from './useTheme'

export function App() {
  const { theme, toggle } = useTheme()

  // The page renders after load, so the browser cannot scroll to a section in the URL by itself.
  useEffect(() => {
    let id = window.location.hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      // A malformed escape: look the fragment up as written.
    }
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])

  const toggleButton = (
    <button type="button" className="theme-toggle" onClick={toggle}>
      Switch to {theme === 'dark' ? 'light' : 'dark'} theme
    </button>
  )

  return (
    <main className="page">
      <Opening themeToggle={toggleButton} />
      <TwentySites />
      <FlowFileSection />
      <LinkDownSection />
      <Delivery />
      <Provenance />
      <OneFlow />
      <ClusterSection />
      <Choosing />
      <section className="reference" aria-labelledby="reference-label">
        <p className="reference-label" id="reference-label">
          Reference
        </p>
        <Versioning />
        <Nifi2 />
        <Pitfalls />
        <Sources />
      </section>
    </main>
  )
}
