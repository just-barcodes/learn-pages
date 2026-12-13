/** Tag in front of text that stands in for content still to be written or reworded. */
export function Placeholder({ label = "Placeholder" }: { label?: string }) {
  return <span className="ph">{label}</span>;
}
