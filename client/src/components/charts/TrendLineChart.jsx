import { useId } from 'react';
import './TrendCharts.css';

const CHART_WIDTH = 600;
const CHART_HEIGHT = 164;
const PAD_LEFT = 52;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

function formatShortTimestamp(iso, bucketUnit) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  if (bucketUnit === 'day') {
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC'
  });
}

function formatValue(value, unit) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'No data';
  }
  const num = Number(value);
  return unit === '%' ? `${num.toFixed(1).replace(/\.0$/, '')}%` : `${Math.round(num)} ms`;
}

export function TrendLineChart({
  title,
  subtitle,
  points = [],
  bucketUnit = 'hour',
  unit = '%',
  fixedMinY = null,
  fixedMaxY = null,
  strokeColor = '#0f766e',
  emptyMessage = 'No check data recorded in this time window.'
}) {
  const headingId = useId();
  const titleId = useId();
  const descId = useId();

  const validPoints = points.filter(
    (p) => p.value !== null && p.value !== undefined && !Number.isNaN(Number(p.value))
  );

  const plotWidth = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

  const minY = fixedMinY !== null ? fixedMinY : 0;
  const rawMax =
    fixedMaxY !== null
      ? fixedMaxY
      : validPoints.length > 0
        ? Math.max(...validPoints.map((p) => Number(p.value)))
        : 100;
  const maxY =
    rawMax <= minY ? minY + 10 : fixedMaxY !== null ? fixedMaxY : Math.ceil(rawMax * 1.15);

  const mapX = (index) => {
    if (points.length <= 1) {
      return PAD_LEFT + plotWidth / 2;
    }
    return PAD_LEFT + (index / (points.length - 1)) * plotWidth;
  };

  const mapY = (val) => {
    const clamped = Math.min(maxY, Math.max(minY, Number(val)));
    const ratio = (clamped - minY) / (maxY - minY);
    return PAD_TOP + plotHeight - ratio * plotHeight;
  };

  // Build contiguous segments across non-null points so null gaps never draw false lines
  const segments = [];
  let currentSegment = [];
  points.forEach((point, index) => {
    const isValid =
      point.value !== null && point.value !== undefined && !Number.isNaN(Number(point.value));
    if (isValid) {
      currentSegment.push({
        x: mapX(index),
        y: mapY(point.value),
        value: Number(point.value),
        timestamp: point.timestamp
      });
    } else if (currentSegment.length > 0) {
      segments.push(currentSegment);
      currentSegment = [];
    }
  });
  if (currentSegment.length > 0) {
    segments.push(currentSegment);
  }

  const midY = (minY + maxY) / 2;
  const yTicks = [maxY, midY, minY];
  const xTickIndices =
    points.length === 0
      ? []
      : points.length === 1
        ? [0]
        : points.length === 2
          ? [0, 1]
          : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  const latestValid = validPoints.length > 0 ? validPoints[validPoints.length - 1] : null;

  return (
    <section className="card trend-chart-card" aria-labelledby={headingId}>
      <div className="trend-chart-header">
        <div>
          <h2 id={headingId} className="trend-chart-title">
            {title}
          </h2>
          {subtitle ? <p className="trend-chart-subtitle">{subtitle}</p> : null}
        </div>
        <span className="pill pill-neutral mono-text">
          {latestValid ? `Latest: ${formatValue(latestValid.value, unit)}` : 'No data'}
        </span>
      </div>

      {validPoints.length === 0 ? (
        <div className="trend-chart-empty" role="status">
          <p>{emptyMessage}</p>
        </div>
      ) : (
        <div className="trend-chart-svg-wrap">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            className="trend-chart-svg"
            role="img"
            aria-labelledby={`${titleId} ${descId}`}
          >
            <title id={titleId}>{title}</title>
            <desc id={descId}>
              {`${title} showing ${validPoints.length} recorded data points out of ${points.length} buckets. Latest value: ${formatValue(latestValid?.value, unit)}.`}
            </desc>

            {yTicks.map((tickValue) => {
              const y = mapY(tickValue);
              return (
                <g key={tickValue}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y2={y}
                    className="trend-grid-line"
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="trend-axis-label mono-text"
                  >
                    {formatValue(tickValue, unit)}
                  </text>
                </g>
              );
            })}

            {xTickIndices.map((idx) => (
              <text
                key={idx}
                x={mapX(idx)}
                y={CHART_HEIGHT - 10}
                textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
                className="trend-axis-label mono-text"
              >
                {formatShortTimestamp(points[idx].timestamp, bucketUnit)}
              </text>
            ))}

            {segments.map((seg, segIdx) => {
              if (seg.length < 2) {
                return null;
              }
              const pathData = seg
                .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={segIdx}
                  d={pathData}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {segments.flat().map((pt, ptIdx) => (
              <circle
                key={ptIdx}
                cx={pt.x}
                cy={pt.y}
                r="3.5"
                fill={strokeColor}
                stroke="#ffffff"
                strokeWidth="1.5"
              >
                <title>
                  {`${formatShortTimestamp(pt.timestamp, bucketUnit)}: ${formatValue(pt.value, unit)}`}
                </title>
              </circle>
            ))}
          </svg>
        </div>
      )}
    </section>
  );
}
