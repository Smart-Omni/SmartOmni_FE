export function CountryFlag({ code, className }) {
  return <svg className={className} viewBox="0 0 60 40" aria-hidden="true" focusable="false">
    {code === 'VN' && <><path fill="#da251d" d="M0 0h60v40H0z" /><path fill="#ffdf00" d="m30 8 2.9 8.9h9.3l-7.5 5.5 2.9 8.8-7.6-5.5-7.6 5.5 2.9-8.8-7.5-5.5h9.3z" /></>}
    {code === 'GB' && <><path fill="#012169" d="M0 0h60v40H0z" /><path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" /><path stroke="#c8102e" strokeWidth="3" d="m0 0 60 40M60 0 0 40" /><path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" /><path stroke="#c8102e" strokeWidth="7" d="M30 0v40M0 20h60" /></>}
    {code === 'JP' && <><path fill="#fff" d="M0 0h60v40H0z" /><circle fill="#bc002d" cx="30" cy="20" r="12" /></>}
    {code === 'KR' && <><path fill="#fff" d="M0 0h60v40H0z" /><circle fill="#0047a0" cx="30" cy="20" r="10" /><path fill="#cd2e3a" d="M20 20a10 10 0 0 1 20 0 5 5 0 0 1-10 0 5 5 0 0 0-10 0" />
      <g stroke="#171717" strokeWidth="1.7">
        <path transform="translate(14 9) rotate(-55)" d="M-5-3h10M-5 0h10M-5 3h10" />
        <path transform="translate(46 9) rotate(55)" d="M-5-3h4M1-3h4M-5 0h10M-5 3h4M1 3h4" />
        <path transform="translate(14 31) rotate(55)" d="M-5-3h10M-5 0h4M1 0h4M-5 3h10" />
        <path transform="translate(46 31) rotate(-55)" d="M-5-3h4M1-3h4M-5 0h4M1 0h4M-5 3h4M1 3h4" />
      </g></>}
    {code === 'TH' && <><path fill="#a51931" d="M0 0h60v40H0z" /><path fill="#fff" d="M0 7h60v26H0z" /><path fill="#2d2a4a" d="M0 13h60v14H0z" /></>}
    {code === 'SG' && <><path fill="#fff" d="M0 0h60v40H0z" /><path fill="#ef3340" d="M0 0h60v20H0z" /><circle fill="#fff" cx="12" cy="10" r="7" /><circle fill="#ef3340" cx="15" cy="10" r="6" />{[[21, 5], [25, 8], [24, 13], [18, 13], [17, 8]].map(([x, y]) => <path key={x} fill="#fff" transform={`translate(${x} ${y})`} d="m0-2 .6 1.3 1.4.2-1 1 .2 1.4L0 1.2l-1.2.7.2-1.4-1-1 1.4-.2z" />)}</>}
    {code === 'US' && <><path fill="#fff" d="M0 0h60v40H0z" />{Array.from({ length: 7 }, (_, i) => <path key={i} fill="#b22234" d={`M0 ${i * 80 / 13}h60v${40 / 13}H0z`} />)}<path fill="#3c3b6e" d="M0 0h25v22H0z" />{Array.from({ length: 9 }, (_, row) => Array.from({ length: row % 2 ? 5 : 6 }, (_, col) => <path key={`${row}-${col}`} fill="#fff" transform={`translate(${2 + col * 4.2 + (row % 2 ? 2.1 : 0)} ${2 + row * 2.25})`} d="m0-1 .3.7.7.1-.5.5.1.7L0 .6l-.6.4.1-.7L-1-.2l.7-.1z" />))}</>}
  </svg>
}

