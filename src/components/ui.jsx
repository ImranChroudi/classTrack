import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  MoreHorizontal,
  Search,
  Sparkles,
  TriangleAlert,
  UploadCloud,
  X,
} from 'lucide-react'
import { cn, avatarTone, initials } from '../lib/utils'
import { SESSION_STATUS_META, STATUS_META } from '../lib/constants.js'
import { useBodyLock } from '../lib/hooks'

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  soft: 'btn-soft',
  success: 'btn-success',
  danger: 'btn-danger',
  'danger-soft': 'btn-danger-soft',
  blue: 'btn-blue',
}

export const buttonClass = (variant = 'secondary', size = 'md', extra = '') =>
  cn('btn', VARIANTS[variant] ?? 'btn-secondary', size === 'sm' && 'btn-sm', size === 'lg' && 'btn-lg', extra)

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  block = false,
  className,
  children,
  ...props
}) {
  return (
    <button
      type="button"
      className={buttonClass(variant, size, cn(block && 'btn-block', className))}
      disabled={props.disabled || loading}
      {...props}
    >
      {loading ? <Loader2 size={15} className="spin" aria-hidden="true" /> : Icon ? <Icon size={15} aria-hidden="true" /> : null}
      {children}
      {IconRight ? <IconRight size={15} aria-hidden="true" /> : null}
    </button>
  )
}

export function AutofillButton({ onClick, label = 'Autofill', className, disabled }) {
  return (
    <Button
      type="button"
      variant="soft"
      size="sm"
      icon={Sparkles}
      className={className}
      onClick={onClick}
      disabled={disabled}
    >
      {label}
    </Button>
  )
}

export function IconButton({ label, icon: Icon, size = 15, className, ...props }) {
  return (
    <button type="button" className={cn('icon-btn', className)} aria-label={label} title={label} {...props}>
      <Icon size={size} aria-hidden="true" />
    </button>
  )
}

export function LinkButton({ to, variant = 'secondary', size = 'md', icon: Icon, className, children }) {
  return (
    <Link to={to} className={buttonClass(variant, size, className)}>
      {Icon ? <Icon size={15} aria-hidden="true" /> : null}
      {children}
    </Link>
  )
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Card({ className, children, ...props }) {
  return (
    <section className={cn('card', className)} {...props}>
      {children}
    </section>
  )
}

export function CardHead({ title, description, actions, className }) {
  return (
    <div className={cn('card-head', className)}>
      <div className="grow">
        {typeof title === 'string' ? <h3>{title}</h3> : title}
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="card-head-actions">{actions}</div> : null}
    </div>
  )
}

export function CardBody({ className, flush, children }) {
  return <div className={cn(flush ? 'card-body-flush' : 'card-body', className)}>{children}</div>
}

export function CardFoot({ className, children }) {
  return <div className={cn('card-foot', className)}>{children}</div>
}

/* ------------------------------------------------------------------ */
/* Badges & avatars                                                    */
/* ------------------------------------------------------------------ */

export function Badge({ tone = 'neutral', dot = false, icon: Icon, children, className }) {
  return (
    <span className={cn('badge', `badge-${tone}`, className)}>
      {dot ? <span className="dot" aria-hidden="true" /> : null}
      {Icon ? <Icon size={11} aria-hidden="true" /> : null}
      {children}
    </span>
  )
}

export function StatusBadge({ status, className }) {
  const meta = STATUS_META[status]
  if (!meta) return <Badge tone="outline">Not marked</Badge>
  return (
    <span className={cn('badge', meta.badge, className)}>
      <span className="dot" aria-hidden="true" />
      {meta.label}
    </span>
  )
}

export function SessionStatusBadge({ status, className }) {
  const meta = SESSION_STATUS_META[status] ?? SESSION_STATUS_META.scheduled
  return (
    <span className={cn('badge', meta.badge, className)}>
      <span className="dot" aria-hidden="true" />
      {meta.label}
    </span>
  )
}

export function Avatar({ name = '', src, size = 'md', tone, className }) {
  const sizeClass = size === 'sm' ? 'avatar-sm' : size === 'lg' ? 'avatar-lg' : size === 'xl' ? 'avatar-xl' : ''
  return (
    <span className={cn('avatar', sizeClass, tone ?? avatarTone(name), className)} aria-hidden={!name}>
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  )
}

