// 3D icons (Microsoft Fluent Emoji, MIT). Names come from assets/3d/index.json.
export const icon3d = (name, cls = '') => `<img class="i3d ${cls}" src="assets/3d/${name}.png" alt="" aria-hidden="true" draggable="false" decoding="async">`;

export const WHO_ICON = { sozinho: 'sozinho', casal: 'casal', familia: 'familia-grupo', amigos: 'amigos' };
export const weatherIcon = (w) => {
  const code = w?.code;
  if (code === null || code === undefined) return (w?.rainMm ?? 0) >= 8 ? 'rain' : 'sun-cloud';
  if (code === 0) return 'sun';
  if (code <= 2) return 'sun-cloud';
  if (code === 3) return 'cloud';
  if (code <= 48) return 'fog';
  if (code >= 95) return 'storm';
  return 'rain';
};

export const haptic = (pattern) => {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
};
