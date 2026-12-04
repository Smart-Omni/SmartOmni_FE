import { useId } from 'react'

export default function ProMoon({ className }) {
  const id = useId()
  return <svg className={className} viewBox="0 0 170 190" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${id}-foil`} x1="35" y1="20" x2="133" y2="166" gradientUnits="userSpaceOnUse">
        <stop stopColor="#65cdda" /><stop offset=".32" stopColor="#9db9ed" /><stop offset=".6" stopColor="#c1a5db" /><stop offset=".8" stopColor="#e4cc97" /><stop offset="1" stopColor="#83c9bd" />
      </linearGradient>
      <clipPath id={`${id}-moon`}><path d="M114 18A70 70 0 1 0 140 128A60 60 0 0 1 114 18Z" /></clipPath>
    </defs>
    <path d="M114 18A70 70 0 1 0 140 128A60 60 0 0 1 114 18Z" fill={`url(#${id}-foil)`} fillOpacity=".8" />
    <g clipPath={`url(#${id}-moon)`} stroke={`url(#${id}-foil)`} strokeWidth=".8">
      <path d="M18 58 55 36 44 83 13 109 51 125 68 162 91 121 140 128 107 156 51 125 44 83 91 121 63 70 55 36 114 18 88 54 63 70 44 83 18 58ZM13 109 44 83 51 125M68 162 107 156 91 121M88 54 114 18" stroke="#171717" strokeOpacity=".7" />
      <path d="M18 58 44 83 55 36M44 83 51 125 91 121M51 125 68 162 107 156" stroke="white" strokeOpacity=".35" />
      <path d="M18 58 55 36 44 83Z" fill="white" fillOpacity=".14" stroke="none" />
      <path d="M51 125 91 121 68 162Z" fill="white" fillOpacity=".15" stroke="none" />
    </g>
    <g stroke={`url(#${id}-foil)`} strokeLinecap="round" strokeWidth="1">
      <path d="m18 126-9 5m19 11-9 10m28 1-4 12m27 1v14m23-15 4 10m17-18 7 8" opacity=".6" />
      <path d="m142 30 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill={`url(#${id}-foil)`} />
      <path d="m130 9 1.5 3.5L135 14l-3.5 1.5L130 19l-1.5-3.5L125 14l3.5-1.5Z" opacity=".7" />
    </g>
  </svg>
}
