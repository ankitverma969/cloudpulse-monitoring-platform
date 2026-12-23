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
  return `${Math.round(Number(ms))} ms`;
}

export function formatPercentage(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  return `${Number(value).toFixed(2).replace(/\.00$/, '')}%`;
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms)) || ms < 0) {
    return '—';
  }
  const totalSeconds = Math.floor(Number(ms) / 1000);
  if (totalSeconds < 1) {
    return '< 1s';
  }
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (days > 0) {
    parts.push(`${days}d`);
  }
  if (hours > 0) {
    parts.push(`${hours}h`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}m`);
  }
  if (seconds > 0 && days === 0) {
    parts.push(`${seconds}s`);
  }
  return parts.join(' ') || '0s';
}
