import type { BeforeSubmit } from "../../features-web.tsx";

export const syncBeforeSubmit: BeforeSubmit = async (configure, target, ctx) => {
  await configure.sync(target, ctx);
};
