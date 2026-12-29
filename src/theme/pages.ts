// Every trip tab is a page of its own colour: the map lies on land, tickets on a marigold counter, the bill on ledger green.
// (Days takes the colour of the sky at the hour it opens on, and the plan the app's own page.)
import type { Page } from '@/lib/head';

export const pages: Record<'light' | 'dark', Record<string, Page>> = {
  light: {
    map: { bg: '#E3ECE1', ink: '#0F1B2E' },
    bookings: { bg: '#F3B24C', ink: '#0F1B2E' },
    expenses: { bg: '#CDE2D3', ink: '#0F1B2E' },
  },
  dark: {
    map: { bg: '#14223A', ink: '#EEF2F8' },
    bookings: { bg: '#3B2A0E', ink: '#FBEBCB' },
    expenses: { bg: '#10291E', ink: '#E3F2E8' },
  },
};

/** One colour for each day of a trip, for pins, roads and day chips. */
const DAYS = ['#1F5CC2', '#C9422A', '#1B7550', '#A8620B', '#7A4B9E', '#12747C', '#B23A6B'];
export const dayColour = (n: number) => DAYS[(n - 1 + DAYS.length * 9) % DAYS.length];