export function AvatarStack({ names = [], max = 4, size = 'sm' }) {
  const visible = names.slice(0, max)
  const rest = names.length - visible.length
  return (
    <div className="avatar-stack" aria-label={`${names.length} people`}>
      {visible.map((name, index) => (
        <Avatar key={`${name}-${index}`} name={name} size={size} />
      ))}
      {rest > 0 ? (
        <span className={cn('avatar', size === 'sm' && 'avatar-sm')} title={`${rest} more`}>
          +{rest}
        </span>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Forms                                                               */
/* ------------------------------------------------------------------ */

export function Field({ label, htmlFor, hint, error, required, children, className }) {
  return (
    <div className={cn('field', className)}>
      {label ? (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
          {required ? <span className="req" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}

export function Input({ invalid, className, ...props }) {
  return <input className={cn('input', invalid && 'is-invalid', className)} {...props} />
}

export function Textarea({ invalid, className, ...props }) {
  return <textarea className={cn('textarea', invalid && 'is-invalid', className)} {...props} />
}

export function Select({ invalid, className, children, ...props }) {
  return (
    <select className={cn('select', invalid && 'is-invalid', className)} {...props}>
      {children}
    </select>
  )
}

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={cn('checkbox', className)}>
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  )
}

export function Switch({ label, className, ...props }) {
  return (
    <label className={cn('switch', className)}>
      <input type="checkbox" role="switch" {...props} />
      <span className="track" aria-hidden="true" />
      <span>{label}</span>
    </label>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className, inputClassName, onClear }) {
  return (
    <div className={cn('input-icon', className)}>
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        className={cn('input input-sm', inputClassName)}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-label={placeholder}
      />
      {value ? (
        <button
          type="button"
          className="icon-btn"
          style={{ position: 'absolute', right: 2, top: '50%', transform: 'translateY(-50%)', width: 28, height: 28 }}
          aria-label="Clear search"
          onClick={() => (onClear ? onClear() : onChange(''))}
        >
          <X size={13} />
        </button>
      ) : null}
    </div>
  )
}

export function Kbd({ children }) {
  return <kbd className="kbd">{children}</kbd>
}

/* ------------------------------------------------------------------ */
/* Modal, drawer, confirm                                              */
/* ------------------------------------------------------------------ */

function useEscape(open, onClose) {
  useEffect(() => {
    if (!open) return undefined
    const handler = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, onClose])
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnOverlay = true,
  className,
}) {
  useBodyLock(open)
  useEscape(open, onClose)
  const titleId = useId()
  if (!open) return null
  return createPortal(
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (closeOnOverlay && event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        className={cn('modal', size === 'lg' && 'modal-lg', size === 'xl' && 'modal-xl', className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-head">
          <div className="grow">
            <h2 id={titleId}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <IconButton label="Close dialog" icon={X} onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  icon: Icon = AlertCircle,
  loading = false,
}) {
  useEscape(open, onClose)
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className={cn('confirm-icon', variant === 'primary' && 'primary', variant === 'success' && 'warning')}>
        <Icon size={21} />
      </div>
      <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.65 }}>{description}</p>
    </Modal>
  )
}

export function Drawer({ open, onClose, title, description, children, footer, width = 500 }) {
  useBodyLock(open)
  useEscape(open, onClose)
  if (!open) return null
  return createPortal(
    <div
      className="drawer-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <aside className="drawer" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <div className="grow">
            <h2 style={{ fontSize: 17 }}>{title}</h2>
            {description ? <p className="small muted mt-4">{description}</p> : null}
          </div>
          <IconButton label="Close panel" icon={X} onClick={onClose} />
        </div>
        <div className="drawer-body">{children}</div>
        {footer ? <div className="drawer-foot">{footer}</div> : null}
      </aside>
    </div>,
    document.body,
  )
}

/* ------------------------------------------------------------------ */
/* Tabs & segmented                                                    */
/* ------------------------------------------------------------------ */

export function Tabs({ items, value, onChange, className }) {
  return (
    <div className={cn('tabs', className)} role="tablist">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={value === item.key}
          className={cn('tab', value === item.key && 'active')}
          onClick={() => onChange(item.key)}
        >
          {item.icon ? <item.icon size={14} aria-hidden="true" /> : null}
          {item.label}
          {item.count != null ? <span className="tab-count">{item.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function Segmented({ options, value, onChange, className, ariaLabel }) {
  return (
    <div className={cn('segmented', className)} role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={cn(value === option.value && 'active')}
          onClick={() => onChange(option.value)}
        >
          {option.icon ? <option.icon size={13} aria-hidden="true" /> : null}
          {option.label}
          {option.count != null ? <span className="count">{option.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Empty, error, loading                                               */
/* ------------------------------------------------------------------ */

export function EmptyState({ icon: Icon, title, description, action, secondaryAction, small = false, className }) {
  return (
    <div className={cn('empty', small && 'empty-sm', className)}>
      {Icon ? (
        <div className="empty-icon">
          <Icon size={small ? 19 : 23} aria-hidden="true" />
        </div>
      ) : null}
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action || secondaryAction ? (
        <div className="empty-actions">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, className }) {
  return (
    <div className={cn('error-state', className)} role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <div className="grow">
        <div className="es-title">{title}</div>
        {message ? <div className="es-desc">{message}</div> : null}
        {onRetry ? (
          <button type="button" className="link-btn mt-8" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function Notice({ tone = 'info', icon: Icon = Info, children, className }) {
  return (
    <div className={cn('notice', `notice-${tone}`, className)} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon size={16} aria-hidden="true" />
      <div className="grow">{children}</div>
    </div>
  )
}

export function Spinner({ size = 'md', className }) {
  return <span className={cn('spinner', size === 'lg' && 'spinner-lg', className)} aria-hidden="true" />
}

export function PageLoader({ label = 'Loading workspace…' }) {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <div className="stack" style={{ alignItems: 'center', gap: 12 }}>
        <Spinner size="lg" />
        <span className="small muted">{label}</span>
      </div>
    </div>
  )
}

export function Skeleton({ className, style }) {
  return <div className={cn('skeleton', className)} style={style} aria-hidden="true" />
}

export function TableSkeleton({ rows = 6, cols = 4 }) {
  return (
    <div style={{ padding: 20 }} aria-hidden="true">
      <Skeleton className="sk-title" />
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 18, padding: '11px 0' }}>
          {Array.from({ length: cols }).map((__, colIndex) => (
            <Skeleton key={colIndex} className="sk-text" style={{ width: colIndex === 0 ? '70%' : '48%' }} />
          ))}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Stats, progress, pagination                                         */
/* ------------------------------------------------------------------ */

export function StatCard({ label, value, unit, icon: Icon, tone = 'indigo', foot, trend, className }) {
  return (
    <div className={cn('stat', className)}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {Icon ? (
          <span className={cn('stat-icon', tone !== 'indigo' && tone)}>
            <Icon size={16} aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="stat-value">
        {value}
        {unit ? <span className="unit"> {unit}</span> : null}
      </div>
      {(foot || trend) && (
        <div className="stat-foot">
          {trend ? (
            <span className={cn('trend', trend.direction)}>
              {trend.direction === 'up' ? '↑' : trend.direction === 'down' ? '↓' : '→'} {trend.value}
            </span>
          ) : null}
          {foot}
        </div>
      )}
    </div>
  )
}

export function Progress({ value = 0, tone = '', large = false, className, label }) {
  return (
    <div
      className={cn('progress', tone, large && 'progress-lg', className)}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function MeterRow({ value, tone, label }) {
  return (
    <div className="meter-row">
      <Progress value={value} tone={tone} label={label} />
      <span className="meter-val">{value}%</span>
    </div>
  )
}

export function Pagination({ page, pages, total, onChange, pageSize }) {
  if (!pages || pages <= 1) return null
  const start = (page - 1) * (pageSize ?? 10) + 1
  const end = Math.min(total ?? page * (pageSize ?? 10), page * (pageSize ?? 10))
  return (
    <div className="card-foot">
      <span>
        Showing <strong className="tabular">{start}–{end}</strong> of <strong className="tabular">{total}</strong>
      </span>
      <div className="pagination">
        <button type="button" className="page-btn" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft size={14} />
        </button>
        {Array.from({ length: Math.min(pages, 5) }).map((_, index) => {
          const number = Math.max(1, Math.min(pages - 4, page - 2)) + index
          if (number > pages) return null
          return (
            <button
              key={number}
              type="button"
              className={cn('page-btn', number === page && 'active')}
              onClick={() => onChange(number)}
              aria-current={number === page ? 'page' : undefined}
            >
              {number}
            </button>
          )
        })}
        <button type="button" className="page-btn" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

export function Menu({ button, children, align = 'right', className }) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0 })
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const width = menuRef.current?.offsetWidth ?? 220
    let left = align === 'right' ? rect.right - width : rect.left
    left = Math.max(8, Math.min(window.innerWidth - width - 8, left))
    setPosition({ top: rect.bottom + 6, left })
  }, [align])

  useEffect(() => {
    if (!open) return undefined
    updatePosition()
    const onScroll = () => setOpen(false)
    window.addEventListener('scroll', onScroll, true)
    const onDown = (event) => {
      if (triggerRef.current?.contains(event.target)) return
      if (menuRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open, updatePosition])

  return (
    <span className={cn('popover-anchor', className)} ref={triggerRef}>
      <span onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open}>
        {button}
      </span>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              className="popover"
              role="menu"
              style={{ position: 'fixed', top: position.top, left: position.left, right: 'auto' }}
              onClick={() => setOpen(false)}
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </span>
  )
}

export function MenuItem({ icon: Icon, children, danger, ...props }) {
  return (
    <button type="button" className={cn('popover-item', danger && 'danger')} role="menuitem" {...props}>
      {Icon ? <Icon size={14} aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

export function MenuLink({ icon: Icon, to, children }) {
  return (
    <Link to={to} className="popover-item" role="menuitem">
      {Icon ? <Icon size={14} aria-hidden="true" /> : null}
      {children}
    </Link>
  )
}

export function MenuSeparator() {
  return <div className="popover-sep" />
}

export function MoreMenu({ children, label = 'More actions' }) {
  return (
    <Menu button={<IconButton label={label} icon={MoreHorizontal} />}>
      {children}
    </Menu>
  )
}

/* ------------------------------------------------------------------ */
/* Page header, stepper, file drop                                     */
/* ------------------------------------------------------------------ */

export function PageHeader({ eyebrow, title, subtitle, actions, back, className }) {
  return (
    <div className={cn('page-head', className)}>
      <div className="grow">
        {back ? (
          <Link
            to={back.to}
            className="row gap-6 small muted"
            style={{ marginBottom: 7, textDecoration: 'none', fontWeight: 550 }}
          >
            <ArrowLeft size={13} /> {back.label}
          </Link>
        ) : null}
        {eyebrow ? <div className="eyebrow" style={{ marginBottom: 5 }}>{eyebrow}</div> : null}
        <div className="ph-title">
          <h1>{title}</h1>
        </div>
        {subtitle ? <p className="ph-sub">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-head-actions">{actions}</div> : null}
    </div>
  )
}

export function Stepper({ steps, current }) {
  return (
    <div className="stepper" aria-label={`Step ${current + 1} of ${steps.length}`}>
      {steps.map((step, index) => (
        <div key={step.label} className="row grow" style={{ gap: 0 }}>
          <div className={cn('step', index === current && 'active', index < current && 'done')}>
            <span className="step-num">
              {index < current ? <Check size={12} /> : index + 1}
            </span>
            <span className="step-label">{step.label}</span>
          </div>
          {index < steps.length - 1 ? <div className={cn('step-line', index < current && 'done')} /> : null}
        </div>
      ))}
    </div>
  )
}

export function FileDropzone({
  onFiles,
  accept = '.csv,.xlsx,.xls,.png,.jpg,.jpeg,.pdf',
  multiple = false,
  title = 'Drop a file here or click to browse',
  subtitle = 'CSV, Excel, PNG, JPG or PDF · up to 10 MB',
  formats = ['CSV', 'XLSX', 'PNG', 'JPG'],
  disabled = false,
}) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  const handleFiles = (fileList) => {
    const files = Array.from(fileList ?? [])
    if (files.length) onFiles(multiple ? files : [files[0]])
  }

  return (
    <div
      className={cn('dropzone', dragging && 'dragging')}
      role="button"
      tabIndex={0}
      aria-disabled={disabled}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !disabled) {
          event.preventDefault()
          inputRef.current?.click()
        }
      }}
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        if (!disabled) handleFiles(event.dataTransfer.files)
      }}
    >
      <div className="dz-icon">
        <UploadCloud size={20} />
      </div>
      <div className="dz-title">{title}</div>
      <div className="dz-sub">{subtitle}</div>
      <div className="dz-formats">
        {formats.map((format) => (
          <span key={format} className="badge badge-outline" style={{ height: 20, fontSize: 10 }}>
            {format}
          </span>
        ))}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
    </div>
  )
}

export function DefinitionList({ items, className }) {
  return (
    <dl className={cn('definition-list', className)}>
      {items.map((item) => (
        <div key={item.label} style={{ display: 'contents' }}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function CopyButton({ value, label = 'Copy', className }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={cn('btn btn-secondary btn-sm', className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check size={13} /> : null}
      {copied ? 'Copied' : label}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

const ToastContext = createContext(null)

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}

const TOAST_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: TriangleAlert,
  info: Info,
}

let toastCounter = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((items) => items.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (type, title, description) => {
      toastCounter += 1
      const id = toastCounter
      setToasts((items) => [...items, { id, type, title, description }].slice(-4))
      setTimeout(() => dismiss(id), 4600)
      return id
    },
    [dismiss],
  )

  const api = useMemo(
    () => ({
      success: (title, description) => push('success', title, description),
      error: (title, description) => push('error', title, description),
      warning: (title, description) => push('warning', title, description),
      info: (title, description) => push('info', title, description),
      dismiss,
    }),
    [push, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => {
          const Icon = TOAST_ICONS[item.type] ?? Info
          return (
            <div key={item.id} className={cn('toast', item.type)} role="status">
              <span className="t-icon">
                <Icon size={15} />
              </span>
              <div className="grow">
                <div className="t-title">{item.title}</div>
                {item.description ? <div className="t-desc">{item.description}</div> : null}
              </div>
              <button type="button" className="icon-btn t-close" style={{ width: 24, height: 24 }} onClick={() => dismiss(item.id)} aria-label="Dismiss notification">
                <X size={13} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
