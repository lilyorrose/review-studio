import React from 'react'

const PATHS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </>
  ),
  pen: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </>
  ),
  voice: (
    <>
      <path d="M21 11.5a8.4 8.4 0 0 1-8.4 8.4H8l-4 3v-6.1A8.4 8.4 0 1 1 21 11.5Z" />
      <path d="M8.5 11h7M8.5 14.5h4" />
    </>
  ),
  archive: (
    <>
      <rect x="3" y="7.5" width="18" height="12.5" rx="2.5" />
      <path d="M3.5 7.5 5 4.5h14l1.5 3" />
      <path d="M9.5 11.5h5" />
    </>
  ),
  gear: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h8M16 18h4" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="14" cy="18" r="2" />
    </>
  ),
  menu: (
    <>
      <path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
      <path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" />
    </>
  ),
  check: <path d="m4.5 12.5 5 5 10-11" />,
  alert: (
    <>
      <path d="M12 4 2.8 20h18.4L12 4Z" />
      <path d="M12 9.5v4.5M12 17.2v.3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16M9.5 7V5h5v2M7 7l.8 12.2A1.8 1.8 0 0 0 9.6 21h4.8a1.8 1.8 0 0 0 1.8-1.8L17 7" />
      <path d="M10.5 11v6M13.5 11v6" />
    </>
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
  chevronDown: <path d="m5 9 7 7 7-7" />,
  spark: (
    <>
      <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7L4.5 10.9 10.1 9 12 3.5Z" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V5M7.5 9.5 12 5l4.5 4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 10.5 13.5" />
      <path d="M18 14.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7.5A1.5 1.5 0 0 1 5 6h4.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11.5A8 8 0 0 0 6 6L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 12.5A8 8 0 0 0 18 18l2-2" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
      <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H19v3H6.5A2.5 2.5 0 0 1 4 20.5Z" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2.5" />
      <path d="M9 4.5V3h6v1.5" />
      <path d="m8.8 12 2.2 2.2 4.2-4.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  link: (
    <>
      <path d="M9.5 14.5 14.5 9.5" />
      <path d="M7.5 12 5.8 13.7a3.7 3.7 0 0 0 5.2 5.2L12.8 17" />
      <path d="M16.5 12l1.7-1.7a3.7 3.7 0 0 0-5.2-5.2L11.2 7" />
    </>
  ),
  phone: (
    <path d="M6.5 3.5h2.2l1.6 4-2 1.4a11 11 0 0 0 5.8 5.8l1.4-2 4 1.6v2.2a2.5 2.5 0 0 1-2.7 2.5C10.9 18.3 5.7 13.1 4 6.2A2.5 2.5 0 0 1 6.5 3.5Z" />
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3M8.5 21h7" />
    </>
  ),
  save: (
    <>
      <path d="M5 3.5h11L20.5 8v12.5H5z" />
      <path d="M8.5 3.5V9h7V3.5" />
      <rect x="8" y="13" width="8" height="5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  filter: <path d="M4 6h16l-6.2 7.6V20l-3.6-2v-4.4L4 6Z" />,
  align: (
    <>
      <path d="M4 6h16M4 10h11M4 14h16M4 18h8" />
    </>
  ),
}

export function Icon({ name, className = 'h-[18px] w-[18px]', strokeWidth = 1.7 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {PATHS[name] || null}
    </svg>
  )
}

const TONES = {
  gray: 'bg-[#f2f4f6] text-[#4e5968]',
  brand: 'bg-[#e8f3ff] text-[#1b64da]',
  ok: 'bg-[#f1f7f3] text-[#2f855a]',
  warn: 'bg-[#f3ead5] text-[#8f6623]',
  danger: 'bg-[#fbf3f2] text-[#b9473f]',
}

export function Badge({ tone = 'gray', children, dot = false, className = '' }) {
  return (
    <span
      data-tone={tone}
      className={`ui-badge inline-flex flex-none items-center gap-1 whitespace-nowrap rounded-md px-2 py-[3px] text-[13.5px] font-semibold ${TONES[tone]} ${className}`}
    >
      {dot && <span className="h-[5px] w-[5px] rounded-full bg-current opacity-80" />}
      {children}
    </span>
  )
}

export function Bar({ value = 0, tone = 'brand', className = '' }) {
  const colors = {
    brand: 'bg-[#3182f6]',
    ok: 'bg-[#2f855a]',
    warn: 'bg-[#c08a2e]',
    danger: 'bg-[#b9473f]',
    gray: 'bg-[#c9d1db]',
  }
  return (
    <div className={`ui-bar h-[6px] w-full overflow-hidden rounded-full bg-[#f2f4f6] ${className}`}>
      <div
        data-tone={tone}
        className={`ui-bar-fill h-full rounded-full transition-all duration-300 ${colors[tone]}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Field({ label, hint, children, right, className = '' }) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[13.5px] font-semibold text-[#6b7684]">{label}</span>
        {right}
      </div>
      {children}
      {hint && <p className="hint mt-1.5">{hint}</p>}
    </div>
  )
}

export function Seg({ options, value, onChange, className = '', size = 'md' }) {
  return (
    <div className={`seg no-scrollbar flex w-full max-w-full overflow-x-auto ${className}`} role="tablist">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={`seg-item ${value === opt.value ? 'active' : ''} ${
            size === 'sm' ? 'h-[28px] px-2.5 text-[13.5px]' : ''
          }`}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon && <Icon name={opt.icon} className="h-3.5 w-3.5" />}
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 h-[24px] w-[42px] flex-none rounded-full transition-colors ${
          checked ? 'bg-[#3182f6]' : 'bg-[#d1d6db]'
        }`}
      >
        <span
          className={`block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-[21px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
      <div>
        <p className="text-[15px] font-medium text-[#333d4b]">{label}</p>
        {hint && <p className="hint mt-0.5">{hint}</p>}
      </div>
    </div>
  )
}

export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="absolute inset-0 bg-[#191f28]/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`dot-modal relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[20px] bg-white shadow-xl sm:rounded-[20px] ${
          wide ? 'sm:max-w-[720px]' : 'sm:max-w-[540px]'
        }`}
      >
        <div className="dot-modal-head flex items-start justify-between gap-3 border-b border-[#e5e8eb] px-5 py-4">
          <div>
            <h2 className="text-[17px] font-bold text-[#191f28]">{title}</h2>
            {subtitle && <p className="hint mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-soft btn-xs !h-8 !w-8 !px-0"
            aria-label="닫기"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="thin-scroll overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="dot-modal-foot border-t border-[#e5e8eb] bg-[#fbfcfd] px-5 py-3">{footer}</div>
        )}
      </div>
    </div>
  )
}

export function Empty({ title, desc, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#f2f4f6] text-[#8b95a1]">
        <Icon name="clipboard" className="h-5 w-5" />
      </div>
      <p className="text-[15.5px] font-semibold text-[#4e5968]">{title}</p>
      {desc && <p className="hint mt-1 max-w-[320px]">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Stat({ label, value, caption, tone = 'ink' }) {
  const color =
    tone === 'danger' ? 'text-[#b9473f]' : tone === 'ok' ? 'text-[#2f855a]' : 'text-[#191f28]'
  return (
    <div className="card px-4 py-3.5">
      <p className="text-[13.5px] font-medium text-[#6b7684]">{label}</p>
      <p className={`mt-1 text-[28px] font-bold leading-none tracking-tight ${color}`}>{value}</p>
      {caption && <p className="hint mt-1.5">{caption}</p>}
    </div>
  )
}
