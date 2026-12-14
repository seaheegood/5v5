"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { MATCH_FULL } from "@/lib/constants";
import { isValidDate, todayKST } from "@/lib/date";
import { repo } from "@/lib/repo";
import type { ActionResult, Team } from "@/lib/types";

const isTeam = (v: unknown): v is Team => v === "blue" || v === "red";
const otherTeam = (team: Team): Team => (team === "blue" ? "red" : "blue");

/** 진영을 바꿀 수 있는지: 날짜, 지난 날짜(관리자만), 종료된 매치. 통과하면 그날 자리에 앉은 사람 목록 */
async function check(date: unknown, isAdmin: boolean): Promise<{ error: string } | { seated: { user_id: string; team: Team }[] }> {
  if (!isValidDate(date)) return { error: "날짜가 올바르지 않아요." };
  if (date < todayKST() && !isAdmin) return { error: "지난 매치는 관리자만 바꿀 수 있어요." };
  if ((await repo.listResults([date])).length > 0) return { error: "종료된 매치예요." };
  const seated = (await repo.listSchedules({ from: date, to: date }))
    .filter((s) => s.status === "join" && s.team && s.lane)
    .map((s) => ({ user_id: s.user_id, team: s.team! }));
  return { seated };
}

/** 코인 토스: 10칸이 다 찬 뒤, 자리에 앉은 사람 또는 관리자가 한 번 던진다. 이긴 팀이 진영을 고른다 */
export async function flipCoin(date: string): Promise<ActionResult> {
  const me = await requireUser();
  const result = await check(date, me.is_admin);
  if ("error" in result) return { ok: false, error: result.error };
  if (result.seated.length < MATCH_FULL) return { ok: false, error: "10칸이 다 차야 코인 토스를 할 수 있어요." };
  if (!me.is_admin && !result.seated.some((s) => s.user_id === me.id)) {
    return { ok: false, error: "자리에 들어간 사람만 코인 토스를 할 수 있어요." };
  }

  const winner: Team = randomInt(2) === 0 ? "blue" : "red";
  if (!(await repo.flipCoin(date, winner, me.id))) return { ok: false, error: "이미 코인 토스를 했어요." };

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * 진영 고르기: 코인 토스에서 이긴 팀 멤버가 자기 팀이 갈 진영(블루/레드)을 고른다. 한 번 고르면 끝.
 * 관리자는 언제든(종료 전까지) 다시 고를 수 있다.
 */
export async function pickSide(input: { date: string; side: Team }): Promise<ActionResult> {
  const me = await requireUser();
  if (!isTeam(input.side)) return { ok: false, error: "진영을 골라 주세요." };
  const result = await check(input.date, me.is_admin);
  if ("error" in result) return { ok: false, error: result.error };

  const coinWinner = (await repo.listSettings([input.date]))[0]?.coin_winner ?? null;
  if (!coinWinner) return { ok: false, error: "코인 토스를 먼저 해 주세요." };
  const myTeam = result.seated.find((s) => s.user_id === me.id)?.team;
  if (!me.is_admin && myTeam !== coinWinner) return { ok: false, error: "코인 토스에서 이긴 팀만 진영을 고를 수 있어요." };

  // side 는 이긴 팀이 갈 진영. 저장은 '블루 진영으로 가는 팀' 으로 한다
  const blueSideTeam = input.side === "blue" ? coinWinner : otherTeam(coinWinner);
  if (!(await repo.pickSide(input.date, blueSideTeam, { overwrite: me.is_admin }))) {
    return { ok: false, error: "이미 진영을 골랐어요." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/** 관리자: 진영 다시 정하기 (코인 토스부터 다시) */
export async function resetSide(date: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!me.is_admin) return { ok: false, error: "관리자만 다시 정할 수 있어요." };
  const result = await check(date, true);
  if ("error" in result) return { ok: false, error: result.error };

  await repo.resetSide(date);
  revalidatePath("/", "layout");
  return { ok: true };
}
