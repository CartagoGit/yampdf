import type { BenchmarkAttempt } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import type { NativeCapacityProject, NativeCapacityWorker, readNativeCapacityArtifact } from '../../../../libs/benchmark-contract/artifacts/native-capacity.service.ts';

export interface StudioData {
  status: 'missing' | 'verified';
  generatedAt: string | null;
  latestAttempt: BenchmarkAttempt | null;
  comparisons: StudioComparison[];
  laneAttempts?: StudioLaneAttempt[];
  nativeCapacity?: StudioNativeCapacity;
}

export type StudioNativeCapacity = Awaited<ReturnType<typeof readNativeCapacityArtifact>> & {
  project: NativeCapacityProject;
  worker: NativeCapacityWorker;
  current: boolean;
};

export interface StudioLaneAttempt {
  language: 'javascript' | 'python' | 'php' | 'java';
  status: BenchmarkAttempt['status'];
  attemptedAt: string;
  candidateVersion: string | null;
  currentVersion: string | null;
  reason: string | null;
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
  /** Exact shared input, environment and YamPdf identity for safe multi-package display. */
  comparisonSetKey: string | null;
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
