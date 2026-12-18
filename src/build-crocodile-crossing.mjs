import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const file = name => new URL(name, import.meta.url);
const bundle = await build({
  entryPoints: [fileURLToPath(file('crocodile-crossing.js'))],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  minify: true,
  legalComments: 'inline',
});
const html = await readFile(file('crocodile-crossing.fragment.html'), 'utf8');
const fragment = `${html}\n<script>\n${bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}\n</script>\n`;
const standalone = `<!doctype html>
<html lang="en" data-crocodile-crossing-standalone>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>The Crocodile Crossing</title>
  <style>
    :root {
      color-scheme: dark;
      --foreground: #efebe1;
      --muted-foreground: #bbb8aa;
      --border: #454942;
      --card: #232925;
      background: #171d1c;
    }
    body { margin: clamp(12px, 3vw, 36px); }
    h1 { font-size: clamp(25px, 4vw, 37px); line-height: 1.12; }
    .btn, .form-control, .form-select {
      color: #efebe1;
      background: #29312d;
      border: 1px solid #596052;
      border-radius: 5px;
      padding: 7px 10px;
    }
    .btn { min-height: 42px; cursor: pointer; }
    .btn:disabled { opacity: .48; cursor: default; }
    .btn:not(:disabled):hover { background: #37463b; }
    .btn-primary, .btn-primary:not(:disabled):hover { background: #dfc28a; color: #231d13; }
    summary { cursor: pointer; }
  </style>
</head>
<body>
${fragment}</body>
</html>
`;
await writeFile(new URL('../games/crocodile-crossing.html', import.meta.url), standalone);
if (process.argv[2]) await writeFile(process.argv[2], fragment);
