import type { Division, Lane, Tier } from "../constants";
import type { PublicUser, Schedule, ScheduleStatus, Team, VoteKind } from "../types";

/** 닉네임 중복 (대소문자 무시 유일 제약 위반) */
export class DuplicateNicknameError extends Error {
  constructor() {
    super("duplicate nickname");
  }
}

/** 그 칸에 이미 다른 사람이 있음 (schedules_slot_key 위반) */
export class SlotTakenError extends Error {
  constructor() {
    super("slot taken");
  }
}

export type AuthRow = {
  id: string;
  pin_hash: string;
  failed_pin_attempts: number;
  locked_until: string | null;
};

export type NewUser = {
  nickname: string;
  pin_hash: string;
  tier: Tier;
  tier_division: Division | null;
  preferred_lanes: Lane[];
  is_admin: boolean;
  must_change_pin: boolean;
};

export type UserPatch = {
  tier: Tier;
  tier_division: Division | null;
  preferred_lanes: Lane[];
  /** 관리자만 */
  nickname?: string;
  /** 관리자만 */
  is_admin?: boolean;
};

export type SettingsRow = {
  play_date: string;
  /** 관리자가 시간만 먼저 정했으면 null (방식 미정) */
  match_format: string | null;
  stake_amount: number | null;
  start_override: number | null;
  pc_bang: string | null;
  /** 코인 토스에서 이긴 팀 (진영 선택권) */
  coin_winner: Team | null;
  /** 블루 진영으로 가는 팀 */
  blue_side_team: Team | null;
  updated_at: string;
  updater_nickname: string | null;
};

export type VoteRow = { play_date: string; voter_id: string; kind: VoteKind; target_id: string };

export type ResultRow = { play_date: string; winner: Team };
export type PlayerRow = { play_date: string; user_id: string; team: Team };

export type CommentRow = {
  id: string;
  play_date: string;
  user_id: string | null;
  nickname: string | null;
  body: string;
  created_at: string;
};

/** 종료된 매치에서 한 멤버의 기록 */
export type RecordRow = { user_id: string; play_date: string; team: Team; winner: Team; stake_amount: number | null };

/** 응원하기 (개인 페이지 댓글) */
export type CheerRow = {
  id: string;
  target_id: string;
  author_id: string | null;
  nickname: string | null;
  body: string;
  is_anonymous: boolean;
  created_at: string;
};

export type TimePrefRow = { play_date: string; user_id: string; start_min: number; reason: string };

export type ScreenshotRow = {
  id: string;
  play_date: string;
  storage_path: string;
  uploader_id: string | null;
  uploader_nickname: string | null;
};

/**
 * 앱이 쓰는 DB 작업 전체. 실제 구현은 Neon(Postgres), 목업 모드는 메모리.
 * 권한 검사는 여기서 하지 않는다 (Server Action 책임).
 */
export interface Repo {
  // ── users ─────────────────────────────
  listUsers(): Promise<PublicUser[]>;
  findUser(id: string): Promise<PublicUser | null>;
  findAuth(id: string): Promise<AuthRow | null>;
  setLoginState(id: string, state: { failed_pin_attempts: number; locked_until: string | null }): Promise<void>;
  countUsers(): Promise<number>;
  /** @throws DuplicateNicknameError */
  createUser(input: NewUser): Promise<string>;
  /** @throws DuplicateNicknameError */
  updateUser(id: string, patch: UserPatch): Promise<void>;
  /** PIN 변경 + 잠금 해제. mustChange 면 다음 로그인 때 재설정 강제 */
  setPinHash(id: string, pinHash: string, mustChange: boolean): Promise<void>;
  /** 일정/투표는 cascade, 설정 수정자/스크린샷 업로더는 null */
  deleteUser(id: string): Promise<void>;

