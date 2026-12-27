import type {RequireActiveMain} from './worker.ts';
import {sendToThread} from './features/send-to-thread/worker.ts';

export function featureHandlers(requireActiveMain:RequireActiveMain){
  return {
    ...sendToThread(requireActiveMain),
  };
}
