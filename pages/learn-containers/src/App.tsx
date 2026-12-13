import { useEffect, useState } from "react";
import { useTheme } from "./useTheme";
import { Terminal } from "./directions/Terminal";
import { Stack } from "./directions/Stack";
import { Manual } from "./directions/Manual";

const DIRECTIONS = [
  { id: "terminal", label: "A · Terminal", View: Terminal },
  { id: "stack", label: "B · Stack", View: Stack },
  { id: "manual", label: "C · Field manual", View: Manual },
] as const;

function fromHash() {
  const id = location.hash.slice(1);
  return DIRECTIONS.find((d) => d.id === id) ?? DIRECTIONS[0];
}

export function App() {
  const [direction, setDirection] = useState(fromHash);
  const { theme, toggle } = useTheme();

  useEffect(() => {
    const onHash = () => {
      setDirection(fromHash());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  const { View } = direction;
  return (
    <>
      <nav className="mockbar" aria-label="Mockup directions">
        <span className="mockbar-note">Mockup, not the page</span>
        {DIRECTIONS.map((d) => (
          <a key={d.id} href={`#${d.id}`} aria-current={d.id === direction.id ? "page" : undefined}>
            {d.label}
          </a>
        ))}
        <button type="button" onClick={toggle} className="mockbar-theme">
          {theme === "dark" ? "Light" : "Dark"} theme
        </button>
      </nav>
      <View />
    </>
  );
}
