// The `sfl/*` postMessage protocol between this webview and the extension host
// (src/panel.ts owns the other end). Every message the webview sends goes
// through a `HostPort`, so the feature modules never touch `acquireVsCodeApi`
// and the message shapes live in one place.

/** What the export buttons produce. SVG and PNG are rendered here; Markdown
 *  carries the source for the host to wrap, TOON the encoded diagram. */
export type ExportFormat = 'svg' | 'png' | 'md' | 'toon';

export type WebviewToHostMessage =
  /** `baseVersion` is the document version the edited text was built from;
   *  `seq` is echoed back in the sfl/applied answer. */
  | { type: 'sfl/edit'; source: string; baseVersion: number; seq: number }
  | { type: 'sfl/reveal'; id: string | null }
  | { type: 'sfl/warn'; message: string }
  | { type: 'sfl/export'; format: ExportFormat; data: string }
  | { type: 'sfl/pickTemplate' }
  | { type: 'sfl/sceneDiff'; added: string[]; removed: string[]; changed: string[] };

export type HostToWebviewMessage =
  | { type: 'sfl/update'; source: string; version: number; likelyExternalRewrite?: boolean }
  /** The answer to a sfl/edit. `version` is the document version after the
   *  edit, only when the document holds exactly the text the edit made. */
  | { type: 'sfl/applied'; seq: number; ok: boolean; version?: number }
  /** Text to show without it being the document (a style template the picker
   *  has highlighted); `null` shows the document again. */
  | { type: 'sfl/transient'; source: string | null }
  | { type: 'sfl/select'; id: string | null };

export interface HostPort {
  edit(source: string, baseVersion: number, seq: number): void;
  reveal(id: string | null): void;
  warn(message: string): void;
  export(format: ExportFormat, data: string): void;
  /** Opens vscode-sfl's "Apply Style Template" picker for this document. */
  pickTemplate(): void;
  sceneDiff(diff: { added: string[]; removed: string[]; changed: string[] }): void;
}

export interface VsCodeApi {
  postMessage(message: unknown): void;
}

export function createHostPort(api: VsCodeApi): HostPort {
  const post = (message: WebviewToHostMessage) => api.postMessage(message);
  return {
    edit: (source, baseVersion, seq) => post({ type: 'sfl/edit', source, baseVersion, seq }),
    reveal: (id) => post({ type: 'sfl/reveal', id }),
    warn: (message) => post({ type: 'sfl/warn', message }),
    export: (format, data) => post({ type: 'sfl/export', format, data }),
    pickTemplate: () => post({ type: 'sfl/pickTemplate' }),
    sceneDiff: ({ added, removed, changed }) => post({ type: 'sfl/sceneDiff', added, removed, changed }),
  };
}

function isVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** Narrows an incoming `message` event payload to a known host message. */
export function asHostMessage(data: unknown): HostToWebviewMessage | null {
  if (!data || typeof data !== 'object') return null;
  const message = data as { type?: unknown; source?: unknown; id?: unknown; version?: unknown; seq?: unknown; ok?: unknown };
  if (message.type === 'sfl/update' && typeof message.source === 'string' && isVersion(message.version)) {
    return message as HostToWebviewMessage;
  }
  if (message.type === 'sfl/applied' && isVersion(message.seq) && typeof message.ok === 'boolean') {
    if (message.version !== undefined && !isVersion(message.version)) return null;
    return { type: 'sfl/applied', seq: message.seq, ok: message.ok, version: message.version };
  }
  if (message.type === 'sfl/transient') return { type: 'sfl/transient', source: typeof message.source === 'string' ? message.source : null };
  if (message.type === 'sfl/select') return { type: 'sfl/select', id: typeof message.id === 'string' && message.id ? message.id : null };
  return null;
}
