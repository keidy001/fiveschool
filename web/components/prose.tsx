/** Mise en forme minimale : titres « ## », listes « - », paragraphes. Aucun HTML n'est interprété. */
export function Prose({ text }: { text: string }) {
  const blocks: { kind: 'h' | 'li' | 'p'; lines: string[] }[] = [];
  let open = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const kind = line.startsWith('#') ? 'h' : line.startsWith('- ') ? 'li' : 'p';
    if (!line) { open = false; continue; }
    const last = blocks[blocks.length - 1];
    if (open && kind !== 'h' && last?.kind === kind) last.lines.push(line);
    else blocks.push({ kind, lines: [line] });
    open = kind !== 'h';
  }
  return (
    <div className="prose">
      {blocks.map((b, i) =>
        b.kind === 'h' ? <h2 key={i}>{b.lines[0].replace(/^#+\s*/, '')}</h2>
          : b.kind === 'li' ? <ul key={i}>{b.lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>
          : <p key={i}>{b.lines.join(' ')}</p>
      )}
    </div>
  );
}
