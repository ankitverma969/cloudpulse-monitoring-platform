export function getMonitorId(monitor) {
  return monitor?._id || monitor?.id || '';
}

export function formatDateTime(value) {
  if (!value) {
    return 'Never';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function formatResponseTime(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) {
    return '—';
  }
  return `${ms} ms`;
}
