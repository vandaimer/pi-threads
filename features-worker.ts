import type { RequireActiveMain, Resolve } from "./worker.ts";
import { sourcePreview } from "./features/source-preview/worker.ts";
import { contextMeter } from "./features/context-meter/worker.ts";
import { sendToThread } from "./features/send-to-thread/worker.ts";
import { modelSync } from "./features/model-sync/worker.ts";
import { automaticTitles, titleExtension } from "./features/automatic-titles/worker.ts";

export const featureExtensions = [
  // One contribution per line for the removal matrix.
  titleExtension,
] as const;

export function featureHandlers(requireActiveMain: RequireActiveMain, resolve: Resolve) {
  return {
    ...sourcePreview(resolve),
    ...contextMeter(resolve),
    ...sendToThread(requireActiveMain),
    ...modelSync(resolve),
    ...automaticTitles(resolve),
  };
}
