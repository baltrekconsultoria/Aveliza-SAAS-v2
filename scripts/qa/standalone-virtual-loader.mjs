// Mismo stub que vite.qa.config.ts cuando el experimento B3B está desactivado.
// Solo habilitado por el runner QA, nunca se importa en la aplicación.
import {registerHooks} from 'node:module';
if (process.env.QA_DISPATCH_EXPERIMENT === '1') throw Error('Este runner solo cubre el experimento desactivado');
registerHooks({resolve(specifier, context, nextResolve) {
 if (specifier === 'virtual:qa-dispatch-b3b' && context.parentURL?.endsWith('/src/qaDemo/WarehouseT2StandaloneQaApp.tsx'))
  return {url:'data:text/javascript,export%20function%20WarehouseT2B3BExperiment()%20%7B%20return%20null%3B%20%7D',shortCircuit:true};
 return nextResolve(specifier,context);
}});
