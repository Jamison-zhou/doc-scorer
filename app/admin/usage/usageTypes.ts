export interface UsageTokenAggregate {
  _sum: {
    tokens_input: number | bigint | null;
    tokens_output: number | bigint | null;
  };
  _count: {
    _all: number;
  };
}

export interface UsageStageAggregate extends UsageTokenAggregate {
  stage: string;
}

export interface UsageDailyTokenPoint {
  day: string;
  tIn: number;
  tOut: number;
}

export interface UsageDailyTokenRow {
  day: string;
  t_in: bigint;
  t_out: bigint;
}

export interface UsageUserRunCount {
  user_id: string;
  cnt: bigint;
}

export interface UsageBuckets {
  bucket0: number;
  bucket1to5: number;
  bucket5plus: number;
}

export interface UsageStats extends UsageBuckets {
  total30: UsageTokenAggregate;
  byStage: UsageStageAggregate[];
  totalUsers: number;
  activeUsers: number;
  avgRuns: number;
  avgTokens: number;
  dailyTokens: UsageDailyTokenPoint[];
}

export interface UsageStageMeta {
  name: string;
  hint: string;
}
