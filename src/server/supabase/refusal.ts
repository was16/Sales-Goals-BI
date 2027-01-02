/**
 * The database answers a refusal with 403 and this header, and not with an error, which would undo
 * its record. The body is the one of an answer without rows, so here it becomes an error again.
 */
const HEADER = "x-refusal";

/** The `fetch` of the clients of Supabase. A refusal gives the same `error.code` as an exception. */
export const fetchWithRefusals: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  const code = response.headers.get(HEADER);
  if (!code) return response;
  // Nobody reads it, and the connection waits for it.
  await response.body?.cancel();
  return Response.json(
    { code, message: "refused", details: null, hint: null },
    { status: response.status },
  );
};
