// Pure functions for prediction scoring.

export const BUCKETS = ['0-5', '6-10', '11+'] as const;
export type Bucket = (typeof BUCKETS)[number];

export const POINTS_EXACT = 10;
export const POINTS_NEXT_BUCKET = 3;

export function isValidBucket(value: unknown): value is Bucket {
  return typeof value === 'string' && (BUCKETS as readonly string[]).includes(value);
}

export function bucketForRuns(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

// 10 points for the right bucket, 3 points for the bucket next to it, else 0.
export function pointsForPrediction(predicted: Bucket, actualRuns: number): number {
  const actual = bucketForRuns(actualRuns);
  const distance = Math.abs(BUCKETS.indexOf(predicted) - BUCKETS.indexOf(actual));
  if (distance === 0) return POINTS_EXACT;
  if (distance === 1) return POINTS_NEXT_BUCKET;
  return 0;
}
