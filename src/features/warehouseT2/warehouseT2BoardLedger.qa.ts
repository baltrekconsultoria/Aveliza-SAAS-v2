import { strict as assert } from 'node:assert';
import { assignBoardPending, assignBoardQuantity, BOARD_LINE_ID, BOARD_PROJECTION_ID, boardTruckLoad, createBoardLedger } from './warehouseT2BoardLedger';
import { availableQuantity } from './warehouseT2PartialDispatchModel';

const entry = (id: string, orderId: string, truckId: string, quantity: number, lineId = BOARD_LINE_ID) => ({ id, projectionId: BOARD_PROJECTION_ID, orderId, lineId, truckId, dimension: 'total' as const, unit: 'aves', quantity });
let state = createBoardLedger();
const line = state.lines[0];
state = assignBoardQuantity(state, entry('one', line.orderId, 'mock-t2-01', 32));
assert.equal(availableQuantity(state, line, 'total'), 64);
assert.equal(boardTruckLoad(state, 'mock-t2-01'), 4);
const unchanged = state;
assert.equal(assignBoardQuantity(state, entry('two', 'mock-order-002', 'mock-t2-01', 170)), unchanged);
assert.equal(assignBoardQuantity(state, entry('one', line.orderId, 'mock-t2-01', 1)), unchanged);
assert.equal(assignBoardQuantity(state, entry('missing-density', 'mock-order-003', 'mock-t2-01', 1)), unchanged);
assert.equal(assignBoardQuantity(state, { ...entry('wrong-unit', line.orderId, 'mock-t2-01', 1), unit: 'jabas' }), unchanged);
state = assignBoardPending(state, entry('remaining', line.orderId, 'mock-t2-02', 0));
assert.equal(availableQuantity(state, line, 'total'), 0);
assert.equal(boardTruckLoad(state, 'mock-t2-02'), 8);
assert.equal(assignBoardPending(state, entry('duplicate', line.orderId, 'mock-t2-03', 0)), state);
for (const [truck, order, amount] of [['mock-t2-01','mock-order-004',84], ['mock-t2-02','mock-order-005',88], ['mock-t2-03','mock-order-004',84]] as const) {
  const fresh = createBoardLedger();
  assert.notEqual(assignBoardQuantity(fresh, entry(truck, order, truck, amount)), fresh);
}
for (const [truck, secondQuantity] of [['mock-t2-01',80], ['mock-t2-02',90], ['mock-t2-03',60]] as const) {
  let atCapacity = createBoardLedger();
  atCapacity = assignBoardQuantity(atCapacity, entry(`${truck}-first`, 'mock-order-001', truck, 96));
  atCapacity = assignBoardQuantity(atCapacity, entry(`${truck}-second`, 'mock-order-002', truck, 40));
  atCapacity = assignBoardQuantity(atCapacity, entry(`${truck}-second-b`, 'mock-order-002', truck, secondQuantity - 40, 'supplier-b-birds'));
  if (truck === 'mock-t2-02') atCapacity = assignBoardQuantity(atCapacity, entry(`${truck}-third`, 'mock-order-004', truck, 21));
  const expected = truck === 'mock-t2-01' ? 20 : truck === 'mock-t2-02' ? 24 : 18;
  assert.equal(boardTruckLoad(atCapacity, truck), expected);
  assert.equal(assignBoardQuantity(atCapacity, entry(`${truck}-overflow`, 'mock-order-005', truck, 1)), atCapacity);
}
console.log('Board ledger adapter QA PASS');
