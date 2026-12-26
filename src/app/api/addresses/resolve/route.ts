import { ensureApplication } from "@/composition/bootstrap";
import { enforceRateLimit } from "@/composition/http/enforceRateLimit";
import { handleRouteError } from "@/composition/http/handleRouteError";
import { payloadTooLarge, readCappedJson } from "@/composition/http/readJsonBody";

export const dynamic = "force-dynamic";

type ResolveBody = {
  id?: unknown;
  label?: unknown;
};

export async function POST(request: Request) {
  try {
    // Before reading the body: an address over its limit costs no parsing.
    await enforceRateLimit(request, "resolve");
    const read = await readCappedJson(request);
    if (!read.ok && read.reason === "too_large") {
      return payloadTooLarge();
    }
    const body = (read.ok && read.value && typeof read.value === "object"
      ? read.value
      : {}) as ResolveBody;
    const dto = await ensureApplication().resolveAddressUseCase.execute({
      id: typeof body.id === "string" ? body.id : "",
      label: typeof body.label === "string" ? body.label : "",
    });
    return Response.json(dto);
  } catch (error) {
    return handleRouteError(error, {
      scope: "geocoding",
      event: "resolve_unavailable",
    });
  }
}
