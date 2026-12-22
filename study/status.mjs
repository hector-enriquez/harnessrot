/** Why a run ended. A run cut by a limit counts as not passed, but it is never reported as a test failure. */
export function statusOf(agent, testsPass) {
  const res = agent.result, subtype = res?.subtype ?? "";
  if (agent.timedOut) return "time_cap";
  if (subtype === "error_max_budget_usd") return "budget_cap";
  if (subtype === "error_max_turns") return "turn_cap";
  if (!res || res.is_error || subtype !== "success") return "infra_error";
  return testsPass ? "pass" : "test_fail";
}
export const CAPS = ["budget_cap", "turn_cap", "time_cap"];
