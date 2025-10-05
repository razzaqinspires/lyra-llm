// Formatted by Razzaq-Formatter ✨

export function parseSimpleDuration(text) {
  const match = text.match(/(\d+)\s+(detik|menit|jam|hari)/i);
  if (!match) return null;

  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  let durationMs = 0;

  switch (unit) {
    case 'detik':
      durationMs = value * 1000;
      break;
    case 'menit':
      durationMs = value * 60 * 1000;
      break;
    case 'jam':
      durationMs = value * 60 * 60 * 1000;
      break;
    case 'hari':
      durationMs = value * 24 * 60 * 60 * 1000;
      break;
    default:
      return null;
  }

  const futureDate = new Date(Date.now() + durationMs);
  return { futureDate, durationMs };
}
