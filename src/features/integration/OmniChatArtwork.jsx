import { useId } from 'react'

export default function OmniChatArtwork({ className }) {
  const id = useId()
  return <svg viewBox="0 0 320 280" className={className} fill="none" aria-hidden="true" focusable="false">
    <defs><pattern id={id} width="8" height="6" patternUnits="userSpaceOnUse"><path d="M0 2H8" stroke="currentColor" strokeWidth="1.7" /></pattern></defs>
    <g fill={`url(#${id})`}>
      <path d="M70 115 59 36 108 68Q135 57 165 70L210 37 201 123Q216 145 203 165L197 244H162L155 195 140 244H108L104 185 92 244H61L64 167Q41 147 70 115Z" />
      <path d="M192 192C256 209 276 147 254 104C238 74 257 35 286 29C247 14 213 48 226 88C246 141 242 166 192 159Z" />
    </g>
    <path d="m89 112 21 4-13 13Z" fill="currentColor" /><path d="m160 117 23-8-7 20Z" fill="currentColor" />
    <path d="m127 141 12 0-6 7Z" fill="currentColor" />
    <path d="M133 148q-6 10-15 2m15-2q7 10 16 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M74 140 40 137m35 11-29 7m139-16 33-6m-32 16 31 6" stroke="currentColor" strokeWidth="1.4" />
    <path d="M41 253H278M64 261H255" stroke="currentColor" strokeWidth="1" opacity=".25" />
  </svg>
}
