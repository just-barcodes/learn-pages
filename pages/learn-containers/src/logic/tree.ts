/** A process and its children, as pstree shows them. */
export interface ProcNode {
  label: string;
  children?: ProcNode[];
}

/** Renders a process tree as pstree-like lines. */
export function renderTree(root: ProcNode): string[] {
  const lines = [root.label];
  const walk = (children: ProcNode[], prefix: string) => {
    children.forEach((child, i) => {
      const last = i === children.length - 1;
      lines.push(`${prefix}${last ? "└─ " : "├─ "}${child.label}`);
      walk(child.children ?? [], prefix + (last ? "   " : "│  "));
    });
  };
  walk(root.children ?? [], "");
  return lines;
}
