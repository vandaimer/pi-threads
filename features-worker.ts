import type {RequireActiveMain,Resolve} from './worker.ts';
import {contextMeter} from './features/context-meter/worker.ts';
import {automaticTitles,titleExtension} from './features/automatic-titles/worker.ts';
import {sendToThread} from './features/send-to-thread/worker.ts';

export const featureExtensions=[
  titleExtension,
] as const;

export function featureHandlers(requireActiveMain:RequireActiveMain,resolve:Resolve){
  return {
    ...contextMeter(resolve),
    ...automaticTitles(resolve),
    ...sendToThread(requireActiveMain),
  };
}
