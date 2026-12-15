import { useEffect, useRef } from "react";
import { DeletePicker } from "./components/DeletePicker";
import { Header } from "./components/Header";
import { Inspector } from "./components/Inspector";
import { Pitfalls } from "./components/Pitfalls";
import { SidePanel } from "./components/SidePanel";
import { Toolbar } from "./components/Toolbar";
import { GraphCanvas } from "./components/graph/GraphCanvas";
import { useHashDialog } from "./state/useHashDialog";
import { useTableModel } from "./state/useTableModel";
import { useTheme } from "./theme/useTheme";
import { buildInspector } from "./viewmodel/inspector";
import { buildPicker } from "./viewmodel/picker";
import "./styles/layout.css";

export function App() {
  const { state, dispatch } = useTableModel();
  const { resolved, toggle } = useTheme();
  const {
    isOpen: isPitfallsOpen,
    open: openPitfalls,
    close: closePitfalls,
  } = useHashDialog("pitfalls");
  const pitfallsButtonRef = useRef<HTMLButtonElement>(null);
  // Modal assumes one dialog at a time, so a #pitfalls link that arrives while
  // another dialog is open is dropped rather than shown when that one closes.
  const isOtherDialogOpen = buildInspector(state).open || buildPicker(state) !== null;
  useEffect(() => {
    if (isPitfallsOpen && isOtherDialogOpen) closePitfalls();
  }, [isPitfallsOpen, isOtherDialogOpen, closePitfalls]);

  return (
    <div className="app">
      <Header
        state={state}
        dispatch={dispatch}
        resolved={resolved}
        onToggleTheme={toggle}
        onOpenPitfalls={openPitfalls}
        pitfallsButtonRef={pitfallsButtonRef}
      />
      <Toolbar state={state} dispatch={dispatch} />
      <div className="app__main">
        <GraphCanvas state={state} dispatch={dispatch} themeKey={resolved} />
        <SidePanel state={state} />
      </div>
      <Inspector state={state} dispatch={dispatch} />
      <DeletePicker state={state} dispatch={dispatch} />
      {isPitfallsOpen && !isOtherDialogOpen ? (
        <Pitfalls
          level={state.level}
          dispatch={dispatch}
          onClose={closePitfalls}
          openerRef={pitfallsButtonRef}
        />
      ) : null}
    </div>
  );
}