  // ── schedules ─────────────────────────
  listSchedules(range: { from?: string; to?: string }): Promise<Schedule[]>;
  /** 참여/불참. 불참이면 자리도 비우고, 참여면 기존 자리는 유지 */
  upsertSchedule(input: { user_id: string; play_date: string; status: ScheduleStatus }): Promise<void>;
  /** 티켓 칸에 들어가기 (참여 처리 포함, 다른 칸에 있었으면 이동). @throws SlotTakenError */
  takeSlot(input: { user_id: string; play_date: string; team: Team; lane: Lane }): Promise<void>;
  /** 자리 비우기 (참여는 유지 → 자리 미정) */
  clearSlot(userId: string, date: string): Promise<void>;
  deleteSchedule(userId: string, date: string): Promise<void>;
  participantIds(date: string): Promise<string[]>;

  // ── match settings ────────────────────
  listSettings(dates: string[]): Promise<SettingsRow[]>;
  upsertSettings(input: {
    play_date: string;
    match_format: string;
    stake_amount: number | null;
    pc_bang: string | null;
    updated_by: string;
  }): Promise<void>;
  /** 관리자 시작 시간 덮어쓰기 (null 이면 자동 확정으로 되돌림). 세팅 행이 없으면 만든다 */
  setStartOverride(date: string, startMin: number | null, updatedBy: string): Promise<void>;
  /** 코인 토스 결과 저장. 이미 토스했으면 바꾸지 않고 false (동시에 두 명이 눌러도 한 번만). 세팅 행이 없으면 만든다 */
  flipCoin(date: string, winner: Team, updatedBy: string): Promise<boolean>;
  /** 블루 진영 팀 저장. 토스 전이거나, overwrite 가 아닌데 이미 골랐으면 false */
  pickSide(date: string, blueSideTeam: Team, opts: { overwrite: boolean }): Promise<boolean>;
  /** 진영 초기화 (토스 결과까지 지움) */
  resetSide(date: string): Promise<void>;

  // ── time prefs (시작 시간 응답) ─────────
  listTimePrefs(dates: string[]): Promise<TimePrefRow[]>;
  upsertTimePref(input: TimePrefRow): Promise<void>;
  deleteTimePref(date: string, userId: string): Promise<void>;
  /** 그날의 응답/설정/결과/투표/댓글/스크린샷 전부 삭제. 삭제된 스크린샷 파일 경로를 돌려준다 */
  deleteMatch(date: string): Promise<string[]>;

  // ── results (종료) ────────────────────
  listResults(dates: string[]): Promise<ResultRow[]>;
  listPlayers(dates: string[]): Promise<PlayerRow[]>;
  /** 종료 처리: 결과 + 팀 배정을 한 번에 기록 */
  finishMatch(input: { play_date: string; winner: Team; finished_by: string; players: { user_id: string; team: Team }[] }): Promise<void>;
  /** 종료 취소: 결과/팀/투표 삭제 (댓글/스크린샷은 유지) */
  reopenMatch(date: string): Promise<void>;

  // ── votes ─────────────────────────────
  listVotes(dates: string[]): Promise<VoteRow[]>;
  upsertVote(input: VoteRow): Promise<void>;
  deleteVote(date: string, voterId: string, kind: VoteKind): Promise<void>;

  /** 종료된 매치 기록 (userId 를 주면 그 멤버만), 최근 날짜 먼저 */
  listRecords(userId?: string): Promise<RecordRow[]>;

  // ── comments ──────────────────────────
  listComments(dates: string[]): Promise<CommentRow[]>;
  insertComment(input: { play_date: string; user_id: string; body: string }): Promise<void>;
  findComment(id: string): Promise<CommentRow | null>;
  deleteComment(id: string): Promise<void>;

  // ── cheers (응원하기) ──────────────────
  listCheers(targetId: string): Promise<CheerRow[]>;
  insertCheer(input: { target_id: string; author_id: string; body: string; is_anonymous: boolean }): Promise<void>;
  findCheer(id: string): Promise<CheerRow | null>;
  deleteCheer(id: string): Promise<void>;

  // ── screenshots ───────────────────────
  listScreenshots(dates: string[]): Promise<ScreenshotRow[]>;
  countScreenshots(date: string): Promise<number>;
  insertScreenshot(input: { play_date: string; storage_path: string; uploader_id: string }): Promise<void>;
  findScreenshot(id: string): Promise<ScreenshotRow | null>;
  deleteScreenshot(id: string): Promise<void>;
}
