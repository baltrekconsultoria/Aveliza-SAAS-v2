// Exercises only terminalInput; no runProfile invocation or transport exists here.
import assert from 'node:assert/strict';
import {terminalInput} from '../ops/net09F5cProfile.mjs';
const input=terminalInput();
try {
  assert.equal(await input.ask('SYNTHETIC_HIDDEN: '),'test-only');
  assert.equal(await input.ask('SYNTHETIC_VISIBLE: ',true),'test');
  await assert.rejects(input.ask('SYNTHETIC_CANCEL: '),/F5C_CANCELADO/);
  console.log('D32B1_TERMINAL_INPUT_PASS');
} finally { input.close(); }
