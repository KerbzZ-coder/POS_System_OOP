// Lightweight in-memory rate limiter for auth endpoints (brute-force protection).
import { TooManyRequestsError } from '../../js/utils/errors.js';

export class RateLimiter {
  #buckets = new Map();
  #windowMs;
  #maxAttempts;
  #now;
  #maxBuckets;

  constructor({ windowMs = 15 * 60 * 1000, maxAttempts = 5, now = () => Date.now(), maxBuckets = 5000 } = {}) {
    this.#windowMs = windowMs;
    this.#maxAttempts = maxAttempts;
    this.#now = now;
    this.#maxBuckets = maxBuckets;
  }

  // Throws TooManyRequestsError if the key is currently over the limit.
  check(key) {
    const bucket = this.#getActive(key);
    if (!bucket) return;
    if (bucket.count >= this.#maxAttempts) {
      const remainingMs = Math.max(1000, bucket.resetAt - this.#now());
      throw new TooManyRequestsError(Math.ceil(remainingMs / 1000));
    }
  }

  // Increments the failure counter for the key (starting a fresh window if needed).
  recordFailure(key) {
    const currentTime = this.#now();
    const bucket = this.#getActive(key);
    if (bucket) {
      bucket.count += 1;
    } else {
      if (this.#buckets.size >= this.#maxBuckets) this.prune();
      this.#buckets.set(key, { count: 1, resetAt: currentTime + this.#windowMs });
    }
  }

  // Clears the failure counter after a successful login.
  reset(key) {
    this.#buckets.delete(key);
  }

  // Drops expired entries so the map cannot grow unbounded.
  prune() {
    const currentTime = this.#now();
    for (const [key, bucket] of this.#buckets) {
      if (bucket.resetAt <= currentTime) this.#buckets.delete(key);
    }
  }

  #getActive(key) {
    const bucket = this.#buckets.get(key);
    if (!bucket) return null;
    if (bucket.resetAt <= this.#now()) {
      this.#buckets.delete(key);
      return null;
    }
    return bucket;
  }
}
