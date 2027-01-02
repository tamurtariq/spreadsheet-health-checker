import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';
import { createHash } from 'node:crypto';

const options = {bundle:true, minify:true, write:false, platform:'browser', target:'es2022', legalComments:'inline'};
const worker = await build({...options, entryPoints:['src/lib/batch.worker.ts']});
const app = await build({...options, format:'esm', jsx:'automatic', outfile:'lists.js',
  define:{'process.env.NODE_ENV':'"production"'},
  stdin:{resolveDir:process.cwd(), loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import './src/styles/tokens.css';
    import './src/styles/base.css';
    import ImportRules from './src/components/ImportRules';
    import ReferenceCheck from './src/components/ReferenceCheck';
    import RecordChanges from './src/components/RecordChanges';
    import ListCleaner from './src/components/ListCleaner';
    import ImportReview from './src/components/ImportReview';
    import GroupCheck from './src/components/GroupCheck';
    createRoot(document.getElementById('review')).render(<ImportReview/>);
    createRoot(document.getElementById('join')).render(<GroupCheck mode="join"/>);
    const url=URL.createObjectURL(new Blob([${JSON.stringify(worker.outputFiles[0].text)}],{type:'text/javascript'}));
    for (const mode of ['template','picklist']) {
      createRoot(document.getElementById(mode)).render(<ImportRules mode={mode} createWorker={()=>new Worker(url)}/>);
    }
    for (const mode of ['foreign','remap']) {
      createRoot(document.getElementById(mode)).render(<ReferenceCheck mode={mode} createWorker={()=>new Worker(url)}/>);
    }
    for (const mode of ['update','rollback']) {
      createRoot(document.getElementById(mode)).render(<RecordChanges mode={mode} createWorker={()=>new Worker(url)}/>);
    }
    for (const mode of ['merge','subtract']) {
      createRoot(document.getElementById(mode)).render(<ListCleaner mode={mode} createWorker={()=>new Worker(url)}/>);
    }
  `},
});
const script = app.outputFiles.find(f=>f.path.endsWith('.js')).text.replace(/<\/script/gi,'<\\/script');
const css = app.outputFiles.find(f=>f.path.endsWith('.css')).text;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FOVIQ Tools · Offline CSV cleanup</title>
<style>${css}
main{max-width:960px;padding:1rem;margin:auto} h1{line-height:1.1} h2{margin-top:2rem}
p{max-width:72ch} strong{color:var(--color-info-text)}</style></head><body>
<main><strong>FOVIQ Tools · Offline</strong><h1>CSV checks, updates and list cleanup</h1>
<p>Use UTF-8, comma-separated files with unique column names. Downloads prefix formula-like values with an apostrophe.</p>
<nav aria-label="Offline tools"><a href="#quick">Import and join checks</a> · <a href="#batch">Validation and cleanup</a></nav>
<h2 id="quick">Check a CSV import by ID</h2>
<p>For the import and join checks, each file can contain up to 5 MiB, 20,000 records, 100 columns and 250,000 cells.</p>
<p>Match your before and after exports by a unique ID. Include approved changes to find missed updates and unexpected edits.</p><div id="review"></div>
<h2>Preview a left join</h2><p>Choose matching keys for both files. Check how many extra rows the join will produce before merging.</p><div id="join"></div>
<h2 id="batch">Validation and cleanup</h2>
<p>Each of the eight tools below accepts up to 50 MiB, 200,000 records, 100 columns and one million cells in total.</p>
<h2>Validate a CSV against a template</h2><p>Start with a CSV header or your saved rules. Extra or missing headers hold the entire file.</p><div id="template"></div>
<h2>Map picklist values</h2><p>Use one allowed option per row and an optional alias column. Only exact matches pass.</p><div id="picklist"></div>
<h2>Check CSV foreign keys</h2><p>Match each child to one parent. Repeated child references are allowed.</p><div id="foreign"></div>
<h2>Remap CSV IDs</h2><p>Use a one-to-one ID map and a fresh destination export. Check the chosen columns before importing verified rows.</p><div id="remap"></div>
<h2>Update a CSV by ID</h2><p>Use shared headers and a unique key. Blank updates are skipped. New IDs appear only in the report.</p><div id="update"></div>
<h2>Plan an import rollback</h2><p>Compare three snapshots of the same records. Review any conflicts against your system history before using a correction. Refresh the current export if records have changed.</p><div id="rollback"></div>
<h2>Merge duplicate rows</h2><p>Choose a stable ID. Conflicting values put the entire group aside. The report numbers columns from 1.</p><div id="merge"></div>
<h2>Subtract one list from another</h2><p>Remove all matching records. Check opt-outs and consent in the original system before using the remaining list.</p><div id="subtract"></div>
<p>Each tool runs independently. Clear the tools or close this file to end the session. Downloads stay on your device.</p></main>
<script type="module">${script}</script></body></html>`;
const zip = {'index.html':strToU8(html),'LICENSE.txt':await readFile('LICENSE')};
for (const pkg of ['react','react-dom','scheduler','fflate','papaparse']) {
  zip['licenses/'+pkg+'.txt'] = await readFile('node_modules/'+pkg+'/LICENSE');
}
await mkdir('dist',{recursive:true});
await writeFile('dist/foviq-csv-offline.zip',zipSync(zip,{mtime:new Date(2027,0,1)}));
console.log('Created dist/foviq-csv-offline.zip');

if (process.argv.includes('--embed')) {
  const file = 'dist/client/recovery.js';
  const workerSource = await readFile(file, 'utf8');
  const marker = 'const embeddedKit = null;';
  if (workerSource.split(marker).length !== 2) throw Error('Expected a fresh Astro recovery worker');
  const fallback = html.replace('<title>FOVIQ Tools · Offline CSV cleanup</title>',
    '<title>Connection interrupted · FOVIQ offline tools</title>')
    .replace('<main>', `<main><aside role="status" style="padding:1rem;background:#f1f5ff;color:#14244b;border-radius:12px;margin-bottom:1rem">
      <b>Connection interrupted</b>
      <p>The requested page failed to load after three attempts. These ten CSV tools work without a connection.
      Files stay in this tab. Download any results before reloading.</p>
      <a href="" style="color:#2342a6">Retry the original page</a> ·
      <a href="https://github.com/tamurtariq/spreadsheet-health-checker/releases/latest/download/foviq-csv-offline.zip" style="color:#2342a6">Get the offline ZIP on GitHub</a>
    </aside>`);
  const inline = fallback.match(/<script type="module">([\s\S]+?)<\/script>/)?.[1];
  if (!inline || !fallback.includes('Retry the original page')) throw Error('Missing offline recovery content');
  const hash = createHash('sha256').update(inline.replace(/\r\n?/g,'\n')).digest('base64');
  // A function replacement keeps dollar signs in the compiled application literal.
  await writeFile(file, workerSource.replace(marker, () =>
    'const embeddedKit = ' + JSON.stringify({html:fallback,hash}) + ';'));
}
