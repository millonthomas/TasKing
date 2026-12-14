import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}

/**
 * Input: maxRequests - Allowed requests per window, windowMs - Sliding window duration in milliseconds.
 * Output: Express middleware enforcing per-client rate limiting.
 * Goal: Protect REST API endpoints against brute-force, abuse, and runaway AI agent loops.
 */
export function createRateLimiterMiddleware(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const principalKey =
      (req.header('x-api-key')?.slice(0, 16) ?? req.ip ?? 'unknown').trim();
    const nowMs = Date.now();
    const windowStartMs = nowMs - windowMs;

    const bucket = buckets.get(principalKey) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((timestamp) => timestamp > windowStartMs);

    if (bucket.timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({
        error: 'rate_limit_exceeded',
        message: 'Too many requests. Please retry later.'
      });
      return;
    }

    bucket.timestamps.push(nowMs);
    buckets.set(principalKey, bucket);
    next();
  };
}
