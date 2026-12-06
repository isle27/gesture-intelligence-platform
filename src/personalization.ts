import type { Point } from './geometry';

export type LandmarkSample = { timeMs: number; image: readonly Point[]; world?: readonly Point[]; handedness: string };
export type GestureExample = {
  label: string; session: string; kind: 'static' | 'dynamic'; samples: readonly LandmarkSample[];
};
export interface FeatureExtractor {
  readonly version: string;
  extract(example: GestureExample): readonly Float32Array[];
}
export interface LocalClassifier {
  fit(examples: readonly GestureExample[], features: FeatureExtractor): Promise<void>;
  predict(example: GestureExample): { label: string | null; distanceToClass?: number };
  exportProfile(): Blob;
  importProfile(profile: Blob): Promise<void>;
}
export interface LocalGestureStore {
  saveExample(example: GestureExample): Promise<void>;
  listExamples(): Promise<readonly GestureExample[]>;
  saveProfile(id: string, profile: Blob): Promise<void>;
  loadProfile(id: string): Promise<Blob | undefined>;
}
