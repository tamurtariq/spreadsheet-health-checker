import { batchOutput, maxInput, parseBatch, type Options, type Sheet } from './batchCsv';

import { transferCsv, type Plan } from './transferCsv';

import { cleanLists, type ListPlan } from './cleanLists';

import { recordChanges, type ChangePlan } from './recordChanges';

import { checkReferences, type ReferencePlan } from './references';

import { checkImport, readRules, ruleLimit, type RulePlan, type Template } from './importRules';

let sheets: Sheet[] = [];
self.onmessage = async ({ data }: MessageEvent<{ files?: File[]; template?: boolean; savedRules?:boolean; rules?:RulePlan; references?: ReferencePlan; changes?: ChangePlan; list?: ListPlan; plan?: Plan; options?: Options; clear?: boolean }>) => {
  if (data.clear) { sheets = []; return; }
  try {
    if (data.files) {
      sheets = [];
      const files = data.files;
      if (files.length > 20 || files.reduce((n,f)=>n+f.size,0) > maxInput) throw Error('Choose up to 20 CSV files totaling at most 50 MiB.');
      let saved:Template|undefined;
      const budget = { rows:0, cells:0 };
      for (const file of files) {
        if (data.savedRules && sheets.length===1 && /\.json$/i.test(file.name)) {
          if (file.size>ruleLimit) throw Error('Choose a rules file under 256 KiB.');
          try {
            const {headers,rules}=readRules(await file.text());
            saved=rules;
            sheets.push({name:file.name,headers,rows:[]});
          } catch { throw Error('Choose a valid FOVIQ template rules file (version 1).'); }
          continue;
        }
        if (!/\.csv$/i.test(file.name)) throw Error('Choose files ending in .csv.');
        self.postMessage({ status:'Reading file ' + (sheets.length+1) + ' of ' + files.length });
        try {
          const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
          sheets.push(parseBatch(file.name,text,budget,data.template && sheets.length === 1));
        } catch (error) {
          throw Error(file.name + ' — ' + (error instanceof TypeError ? 'Save as UTF-8 CSV.' : error instanceof Error ? error.message : 'Could not read CSV.'));
        }
      }
      self.postMessage({ saved, files:sheets.map(({ name,headers,rows })=>({name,headers,count:rows.length})) });
    } else if (data.rules) {
      const result=checkImport(sheets,data.rules,ratio=>self.postMessage({status:'Validating rows · '+Math.round(100*ratio)+'%'}));
      self.postMessage({result});
    } else if (data.references) {
      const result = checkReferences(sheets,data.references,ratio=>self.postMessage({status:'Checking links · '+Math.round(100*ratio)+'%'}));
      self.postMessage({ result });
    } else if (data.changes) {
      const result = recordChanges(sheets,data.changes,ratio=>self.postMessage({status:'Comparing records · '+Math.round(100*ratio)+'%'}));
      self.postMessage({ result });
    } else if (data.list) {
      const result = cleanLists(sheets,data.list,ratio=>self.postMessage({status:'Checking rows · ' + Math.round(ratio*100) + '%'}));
      self.postMessage({ result });
    } else if (data.plan) {
      const result = transferCsv(sheets,data.plan,ratio=>self.postMessage({status:'Preparing export · ' + Math.round(ratio*100) + '%'}));
      self.postMessage({ result });
    } else if (data.options) {
      const result = batchOutput(sheets,data.options,ratio=>self.postMessage({status:'Preparing files · ' + Math.round(ratio*100) + '%'}));
      self.postMessage({ result });
    }
  } catch (e) {
    if (data.files) sheets = [];
    self.postMessage({ error:e instanceof Error ? e.message : 'Check the file format and try again.' });
  }
};
self.postMessage({ready:true});
