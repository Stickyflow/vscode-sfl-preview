// Decides what happens to a canvas edit the webview sends back. The webview
// builds the edit from the text it last received, so the edit only fits the
// document when that text is still the document's version. Pure, no VS Code,
// so the rule can be checked without an editor.
import { changedRange, type ChangedRange } from './changedRange';

export type CanvasEditOutcome =
  | { status: 'stale' }
  | { status: 'unchanged' }
  | { status: 'apply'; change: ChangedRange };

/** A document version or an edit sequence number: a non-negative integer. */
export function isVersionNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** An edit built from an older version is dropped, never applied over the
 *  newer text: the typing it would undo stays in the document. */
export function resolveCanvasEdit(
  documentText: string,
  documentVersion: number,
  edit: { source: string; baseVersion: number },
): CanvasEditOutcome {
  if (edit.baseVersion !== documentVersion) return { status: 'stale' };
  const change = changedRange(documentText, edit.source);
  return change ? { status: 'apply', change } : { status: 'unchanged' };
}
