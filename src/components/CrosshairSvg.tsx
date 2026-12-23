import React from 'react';
import type { CrosshairConfig } from '../lib/crosshair';

interface CrosshairSvgProps {
  config: CrosshairConfig;
  size?: number;
  className?: string;
}

export const CrosshairSvg: React.FC<CrosshairSvgProps> = ({
  config,
  size = 120,
  className = '',
}) => {
  const half = size / 2;
  const cx = half + config.offsetX * 0.5;
  const cy = half + config.offsetY * 0.5;
  const t = config.thickness;
  const lx = config.lengthX * 2.2;
  const ly = config.lengthY * 2.2;
  const gap = config.gap * 2.0;
  const ot = config.outline ? config.outlineThickness : 0;

  const drawRectWithOutline = (
    x: number,
    y: number,
    w: number,
    h: number,
    key: string
  ) => (
    <g key={key}>
      {config.outline && ot > 0 && (
        <rect
          x={x - ot}
          y={y - ot}
          width={w + ot * 2}
          height={h + ot * 2}
          fill="#000000"
          fillOpacity={config.outlineOpacity}
        />
      )}
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill={config.colorHex}
        fillOpacity={config.opacity}
      />
    </g>
  );

  const elements: React.ReactNode[] = [];

  if (config.shape === 'cross' || config.shape === 'x_cross') {
    if (lx > 0) {
      elements.push(drawRectWithOutline(cx - gap - lx, cy - t / 2, lx, t, 'left'));
      elements.push(drawRectWithOutline(cx + gap, cy - t / 2, lx, t, 'right'));
    }
    if (ly > 0) {
      elements.push(drawRectWithOutline(cx - t / 2, cy - gap - ly, t, ly, 'top'));
      elements.push(drawRectWithOutline(cx - t / 2, cy + gap, t, ly, 'bottom'));
    }
  } else if (config.shape === 't_shape') {
    if (lx > 0) {
      elements.push(drawRectWithOutline(cx - gap - lx, cy - t / 2, lx, t, 'left'));
      elements.push(drawRectWithOutline(cx + gap, cy - t / 2, lx, t, 'right'));
    }
    if (ly > 0) {
      elements.push(drawRectWithOutline(cx - t / 2, cy + gap, t, ly, 'bottom'));
    }
  } else if (config.shape === 'brackets') {
    const bw = Math.max(4, lx * 0.85);
    const bh = Math.max(8, ly * 1.4);
    elements.push(drawRectWithOutline(cx - gap - bw, cy - bh / 2, t, bh, 'bl-v'));
    elements.push(drawRectWithOutline(cx - gap - bw, cy - bh / 2, bw * 0.55, t, 'bl-t'));
    elements.push(drawRectWithOutline(cx - gap - bw, cy + bh / 2 - t, bw * 0.55, t, 'bl-b'));

    elements.push(drawRectWithOutline(cx + gap + bw - t, cy - bh / 2, t, bh, 'br-v'));
    elements.push(drawRectWithOutline(cx + gap + bw - bw * 0.55, cy - bh / 2, bw * 0.55, t, 'br-t'));
    elements.push(drawRectWithOutline(cx + gap + bw - bw * 0.55, cy + bh / 2 - t, bw * 0.55, t, 'br-b'));
  } else if (config.shape === 'circle') {
    const r = Math.max(5, config.lengthX * 1.8);
    elements.push(
      <g key="circle">
        {config.outline && ot > 0 && (
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#000000"
            strokeOpacity={config.outlineOpacity}
            strokeWidth={t + ot * 2}
          />
        )}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={config.colorHex}
          strokeOpacity={config.opacity}
          strokeWidth={t}
        />
      </g>
    );
  }

  const effectiveRotation =
    config.shape === 'x_cross' && config.rotationDeg === 0 ? 45 : config.rotationDeg;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      aria-label={`Crosshair preview: ${config.name}`}
    >
      <g transform={`rotate(${effectiveRotation} ${cx} ${cy})`}>{elements}</g>
      {config.dot && (
        <g>
          {config.outline && ot > 0 && (
            <circle
              cx={cx}
              cy={cy}
              r={config.dotSize + ot}
              fill="#000000"
              fillOpacity={config.outlineOpacity}
            />
          )}
          <circle
            cx={cx}
            cy={cy}
            r={config.dotSize}
            fill={config.colorHex}
            fillOpacity={config.opacity}
          />
        </g>
      )}
    </svg>
  );
};
