import { ensureApplication } from "@/composition/bootstrap";
import { createReadiness } from "./readiness";

export const dynamic = "force-dynamic";

const readiness = createReadiness({
  warmUp: async () =>
    (await ensureApplication().healthCheckUseCase.execute()).status === "ok",
});

export function GET() {
  return readiness();
}
