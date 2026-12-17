import { describe, expect, it } from 'vitest';
import { resolveCanvasEdit } from '../canvasEdit';

describe('resolveCanvasEdit', () => {
  it('does not write an edit built from an older version over newer text', () => {
    const moved = 'sfl 1.2\nEntity b { position: 40, 180 }\nEntity c { text: "Gamma" }';
    const typed = 'sfl 1.2\nEntity b { position: 40, 160 }\nEntity c { text: "Gamma!!" }';

    expect(resolveCanvasEdit(typed, 5, { source: moved, baseVersion: 4 })).toEqual({ status: 'stale' });
    expect(resolveCanvasEdit(typed, 5, { source: typed.replace('160', '180'), baseVersion: 5 }).status).toBe('apply');
  });
});
