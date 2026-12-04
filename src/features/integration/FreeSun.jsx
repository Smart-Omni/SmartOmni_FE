import { useId } from 'react'

export default function FreeSun({ className }) {
  const id = useId()
  const foil = `url(#${id}-sun-foil)`
  return <svg className={className} viewBox="0 0 170 190" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${id}-sun-foil`} x1="49" y1="37" x2="126" y2="151" gradientUnits="userSpaceOnUse">
        <stop stopColor="#f5cf54" /><stop offset=".38" stopColor="#f4a343" /><stop offset=".72" stopColor="#e97738" /><stop offset="1" stopColor="#cd4d43" />
      </linearGradient>
      <clipPath id={`${id}-sun-disc`}><circle cx="85" cy="88" r="43" /></clipPath>
    </defs>
    <circle cx="85" cy="88" r="43" fill={foil} fillOpacity=".8" />
    <g clipPath={`url(#${id}-sun-disc)`} stroke="#a34e25" strokeOpacity=".5" strokeWidth=".8">
      <path d="m55 53 32-8 28 17 13 33-27 30-31 4-27-28 12-48 17 31 29-20-14-19M43 101l29-17-2 45 31-4-29-41 56 11-27-31 14-2M55 53l46 11M101 125l27-30" />
      <path d="m55 53 17 31 29-20Z" fill="white" fillOpacity=".19" stroke="none" />
      <path d="m72 84 29 41 27-30Z" fill="white" fillOpacity=".13" stroke="none" />
      <path d="m43 101 29-17-2 45Z" fill="#b64532" fillOpacity=".12" stroke="none" />
      <path d="m55 53 17 31 29-20M72 84l29 41" stroke="white" strokeOpacity=".4" />
    </g>
    <circle cx="85" cy="88" r="48" stroke={foil} strokeWidth=".9" opacity=".8" />
    <g stroke={foil} strokeLinecap="round" strokeWidth="1.2">
      {Array.from({ length: 12 }, (_, index) => {
        const angle = index * Math.PI / 6
        const outer = index % 2 ? 63 : 70
        return <path key={index} d={`M${85 + Math.cos(angle) * 55} ${88 + Math.sin(angle) * 55}L${85 + Math.cos(angle) * outer} ${88 + Math.sin(angle) * outer}`} opacity={index % 2 ? .65 : .9} />
      })}
      <path d="m143 29 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill={foil} opacity=".8" />
      <path d="m31 146 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z" opacity=".7" />
    </g>
  </svg>
}
