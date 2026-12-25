// The light/dark choice is kept in the browser; without one, the system setting is used.
export const KEY = 'vrr-theme';
export function initialTheme(stored, prefersDark) {
  return stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light';
}
