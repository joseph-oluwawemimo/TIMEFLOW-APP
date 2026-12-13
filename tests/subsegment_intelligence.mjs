import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/services/programmeBudget.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { findProgrammeItem, findProgrammeParent, remainingChildBudget, validateProgrammeBudget } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const child = (id, seconds, children) => ({ id, name: id, plannedDuration: seconds, children });
const programme = [child('A', 1200, [child('A1', 480), child('A2', 480)])];
assert.equal(remainingChildBudget(programme[0]), 240, '8 + 8 minutes must leave 4 of a 20-minute parent');
assert.equal(findProgrammeItem(programme, 'A2')?.name, 'A2');
assert.equal(findProgrammeParent(programme, 'A2')?.name, 'A');
validateProgrammeBudget(programme);

const over = [child('A', 1200, [child('A1', 480), child('A2', 480), child('A3', 420)])];
assert.throws(() => validateProgrammeBudget(over), /“A” is over its allowance by 180 seconds/, '7 extra minutes must be refused when only 4 remain');
assert.equal(over[0].children[2].plannedDuration, 420, 'validation must not silently shorten the entered value');
validateProgrammeBudget([child('A', 1200, [child('A1', 480), child('A2', 480), child('A3', 240)])]);

const nested = [child('A', 1200, [child('A1', 480, [child('A1a', 300)]), child('A2', 480)])];
assert.equal(findProgrammeParent(nested, 'A1a')?.name, 'A1', 'nested additions must inspect their immediate parent');
assert.equal(findProgrammeItem(nested, 'A1')?.name, 'A1');
assert.equal(remainingChildBudget(findProgrammeItem(nested, 'A1')), 180);
assert.throws(() => validateProgrammeBudget([child('A', 1200, [child('A1', 480, [child('A1a', 300), child('A1b', 240)]), child('A2', 480)])]), /“A1” is over its allowance by 60 seconds/);

console.log('✓ Real programme budget validation rejects over-allocation without mutation and finds nested parents.');
