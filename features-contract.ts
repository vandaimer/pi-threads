import * as automaticTitles from './features/automatic-titles/contract.ts';
import * as sourcePreview from './features/source-preview/contract.ts';
import * as sendToThread from './features/send-to-thread/contract.ts';
import * as modelSync from './features/model-sync/contract.ts';

import * as contextMeter from './features/context-meter/contract.ts';

export const contextMethods={
  ...contextMeter.methods,
};
export const contextReads=[
  ...contextMeter.read,
] as const;

// Full schema v9; v8 omits dispatch only. Use distinct versions for other reduced builds.
export const version=9;
export const methods={
  ...sourcePreview.methods,
  ...sendToThread.methods,
  ...automaticTitles.methods,
};
export const send=[
  ...sendToThread.send,
] as const;
export const automaticConfigure=[
  ...automaticTitles.configure,
] as const;
export const modelMethods={
  ...modelSync.methods,
};
export const modelConfigure=[
  ...modelSync.configure,
] as const;
export const sourceReads=[
  ...sourcePreview.read,
] as const;
