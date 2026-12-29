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

/** A plan that has to fit what everyone in the trip answered in private: a new one for the trip, or its first. */
export type FitJob = { trip_id: string; destination?: string; start_city: string; start_date?: string; end_date?: string; travellers: number; wishes?: string };
let fit: FitJob | null = null;

export function setPendingFit(j: FitJob) {
  fit = j;
}

export function takePendingFit(): FitJob | null {
  const j = fit;
  fit = null;
  return j;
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
