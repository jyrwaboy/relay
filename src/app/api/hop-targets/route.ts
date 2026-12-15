import { listTargets, setTarget } from "@/src/features/hop/services/store";
import { HopTargetSchema } from "@/src/features/hop/validators";
import { handleErrors } from "@/src/shared/errors/handle-errors";
import { withValidation } from "@/src/shared/utils/with-validation/with-validation";

/**
 * Lists every registered proxy target.
 *
 * Returns a `200` JSON array of `{ alias, baseUrl }`, including targets
 * persisted by a previous server session.
 */
export const GET = handleErrors(async () =>
  Response.json(await listTargets(), { status: 200 }),
);

/**
 * Registers or replaces a proxy target.
 *
 * Body: `{ "alias": "mock", "baseUrl": "https://mock.example.com" }`. The
 * alias must be 1–64 alphanumeric/`_`/`-` characters; the base URL must be an
 * absolute `http(s)` URL with no query or hash. Malformed JSON or an invalid
 * body returns `400`. Re-registering an alias overwrites its destination.
 * Returns `200` with the stored target.
 */
export const POST = withValidation(
  { body: HopTargetSchema },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async (_request, _ctx: any, { body }) => {
    await setTarget(body!.alias, body!.baseUrl);
    return Response.json(body, { status: 200 });
  },
);
