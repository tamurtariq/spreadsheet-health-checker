import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const cards = [
  ['template','CSV template validation','Check the next','weekly export.', ['Rows','Passed','Held'], ['5','2','3']],
  ['picklist','CSV picklist mapping','Catch unknown','dropdown values.', ['Deals','Passed','Held'], ['4','2','2']],
  ['foreign','CSV foreign keys','Find deals with','missing parents.', ['Deals','Verified','Review'], ['4','2','2']],
  ['remap','CSV ID remapping','Verify new IDs','before importing.', ['Deals','Mapped','Review'], ['4','2','2']],
  ['update','CSV updates','Update a master','CSV by ID', ['Updates','Matched','Missing ID'], ['3','2','1']],
  ['rollback','CSV import rollback','Undo an import.','Keep later edits.', ['Records','Restore','Review'], ['3','2','1']],
  ['merge','CSV duplicate rows','Fill the blanks.','Catch the conflicts.', ['Input rows','Output rows','Review'], ['6','2','3']],
  ['subtract','CSV list subtraction','Remove opt-outs','from a new export', ['Keep','Excluded','Review'], ['2','2','1']],
  ['foviq','CSV and spreadsheet tools','Check changes.','Keep your files local.', ['CSV import','Lookup','Mapping'], ['By ID','Two keys','Headers']],
  ['import','Import verification','Did the right','fields change?', ['ID','Target','After'], ['002','North','East']],
  ['join','CSV joins','Why did four rows','turn into six?', ['SKU','Orders','Prices'], ['001','2','2']],
  ['mapping','CSV column mapping','Map a CSV to an','import template', ['Source','Included','Review'], ['3','2','1']],
];

await mkdir('public/share',{recursive:true});
for (const [id,topic,first,second,headers,values] of cards) {
  const labels = (words,y,size,color)=>words.map((word,i)=>
    `<text x="${106+331*i}" y="${y}" fill="${color}" font-size="${size}" font-weight="600">${word}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#111b39"/>
    <g font-family="Arial, sans-serif" fill="#ffffff">
      <rect x="72" y="56" width="56" height="56" rx="14" fill="#696bef"/>
      <path fill="#fff" d="M87 68h27v7H95v6h15v7H95v12h-8z"/>
      <text x="146" y="95" font-size="32" font-weight="700">FOVIQ Tools</text>
      <text x="1128" y="94" text-anchor="end" font-size="26" fill="#aeccff">${topic}</text>
      <text x="70" y="232" font-size="82" font-weight="700" letter-spacing="-3">${first}</text>
      <text x="70" y="324" font-size="82" font-weight="700" letter-spacing="-3">${second}</text>
      <rect x="72" y="378" width="1056" height="152" rx="20" fill="#f4f6ff"/>
      <path d="M72 446H1128M400 378v152M730 378v152" stroke="#ced4e5" stroke-width="2"/>
      ${labels(headers,423,26,'#51617c')}${labels(values,499,34,'#313b9c')}
      <text x="72" y="588" font-size="24" fill="#b8c8eb">tools.foviq.com</text>
    </g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile('public/share/'+id+'.png');
}
