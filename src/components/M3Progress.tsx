import React from 'react';

interface M3CircularProgressProps {
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  showTrack?: boolean;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Material 3 Indeterminate Circular Progress Indicator
 * Implements Material Design 3 stroke geometry, track option, and dual-arc easing curve.
 */
export const M3CircularProgress: React.FC<M3CircularProgressProps> = ({
  size = 24,
  strokeWidth,
  color = 'var(--accent)',
  trackColor = 'var(--line-2)',
  showTrack = false,
  label = 'Loading',
  className = '',
  style,
}) => {
  const viewBoxSize = 48;
  const computedStroke =
    strokeWidth ?? (size >= 36 ? 4 : size >= 22 ? 4.4 : 5);
  const radius = (viewBoxSize - computedStroke) / 2;
  const center = viewBoxSize / 2;

  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-busy="true"
      className={`inline-flex items-center justify-center shrink-0 align-middle ${className}`}
      style={{ width: size, height: size, ...style }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        className="m3-circular-svg block"
        aria-hidden="true"
      >
        {showTrack && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={computedStroke}
          />
        )}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={computedStroke}
          className="m3-circular-arc"
        />
      </svg>
    </span>
  );
};

interface M3LinearProgressProps {
  width?: number | string;
  height?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Material 3 Indeterminate Linear Progress Indicator
 * Dual-segment primary + secondary sweep inside a rounded 4px track.
 */
export const M3LinearProgress: React.FC<M3LinearProgressProps> = ({
  width = 144,
  height = 4,
  color = 'var(--accent)',
  trackColor = 'var(--line-2)',
  label = 'Loading',
  className = '',
  style,
}) => {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-busy="true"
      className={`m3-linear-track ${className}`}
      style={{
        width,
        height,
        backgroundColor: trackColor,
        ...style,
      }}
    >
      <span className="m3-linear-bar-1" style={{ backgroundColor: color }} />
      <span className="m3-linear-bar-2" style={{ backgroundColor: color }} />
    </div>
  );
};
