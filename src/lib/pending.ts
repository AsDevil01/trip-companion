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

// A screenshot picked on Discover, handed to the plan screen (too big for the URL).
let shot: { data: string; mime: string } | null = null;

export function setPendingShot(s: { data: string; mime: string }) {
  shot = s;
}

export function takePendingShot() {
  const s = shot;
  shot = null;
  return s;
}
