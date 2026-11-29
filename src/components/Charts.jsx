import { useEffect, useMemo, useRef, useState } from 'react'

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect?.width
      if (next) setWidth(next)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

function smoothPath(points) {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let path = `M ${points[0].x} ${points[0].y}`
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index]
    const next = points[index + 1]
    const midX = (current.x + next.x) / 2
    path += ` C ${midX} ${current.y}, ${midX} ${next.y}, ${next.x} ${next.y}`
  }
  return path
}

export function AreaChart({
  data = [],
  labelKey = 'label',
  valueKey = 'rate',
  height = 200,
  color = '#3730A3',
  unit = '%',
  max = 100,
  showGrid = true,
  formatValue = (value) => `${Math.round(value)}${unit}`,
}) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState(null)
  const padding = { top: 14, right: 12, bottom: 24, left: 30 }
  const innerWidth = Math.max(10, width - padding.left - padding.right)
  const innerHeight = Math.max(10, height - padding.top - padding.bottom)

  const points = useMemo(
    () =>
      data.map((item, index) => ({
        ...item,
        x: padding.left + (data.length === 1 ? innerWidth / 2 : (index / (data.length - 1)) * innerWidth),
        y: padding.top + (1 - Math.min(max, Math.max(0, Number(item[valueKey]) || 0)) / max) * innerHeight,
      })),
    [data, valueKey, innerWidth, innerHeight, max, padding.left, padding.top],
  )

  const line = smoothPath(points)
  const area = points.length
    ? `${line} L ${points[points.length - 1].x} ${padding.top + innerHeight} L ${points[0].x} ${padding.top + innerHeight} Z`
    : ''

  const handleMove = (event) => {
    if (!points.length) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    let nearest = 0
    points.forEach((point, index) => {
      if (Math.abs(point.x - x) < Math.abs(points[nearest].x - x)) nearest = index
    })
    setHover(nearest)
  }

  const active = hover != null ? points[hover] : null

  return (
    <div ref={ref} className="chart-wrap" style={{ height }}>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${Math.max(width, 10)} ${height}`}
        role="img"
        aria-label={`Trend chart with ${data.length} points`}
        onMouseMove={handleMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.18" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {showGrid
          ? [0, 25, 50, 75, 100].map((value) => {
              const y = padding.top + (1 - value / 100) * innerHeight
              return (
                <g key={value}>
                  <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#eef2f7" strokeWidth="1" />
                  <text x={padding.left - 7} y={y + 3} textAnchor="end" fontSize="8.5" fill="#94a3b8">
                    {value}
                  </text>
                </g>
              )
            })
          : null}
        {points.length ? <path d={area} fill="url(#areaFill)" /> : null}
        {points.length ? <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" /> : null}
        {points.map((point, index) => (
          <g key={point[labelKey] ?? index}>
            {active?.x === point.x ? (
              <>
                <line x1={point.x} x2={point.x} y1={padding.top} y2={padding.top + innerHeight} stroke="#c7d2fe" strokeDasharray="3 3" />
                <circle cx={point.x} cy={point.y} r="4.5" fill="#fff" stroke={color} strokeWidth="2.2" />
              </>
            ) : null}
            {index % Math.ceil(points.length / 7) === 0 || index === points.length - 1 ? (
              <text x={point.x} y={height - 6} textAnchor="middle" fontSize="8.5" fill="#94a3b8">
                {point[labelKey]}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
      {active ? (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(Math.max(active.x, 60), width - 60),
            top: Math.max(0, active.y - 44),
          }}
        >
          <span className="ct-label">{active[labelKey]}</span>
          <span className="ct-value">{formatValue(active[valueKey])}</span>
          {active.total != null ? <span className="ct-sub">{active.total} records</span> : null}
        </div>
      ) : null}
    </div>
  )
}

export function BarChart({
  data = [],
  labelKey = 'label',
  valueKey = 'rate',
  height = 190,
  color = '#3730A3',
  unit = '%',
  formatValue = (value) => `${Math.round(value)}${unit}`,
  max = 100,
}) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState(null)
  const padding = { top: 16, right: 8, bottom: 26, left: 8 }
  const innerWidth = Math.max(10, width - padding.left - padding.right)
  const innerHeight = Math.max(10, height - padding.top - padding.bottom)
  const gap = data.length > 10 ? 4 : 10
  const barWidth = data.length ? Math.max(3, (innerWidth - gap * (data.length - 1)) / data.length) : 0

  return (
    <div ref={ref} className="chart-wrap" style={{ height }}>
      <svg width="100%" height={height} viewBox={`0 0 ${Math.max(width, 10)} ${height}`} role="img" aria-label="Bar chart">
        {[0, 50, 100].map((value) => {
          const y = padding.top + (1 - value / max) * innerHeight
          return <line key={value} x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#eef2f7" />
        })}
        {data.map((item, index) => {
          const value = Math.min(max, Math.max(0, Number(item[valueKey]) || 0))
          const barHeight = (value / max) * innerHeight
          const x = padding.left + index * (barWidth + gap)
          const y = padding.top + innerHeight - barHeight
          const isHover = hover === index
          return (
            <g
              key={`${item[labelKey]}-${index}`}
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
            >
              <rect x={x} y={y} width={barWidth} height={Math.max(barHeight, 2)} rx={Math.min(4, barWidth / 2)} fill={isHover ? '#4f46e5' : color} opacity={isHover ? 1 : 0.86} />
              <text x={x + barWidth / 2} y={height - 8} textAnchor="middle" fontSize="8.5" fill="#94a3b8">
                {String(item[labelKey]).length > 9 ? `${String(item[labelKey]).slice(0, 8)}…` : item[labelKey]}
              </text>
              {isHover ? (
                <text x={x + barWidth / 2} y={Math.max(10, y - 5)} textAnchor="middle" fontSize="9" fontWeight="600" fill="#3730a3">
                  {formatValue(value)}
                </text>
              ) : null}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function Donut({
  segments = [],
  size = 148,
  thickness = 14,
  centerValue,
  centerLabel,
  gap = 2,
}) {
  const total = segments.reduce((sum, segment) => sum + Number(segment.value || 0), 0)
  const radius = (size - thickness) / 2
  const circumference = 2 * Math.PI * radius
  let offset = 0

  return (
    <div className="donut-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Distribution chart">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={thickness} />
        {segments.map((segment, index) => {
          const value = Number(segment.value || 0)
          const portion = total ? value / total : 0
          const dash = Math.max(0, portion * circumference - gap)
          const circle = (
            <circle
              key={`${segment.label}-${index}`}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth={thickness}
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: 'stroke-dasharray .4s ease' }}
            />
          )
          offset += portion * circumference
          return circle
        })}
      </svg>
      <div className="donut-center">
        <div className="dc-value">{centerValue ?? (total ? Math.round((segments[0]?.value / total) * 100) : 0)}</div>
        <div className="dc-label">{centerLabel ?? 'Total'}</div>
      </div>
    </div>
  )
}

export function Sparkline({ data = [], color = '#10B981', height = 38, fill = true }) {
  const width = 120
  const max = Math.max(...data.map((item) => Number(item.value ?? item) || 0), 1)
  const min = Math.min(...data.map((item) => Number(item.value ?? item) || 0), 0)
  const range = max - min || 1
  const points = data.map((item, index) => ({
    x: (index / Math.max(1, data.length - 1)) * width,
    y: height - 4 - ((Number(item.value ?? item) - min) / range) * (height - 8),
  }))
  const path = smoothPath(points)
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {fill && points.length ? (
        <path d={`${path} L ${width} ${height} L 0 ${height} Z`} fill={color} opacity="0.08" />
      ) : null}
      <path d={path} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function ChartLegend({ items }) {
  return (
    <div className="chart-legend">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="lg">
          <span className="swatch" style={{ background: item.color }} />
          {item.label}
          {item.value != null ? <strong style={{ color: 'var(--ink-2)' }}>{item.value}</strong> : null}
        </span>
      ))}
    </div>
  )
}
