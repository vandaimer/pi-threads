import type {RequireActiveMain,Resolve} from './worker.ts';
import {contextMeter} from './features/context-meter/worker.ts';
import {automaticTitles,titleExtension} from './features/automatic-titles/worker.ts';
import {sourcePreview} from './features/source-preview/worker.ts';
import {sendToThread} from './features/send-to-thread/worker.ts';
import {modelSync} from './features/model-sync/worker.ts';

export const featureExtensions=[
  titleExtension,
] as const;

export function featureHandlers(requireActiveMain:RequireActiveMain,resolve:Resolve){
  return {
    ...contextMeter(resolve),
    ...modelSync(resolve),
    ...sourcePreview(resolve),
    ...automaticTitles(resolve),
    ...sendToThread(requireActiveMain),
  };
}
