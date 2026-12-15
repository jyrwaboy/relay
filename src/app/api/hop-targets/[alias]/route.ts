import { removeTarget } from "@/src/features/hop/services/store";
import { handleErrors } from "@/src/shared/errors/handle-errors";

/** Route context for the alias path segment. */
type AliasContext = { params: Promise<{ alias: string }> };

/**
 * Removes a proxy target.
 *
 * Returns `200 { "removed": true }` when the alias existed and was deleted, and
 * `200 { "removed": false }` when it did not — deleting twice is not an error,
 * so teardown scripts can be repeated safely.
 */
export const DELETE = handleErrors<AliasContext>(async (_request, context) => {
  const { alias } = await context.params;
  return Response.json({ removed: await removeTarget(alias) }, { status: 200 });
});
