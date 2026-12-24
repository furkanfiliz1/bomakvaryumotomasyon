const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
const fs = require('node:fs');
const exportsObject = {};
const period = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/utils/reportPeriod.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:period});
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/pages/Reports/utils/reportCalculations.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:exportsObject,require:()=>period});
const date = { toDate: () => new Date(2026, 0, 15) };
const sale = (quantity, gift=0) => ({date,total:quantity*150,items:[{quantity,soldQuantity:quantity,gift,unitCost:100}]});
const purchase = {date,totalCostWithShipping:10000};
test('all inventory sold gives 3000 profit, purchase is not charged twice',()=>{
 const result=exportsObject.calculateProfitLossReport([sale(100)],[purchase],[{date,amount:2000}],2026)[0]; assert.equal(result.netProfit,3000);
});
test('partial sale charges only sold units and gifts',()=>{
 const result=exportsObject.calculateProfitLossReport([sale(50,2)],[purchase],[],2026)[0]; assert.equal(result.totalCost,5200);assert.equal(result.netProfit,2300);
});
test('unsold purchases are not a period loss',()=>{
 assert.equal(exportsObject.calculateProfitLossReport([],[purchase],[],2026)[0].netProfit,0);
});
