// Builds the webview's HTML shell: the toolbar, the diagram host, and a short
// module bootstrap. All behavior lives in the typed modules under webview/
// (compiled to media/webview/, see webview/README.md).
//
// Script loading:
//  - the bootstrap imports stickyflow.js's ESM `viewer`, `interaction` and
//    core tiers as whole namespaces and hands them to startPreview()
//    (webview/main.ts). The viewer is created there with createViewer(), not
//    by a <stickyflow-diagram> element: only createViewer() takes the
//    resolveAsset hook that maps a Mesh's relative asset path to a webview URI
//    of the .sfl file's folder. The webview modules only see the namespaces
//    through the types in webview/stickyflow.ts, so a renamed or removed export
//    upstream fails `npm run compile` instead of breaking the panel at runtime.
import * as vscode from 'vscode';

/** The bundled Inter subsets (copied into media/fonts/ by
 *  scripts/copy-media.mjs), with fontsource's unicode ranges. The preview
 *  declares them as @font-face; exports embed the ones their text uses. */
const INTER_FACES = [
  {
    file: 'inter-latin-wght-normal.woff2',
    unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    file: 'inter-latin-ext-wght-normal.woff2',
    unicodeRange: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
];

/**
 * `documentFolder` is the folder of the .sfl file, or null for a document that
 * has no file on disk. The panel lists it as a local resource root, and the
 * bootstrap resolves a Mesh's relative asset path against its webview URI.
 */
export function getWebviewHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  initialSource: string,
  documentFolder: vscode.Uri | null,
  initialVersion: number,
): string {
  const mediaRoot = vscode.Uri.joinPath(extensionUri, 'media', 'stickyflow');
  const viewerModuleUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'viewer', 'index.js'));
  const interactionModuleUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'interaction', 'index.js'));
  const coreModuleUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'index.js'));
  // This extension's own webview modules (compiled from webview/ by
  // tsconfig.webview.json). Same media/ resource root, so no CSP change: the
  // trusted inline module imports main.js and 'strict-dynamic' extends that
  // trust to the modules it imports in turn.
  const webviewRoot = vscode.Uri.joinPath(extensionUri, 'media', 'webview');
  const mainModuleUri = webview.asWebviewUri(vscode.Uri.joinPath(webviewRoot, 'main.js'));
  const folderUrl = documentFolder ? withTrailingSlash(webview.asWebviewUri(documentFolder).toString()) : null;
  const nonce = getNonce();
  // Escape `<` so the JSON blob can't break out of the surrounding <script> tag.
  const initialSourceJson = JSON.stringify(initialSource).replace(/</g, '\\u003c');
  const fontsRoot = vscode.Uri.joinPath(extensionUri, 'media', 'fonts');
  const interFaces = INTER_FACES.map((face) => ({
    url: webview.asWebviewUri(vscode.Uri.joinPath(fontsRoot, face.file)).toString(),
    unicodeRange: face.unicodeRange,
  }));
  const interFontFaces = interFaces
    .map((face) => `@font-face { font-family: 'Inter'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('${face.url}') format('woff2'); unicode-range: ${face.unicodeRange}; }`)
    .join('\n    ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <!-- 'strict-dynamic': stickyflow.js's ESM build is code-split, so
       viewer/index.js, interaction/index.js and index.js each import sibling
       ../chunk-*.js files. A bare nonce authorises an element, not a fetch, so
       those transitive imports would be blocked and the whole module script,
       every edit-mode gesture included, would fail to load while the diagram
       still renders.
       font-src / connect-src: the bundled Inter, as @font-face and fetched by
       exportDiagram.ts to embed into exports. connect-src also carries the Mesh
       assets: the viewer fetches them from the document's folder (a local
       resource root, see panel.ts) and data: ones inline in the document.
       Not added: worker-src and blob:. stickyflow.js 0.23 starts no worker,
       its WebGL2 needs no CSP entry, and the PNG export rasterizes a data:
       SVG through an <img>. -->
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource} data:; connect-src ${webview.cspSource} data:; script-src 'nonce-${nonce}' 'strict-dynamic';" />
  <style>
    ${interFontFaces}
    html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; background: var(--sf-canvas, var(--vscode-editor-background)); }
    #diagram { width: 100%; height: 100%; display: block; }
    /* The page background follows the diagram's canvas (--sf-canvas), which
       can be anything from white to black, so the toolbar brings its own
       surface: the editor widget colors VS Code uses for its find widget. */
    .sf-toolbar {
      position: fixed; top: 8px; right: 8px; z-index: 10;
      display: flex; gap: 2px;
      padding: 3px;
      background: var(--vscode-editorWidget-background, #252526);
      color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #ccc));
      border: 1px solid var(--vscode-editorWidget-border, rgba(128, 128, 128, 0.35));
      border-radius: 6px;
      box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36));
      font-family: var(--vscode-font-family, sans-serif);
    }
    .sf-toolbar button {
      font-size: 13px;
      line-height: 1;
      background: transparent;
      color: inherit;
      border: 1px solid transparent;
      border-radius: 4px;
      padding: 5px 9px;
      cursor: pointer;
    }
    .sf-toolbar button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31)); }
    .sf-toolbar button:focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
    .sf-toolbar button[hidden] { display: none; }
    .sf-toolbar button[aria-pressed="true"] {
      background: var(--vscode-button-background, #0e639c);
      color: var(--vscode-button-foreground, #fff);
    }
    .sf-toolbar .sf-sep {
      width: 1px;
      align-self: stretch;
      background: var(--vscode-editorWidget-border, rgba(128, 128, 128, 0.35));
      margin: 3px 2px;
    }
  </style>
</head>
<body>
  <div id="diagram"></div>
  <div class="sf-toolbar">
    <button id="sf-zoom-out" title="Zoom out">&minus;</button>
    <button id="sf-zoom-in" title="Zoom in">+</button>
    <button id="sf-zoom-fit" title="Fit to view">Fit</button>
    <span class="sf-sep"></span>
    <button id="sf-add-entity" title="Add a new entity" hidden>+ Entity</button>
    <button id="sf-add-link" title="Link two entities" aria-pressed="false" hidden>+ Link</button>
    <button id="sf-link-route" title="Cycle the selected link's routing: orthogonal, curved, straight" hidden>Route</button>
    <button id="sf-toggle-edit" title="Toggle edit mode" aria-pressed="false">Editing: Off</button>
    <span class="sf-sep"></span>
    <button id="sf-pick-template" title="Apply a style template to this file">Style</button>
    <span class="sf-sep"></span>
    <button id="sf-export-svg" title="Export the diagram as an SVG file">Export SVG</button>
    <button id="sf-export-png" title="Export the diagram as a PNG image">Export PNG</button>
    <button id="sf-export-md" title="Export the diagram as a Markdown note with a fenced sfl block">Export MD</button>
    <button id="sf-export-toon" title="Export the diagram's nodes and links as TOON, a compact format for LLM prompts">Export TOON</button>
  </div>
  <script type="module" nonce="${nonce}">
    import * as viewer from '${viewerModuleUri}';
    import * as interaction from '${interactionModuleUri}';
    import * as core from '${coreModuleUri}';
    import { startPreview } from '${mainModuleUri}';

    startPreview({
      el: document.getElementById('diagram'),
      initialSource: ${initialSourceJson},
      initialVersion: ${initialVersion},
      viewer,
      interaction,
      core,
      documentFolder: ${JSON.stringify(folderUrl)},
      vscodeApi: acquireVsCodeApi(),
      fonts: ${JSON.stringify(interFaces).replace(/</g, '\\u003c')},
    });
  </script>
</body>
</html>`;
}

function withTrailingSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let text = '';
  for (let i = 0; i < 32; i++) text += chars.charAt(Math.floor(Math.random() * chars.length));
  return text;
}
