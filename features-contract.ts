import * as sourcePreview from "./features/source-preview/contract.ts";
import * as contextMeter from "./features/context-meter/contract.ts";
import * as sendToThread from "./features/send-to-thread/contract.ts";
import * as modelSync from "./features/model-sync/contract.ts";
import * as automaticTitles from "./features/automatic-titles/contract.ts";

// Full schema v11. Use distinct versions for reduced wire schemas.
export const version = 11;
export const methods = {
  ...sourcePreview.methods,
  ...contextMeter.methods,
  ...sendToThread.methods,
  ...modelSync.methods,
  ...automaticTitles.methods,
};
export const read = [
  // One contribution per line for the removal matrix.
  ...sourcePreview.read,
  ...contextMeter.read,
] as const;
export const send = [
  // One contribution per line for the removal matrix.
  ...sendToThread.send,
] as const;
export const configure = [
  // One contribution per line for the removal matrix.
  ...modelSync.configure,
  ...automaticTitles.configure,
] as const;
