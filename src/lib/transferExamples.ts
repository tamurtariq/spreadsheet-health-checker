import { strToU8, zipSync } from 'fflate';

export const examples = {
  template: {
    names:['weekly-export.csv','template.csv'],
    csv:['Region,ID,Owner\nWest,001,Jo\nEast,002,Sam\nNorth,002,Kim\nSouth,003,\nWest,004,Ari','ID,Owner,Region'],
    instructions:'Require Owner and choose ID as unique. Both copies of 002 and the blank owner on 003 need review. The passing rows follow template order.',
    expected:'ID,Owner,Region\n001,Jo,West\n004,Ari,West',
  },
  picklist: {
    names:['deals.csv','options.csv'],
    csv:['Deal,Stage\n001,Won\n002,Open\n003,Pending\n004,','Option,Alias\nClosed won,Won\nOpen,Active'],
    instructions:'Select Stage, Option and Alias. Leave empty cells disallowed. Won becomes Closed won. Pending and the empty stage need review.',
    expected:'Deal,Stage\n001,Closed won\n002,Open',
  },
  foreign: {
    names:['deals.csv','companies.csv'],
    csv:['Deal,Company ID\nA,001\nB,003\nC,001\nD,002','ID,Company\n001,Pine\n002,Oak\n002,Elm\n004,Ash'],
    instructions:'Choose Company ID in deals and ID in companies. A and C share a valid company. B has no parent. D has two possible parents.',
    expected:'Deal,Company ID\nA,001\nC,001',
  },
  remap: {
    names:['deals.csv','map.csv','companies.csv'],
    csv:['Deal,Company ID\nA,001\nB,002\nC,003\nD,004','Old ID,New ID\n001,81\n002,82\n003,83','ID,Company\n81,Pine\n83,Elm'],
    instructions:'Choose Company ID, Old ID, New ID and ID. A and C have verified replacements. Company 82 is missing and 004 has no mapping.',
    expected:'Deal,Company ID\nA,81\nC,83',
  },
  update: {
    names:['updates.csv','master.csv'],
    csv:['ID,Region,Owner\n002,West,\n001,North,Ali\n004,East,Lee',
      'ID,Name,Owner,Region\n001,Jay,Ali,East\n002,Kim,Jo,South\n003,Sam,Mia,North'],
    instructions:'Match by ID and select Owner and Region. Keep Jo when the new owner is blank. ID 004 needs review.',
    expected:'ID,Name,Owner,Region\n001,Jay,Ali,North\n002,Kim,Jo,West\n003,Sam,Mia,North',
  },
  rollback: {
    names:['before.csv','after.csv','current.csv'],
    csv:['ID,Owner,Region\n001,Ali,East\n002,Jo,South\n003,Mia,North',
      'ID,Owner,Region\n003,Mia,West\n001,Ali,North\n002,Lee,West',
      'ID,Owner,Region\n001,Tess,North\n002,Max,West\n003,Mia,West'],
    instructions:'Match by ID and select Owner and Region. Restore 001 and 003. The later owner change for 002 holds that entire row for review.',
    expected:'ID,Owner,Region\n001,Tess,East\n002,Max,West\n003,Mia,North',
  },
  merge: {
    names:['contacts.csv'],
    csv:['ID,Name,City,Team\n001,Alex,,Blue\n002,Jo,Lyon,Red\n001,,Leeds,Blue\n002,Jo,Paris,Red\n003,Kim,York,Green\n,Sam,Rome,Blue'],
    instructions:'Merge by ID. Records 1 and 3 combine. Review records 2 and 4 for different cities and record 6 for a missing ID.',
    expected:'ID,Name,City,Team\n001,Alex,Leeds,Blue\n003,Kim,York,Green',
  },
  subtract: {
    names:['contacts.csv','opt-outs.csv'],
    csv:['Email,Name\nJo@example.com,Jo\nlee@example.com,Lee\n,Sam\nJO@example.com,Jo\nkim@example.com,Kim',
      'Email address\n jo@example.com \njo@example.com'],
    instructions:'Match Email to Email address with case and outer spaces ignored. Both Jo rows are excluded. Sam needs review.',
    expected:'Email,Name\nlee@example.com,Lee\nkim@example.com,Kim',
  },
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
    ...Object.fromEntries(names.map((name,i)=>[name,strToU8(csv[i])])),
    'README.txt':strToU8(instructions), 'expected.csv':strToU8(expected.replaceAll('\n','\r\n')+'\r\n'),
  });
  return new Blob([archive.slice().buffer as ArrayBuffer],{type:'application/zip'});
}
