import type { WarehouseT2ReceptionContextSource } from './types';
export function createStandaloneQaContextSource():WarehouseT2ReceptionContextSource { return { async listAvailableContexts(){return []}, async getContext(){throw new Error('Sin contextos operativos en QA')} }; }
