import { validateDeployment } from "./lib/config.mjs";
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") validateDeployment(process.env);
}
