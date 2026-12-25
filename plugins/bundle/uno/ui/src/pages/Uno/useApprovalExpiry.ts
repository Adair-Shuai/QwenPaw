import { useEffect, useReducer } from "react";
import type { UnoEvidence } from "../../api/modules/uno";
import { serverTime, type BriefClock } from "./useUno";
import { timestamp, type Say } from "./text";

const HOUR = 3600;

/** Wake only when the available actions change. Older servers omit expiry. */
export function useApprovalExpiry(
  item: UnoEvidence | undefined,
  clock: BriefClock | undefined,
  say: Say,
) {
  const expiry = item?.kind === "approval" ? item.expires_at : null;
  const time = typeof expiry === "number" ? timestamp(expiry, say) : "";
  const date = time && typeof expiry === "number" ? expiry : undefined;
  const remaining = date === undefined ? Infinity : date - serverTime(clock);
  const expired = remaining <= 0;
  const canSnooze = remaining > HOUR;
  const next =
    date === undefined || expired ? undefined : canSnooze ? date - HOUR : date;
  const [, refresh] = useReducer((v: number) => v + 1, 0);
  useEffect(() => {
    if (next === undefined) return;
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      const ms = Math.ceil((next - serverTime(clock)) * 1000);
      if (ms <= 0) refresh();
      else timer = window.setTimeout(check, Math.min(ms, 2_147_483_647));
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [next, clock]);
  const label = !time
    ? ""
    : expired
    ? say(time + " 已到期，请复查", "Expired " + time + ". Recheck status.")
    : say(time + " 到期", "Expires " + time);
  return { label, expired, canSnooze };
}
