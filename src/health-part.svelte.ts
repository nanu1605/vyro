// Which part of the Health view shows (3.0): its recent events, diagnostics or alerts, one at a
// time. A link to Diagnostics or Alerts (Ctrl K, a toast) opens that part before scrolling to it.

export type HealthPart = 'events' | 'diagnostics' | 'alerts' | 'windows';

export const healthPart = $state<{ shown: HealthPart }>({ shown: 'events' });

/** The part holding the section `id`, if it is one. */
export function partOfSection(id: string): HealthPart | null {
  if (id === 'diagnostics' || id === 'alerts') return id;
  if (id === 'restarts-title') return 'windows';
  if (id === 'events' || id === 'events-title') return 'events';
  return null;
}
