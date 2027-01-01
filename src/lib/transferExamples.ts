import { strToU8, zipSync } from 'fflate';

export const examples = {
  lookup: {
    names: ['orders.csv','products.csv'],
    csv: ['SKU,Store,Units\n001,East,2\n002,West,4\n003,East,1\n001,West,3',
      'SKU,Store,Price\n001,East,12\n001,West,14\n002,West,18'],
    instructions: 'Match SKU to SKU and add Price. Two rows have multiple matches and one has no match. Add Store to Store as the second key to resolve both 001 rows.',
    expected: 'SKU,Store,Units,Price\n001,East,2,\n002,West,4,18\n003,East,1,\n001,West,3,',
  },
  mapper: {
    names: ['contacts.csv','template.csv'],
    csv: ['Name,Email,Source\nJay,jay@example.com,Expo\nKim,,Web\nAlex,alex@example.com,Web',
      'Email,Full name,Stage'],
    instructions: 'Mark Email required. Map Name to Full name. Set Stage to a fixed value of Lead. Source row 2 needs review because its email is blank.',
    expected: 'Email,Full name,Stage\njay@example.com,Jay,Lead\nalex@example.com,Alex,Lead',
  },
};

export function examplePack(mode: keyof typeof examples) {
  const {names,csv,instructions,expected} = examples[mode];
  const archive = zipSync({
    [names[0]]:strToU8(csv[0]), [names[1]]:strToU8(csv[1]),
    'README.txt':strToU8(instructions), 'expected.csv':strToU8(expected.replaceAll('\n','\r\n')+'\r\n'),
  });
  return new Blob([archive.slice().buffer as ArrayBuffer],{type:'application/zip'});
}
