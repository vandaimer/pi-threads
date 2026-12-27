import type {RequireActiveMain,Resolve} from './worker.ts';
import {sendToThread} from './features/send-to-thread/worker.ts';

import {contextMeter} from './features/context-meter/worker.ts';

export function featureHandlers(requireActiveMain:RequireActiveMain,resolve:Resolve){
  return {
    ...contextMeter(resolve),
    ...sendToThread(requireActiveMain),
  };
}
