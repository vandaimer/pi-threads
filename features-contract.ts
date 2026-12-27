import * as sendToThread from './features/send-to-thread/contract.ts';

// Version the complete wire schema: core alone is v8, core + dispatch is v9.
export const version=9;
export const methods={
  ...sendToThread.methods,
};
export const send=[
  ...sendToThread.send,
] as const;
