export type ReleaseNoteItem = { label?: string; text: string };
export type ReleaseNoteSection = { title: string; items: ReleaseNoteItem[] };
export type ReleaseNotes = { sections: ReleaseNoteSection[] };

const rawReleaseNotes = import.meta.glob<string>("../../release-notes/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

const releaseNotesByVersion = new Map<string, string>();
for (const [path, content] of Object.entries(rawReleaseNotes)) {
  const file = path.split("/").pop() ?? "";
  const version = file.replace(/\.md$/i, "").replace(/^v/i, "").trim();
  if (version) {
    releaseNotesByVersion.set(version, content);
  }
}

export function parseReleaseNotes(md: string): ReleaseNotes {
  const sections: ReleaseNoteSection[] = [];
  let current: ReleaseNoteSection | null = null;
  let skipping = false;

  const flush = () => {
    if (current && current.items.length > 0) {
      sections.push(current);
    }
    current = null;
  };

  for (const rawLine of md.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^#\s+/.test(line)) {
      continue;
    }

    const headingMatch = /^#{2,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      flush();
      const title = headingMatch[1].trim();
      if (title.includes("การติดตั้ง")) {
        skipping = true;
      } else {
        skipping = false;
        current = { title, items: [] };
      }
      continue;
    }

    if (skipping) continue;

    const itemMatch = /^-\s+(.+)$/.exec(line);
    if (itemMatch) {
      if (!current) continue;
      const body = itemMatch[1].trim();
      const labeled = /^\*\*([^*]+?):\*\*\s*(.*)$/.exec(body);
      if (labeled) {
        current.items.push({ label: labeled[1].trim(), text: labeled[2].trim() });
      } else {
        current.items.push({ text: body });
      }
      continue;
    }

    if (current && current.items.length > 0) {
      const last = current.items[current.items.length - 1];
      last.text = `${last.text} ${line}`.trim();
    }
  }

  flush();
  return { sections };
}

export function releaseNotesFor(version: string): ReleaseNotes | null {
  const key = version.trim().replace(/^v/i, "");
  const raw = releaseNotesByVersion.get(key);
  if (!raw) return null;
  const parsed = parseReleaseNotes(raw);
  return parsed.sections.length > 0 ? parsed : null;
}

export async function resolvePendingWhatsNew(api: {
  getWhatsNew: () => Promise<{ version: string } | null>;
  ackWhatsNew: (version: string) => Promise<void>;
}): Promise<{ version: string; notes: ReleaseNotes } | null> {
  try {
    const pending = await api.getWhatsNew();
    if (!pending) return null;
    const notes = releaseNotesFor(pending.version);
    if (!notes) {
      await api.ackWhatsNew(pending.version).catch(() => undefined);
      return null;
    }
    return { version: pending.version, notes };
  } catch {
    return null;
  }
}
