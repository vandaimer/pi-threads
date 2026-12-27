import type {BeforeSubmit} from '../../features-web.tsx';

export const syncBeforeSubmit:BeforeSubmit=(configure,target,ctx)=>configure.sync(target,ctx);
