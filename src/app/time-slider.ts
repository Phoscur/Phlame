/**
 * VITE_TIME_SLIDER=on|off says whether a deployment shows the time slider, a development tool
 * (ADR 0020). Unset, only the dev server shows it. The server started by tsx has no
 * `import.meta.env` and reads its process instead.
 */
export function timeSliderIsOn(): boolean {
  const { VITE_TIME_SLIDER, MODE } = import.meta.env ?? process.env;
  return (VITE_TIME_SLIDER ?? (MODE === 'development' ? 'on' : 'off')) === 'on';
}
