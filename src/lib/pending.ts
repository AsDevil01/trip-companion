import type { PlanRequest } from './types';

// Hands the plan request from the form to the "building your plan" screen without putting it in the URL.
let pending: PlanRequest | null = null;

export function setPendingPlan(r: PlanRequest) {
  pending = r;
}

export function takePendingPlan(): PlanRequest | null {
  const r = pending;
  pending = null;
  return r;
}
