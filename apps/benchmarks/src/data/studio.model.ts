import type { BenchmarkAttempt } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';

export interface StudioData {
  status: 'missing' | 'verified';
  generatedAt: string | null;
  latestAttempt: BenchmarkAttempt | null;
  comparisons: StudioComparison[];
}

export interface StudioSample {
  pair: number;
  wallMs: number;
  cpuMs: number | null;
  peakProcessTreeBytes: number | null;
  scratchBytes: number | null;
  outputBytes: number;
}

export interface StudioParticipant {
  library: string;
  version: string;
  source: string;
  runtime: string;
  engine: string | null;
  observations: StudioSample[];
}

export interface StudioVisual {
  page: number;
  left: string;
  right: string;
  overlay: boolean;
}

export interface StudioComparison {
  key: string;
  workloadId: string;
  createdAt: string;
  language: string;
  environment: string;
  platform: string;
  cpu: string;
  profileTitle: string;
  sourceCount: number | null;
  oracles: string[];
  limitations: string[];
  current: boolean;
  status: 'comparable' | 'incompatible';
  left: StudioParticipant;
  right: StudioParticipant;
  summaryPath: string;
  manifestPath: string;
  visuals: StudioVisual[];
}
