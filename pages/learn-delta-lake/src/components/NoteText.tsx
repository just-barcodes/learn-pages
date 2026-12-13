import type { Note } from "../viewmodel/notes";
import { ExternalLink } from "./ExternalLink";

/** A note's tag, text and optional source link, for a list item or paragraph to wrap. */
export function NoteText({ note }: { note: Note }) {
  return (
    <>
      <b>{note.tag}:</b> {note.text}
      {note.link ? (
        <>
          {" "}
          <ExternalLink href={note.link.href}>{note.link.label}</ExternalLink>
        </>
      ) : null}
    </>
  );
}
