"use client";

import { useState, useTransition } from "react";
import { Coins, RotateCcw } from "lucide-react";
import { flipCoin, pickSide, resetSide } from "@/app/actions/side";
import { TEAM_LABEL } from "@/lib/constants";
import type { ActionResult, MatchSide, Participant, Team } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { TEAM_STYLE } from "./team-style";

const SIDE_LABEL: Record<Team, string> = { blue: "블루", red: "레드" };
/** 진영 색 (팀 색 1팀 하늘/2팀 장미와 헷갈리지 않게 진한 파랑/빨강) */
const SIDE_STYLE: Record<Team, string> = {
  blue: "border-blue-500 bg-blue-500/15 text-blue-400",
  red: "border-red-500 bg-red-500/15 text-red-400",
};
const other = (team: Team): Team => (team === "blue" ? "red" : "blue");

/**
 * 진영 선택: 10칸이 다 차면 코인 토스 → 이긴 팀이 블루/레드 진영을 고른다.
 * - 코인 토스: 자리에 앉은 사람 또는 관리자 (한 번만)
 * - 진영 고르기: 토스에서 이긴 팀 멤버 또는 관리자 (한 번 고르면 끝, 관리자는 다시 정하기 가능)
 * - 자리가 바뀌어도 정한 진영은 그대로 유지된다
 * - locked(종료됨 / 지난 날짜의 일반 멤버): 보기만
 */
export function SideSection({
  date,
  side,
  participants,
  full,
  me,
  locked,
}: {
  date: string;
  side: MatchSide;
  participants: Participant[];
  full: boolean;
  me: { id: string; isAdmin: boolean };
  locked: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { coinWinner, blueSideTeam } = side;

  // 잠긴 매치(종료 등)는 정한 진영이 있을 때만 보기. 10칸이 다 차기 전이고 토스도 안 했으면 숨김
  if (locked && !blueSideTeam) return null;
  if (!coinWinner && !full) return null;

  const myTeam = participants.find((p) => p.userId === me.id && p.lane)?.team ?? null;
  const canFlip = !locked && full && (me.isAdmin || myTeam !== null);
  const canPick = !locked && coinWinner !== null && (me.isAdmin || myTeam === coinWinner);

  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) setError(result.error);
    });

  const onReset = () => {
    if (!confirm("진영을 다시 정할까요? 코인 토스부터 다시 해요.")) return;
    run(() => resetSide(date));
  };

  return (
    <section className={cn("mt-3 flex flex-col gap-3 rounded-xl bg-card p-4", pending && "opacity-60")}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-bold">
          <Coins className="size-5 text-primary" />
          진영
        </h3>
        {me.isAdmin && !locked && coinWinner && (
          <button
            type="button"
            onClick={onReset}
            disabled={pending}
            className="flex h-9 items-center gap-1 px-1 text-sm text-muted-foreground"
          >
            <RotateCcw className="size-4" />
            다시 정하기
          </button>
        )}
      </div>

      {blueSideTeam ? (
        // 정해짐: 1팀 블루 진영 · 2팀 레드 진영
        <>
          <div className="grid grid-cols-2 gap-2">
            {(["blue", "red"] as Team[]).map((team) => {
              const teamSide = team === blueSideTeam ? "blue" : "red";
              return (
                <div
                  key={team}
                  className={cn("flex flex-col items-center gap-0.5 rounded-lg border-2 py-3", SIDE_STYLE[teamSide])}
                >
                  <span className={cn("text-sm font-bold", TEAM_STYLE[team].text)}>{TEAM_LABEL[team]}</span>
                  <span className="text-lg font-extrabold">{SIDE_LABEL[teamSide]} 진영</span>
                </div>
              );
            })}
          </div>
          {coinWinner && (
            <p className="text-xs text-muted-foreground">
              코인 토스 {TEAM_LABEL[coinWinner]} 승 → {SIDE_LABEL[coinWinner === blueSideTeam ? "blue" : "red"]} 선택
            </p>
          )}
          {/* 관리자: 토스 다시 안 하고 진영만 바꾸기 */}
          {me.isAdmin && !locked && (
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => run(() => pickSide({ date, side: coinWinner === blueSideTeam ? "red" : "blue" }))}
            >
              진영 맞바꾸기
            </Button>
          )}
        </>
      ) : coinWinner ? (
        // 토스 끝, 이긴 팀이 고르는 중
        <>
          <p className="text-base font-bold">
            코인 토스 결과 <span className={TEAM_STYLE[coinWinner].text}>{TEAM_LABEL[coinWinner]}</span> 승리!
          </p>
          {canPick ? (
            <>
              <p className="text-sm text-muted-foreground">
                {me.isAdmin && myTeam !== coinWinner ? `${TEAM_LABEL[coinWinner]}이 갈 진영을 골라 주세요` : "우리 팀이 갈 진영을 골라 주세요"}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(["blue", "red"] as Team[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => pickSide({ date, side: s }))}
                    className={cn("h-14 rounded-lg border-2 text-lg font-extrabold", SIDE_STYLE[s])}
                  >
                    {SIDE_LABEL[s]} 진영
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {TEAM_LABEL[other(coinWinner)]}은 남은 진영으로 가요. 한 번 고르면 바꿀 수 없어요.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{TEAM_LABEL[coinWinner]}이 진영을 고르는 중이에요</p>
          )}
        </>
      ) : (
        // 토스 전
        <>
          <p className="text-sm text-muted-foreground">팀이 다 짜졌어요. 코인 토스에서 이긴 팀이 블루/레드 진영을 골라요.</p>
          {canFlip ? (
            <Button disabled={pending} onClick={() => run(() => flipCoin(date))}>
              <Coins className="size-5" />
              {pending ? "던지는 중" : "코인 토스"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">자리에 들어간 사람이 코인 토스를 할 수 있어요</p>
          )}
        </>
      )}

      {error && <p className="text-sm font-semibold text-destructive">{error}</p>}
    </section>
  );
}
