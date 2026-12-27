import * as sendToThread from './features/send-to-thread/contract.ts';

import * as contextMeter from './features/context-meter/contract.ts';

export const contextMethods={
  ...contextMeter.methods,
};
export const contextReads=[
  ...contextMeter.read,
] as const;

// Version the complete wire schema: core alone is v8, core + dispatch is v9.
export const version=9;
export const methods={
  ...sendToThread.methods,
};
export const send=[
  ...sendToThread.send,
] as const;
