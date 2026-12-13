import { useEffect, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, CircleAlert } from 'lucide-react';
import { back } from '../lib/router';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------- Boutons ---------- */
type Variant = 'filled' | 'tinted' | 'gray' | 'plain' | 'destructive';
export function Button({ variant = 'filled', size = 'lg', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  const v: Record<Variant, string> = {
    filled: 'bg-accent text-white',
    tinted: 'bg-accent-soft text-accent',
    gray: 'bg-fill text-label',
    plain: 'text-accent',
    destructive: 'bg-fill text-red',
  };
  const s = { sm: 'h-8 px-3.5 rounded-full t-sub font-semibold', md: 'h-11 px-5 rounded-[12px] t-headline', lg: 'h-[52px] px-6 rounded-[14px] t-headline' };
  return <button {...p} className={cx('press inline-flex select-none items-center justify-center gap-2 disabled:pointer-events-none disabled:opacity-40', s[size], v[variant], className)} />;
}

export function IconButton({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} {...p} className={cx('press grid h-9 w-9 place-items-center rounded-full', !className?.includes('bg-') && 'bg-fill text-label', className)}>
      {children}
    </button>
  );
}

/* ---------- Mise en page ---------- */
export function Page({ title, subtitle, eyebrow, trailing, backLabel, children, wide }: { title: string; subtitle?: ReactNode; eyebrow?: string; trailing?: ReactNode; backLabel?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cx('mx-auto w-full px-5', wide ? 'max-w-6xl' : 'max-w-3xl')} ><div className="pt-[calc(env(safe-area-inset-top)+10px)] pb-[calc(env(safe-area-inset-bottom)+120px)] lg:pb-16">
      <div className="flex h-11 items-center justify-between">
        {backLabel ? (
          <button onClick={() => back('/')} className="press -ml-2 flex items-center t-body text-accent"><ChevronLeft size={26} strokeWidth={2.2} />{backLabel}</button>
        ) : <span />}
        <div className="flex items-center gap-2">{trailing}</div>
      </div>
      <header className="mb-6 anim-in">
        {eyebrow && <p className="t-foot font-semibold uppercase tracking-wide text-label-2">{eyebrow}</p>}
        <h1 className="t-large">{title}</h1>
        {subtitle && <p className="mt-1 t-sub text-label-2">{subtitle}</p>}
      </header>
      {children}
    </div></div>
  );
}

export function Section({ title, action, footer, children, className }: { title?: string; action?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mb-8 anim-in', className)}>
      {(title || action) && (
        <div className="mb-2 flex items-end justify-between px-1">
          {title && <h2 className="t-title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
      {footer && <p className="mt-2 px-4 t-foot text-label-2">{footer}</p>}
    </section>
  );
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return <div onClick={onClick} className={cx('overflow-hidden rounded-[18px] bg-surface', onClick && 'press cursor-pointer', className)}>{children}</div>;
}

export function List({ children }: { children: ReactNode }) {
  return <div className="list overflow-hidden rounded-[18px] bg-surface">{children}</div>;
}

export function Row({ icon, iconBg, title, subtitle, value, chevron, onClick, href, destructive, children }: {
  icon?: ReactNode; iconBg?: string; title: ReactNode; subtitle?: ReactNode; value?: ReactNode; chevron?: boolean; onClick?: () => void; href?: string; destructive?: boolean; children?: ReactNode;
}) {
  const inner = (
    <>
      {icon && <span className={cx('grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[8px] text-white', iconBg ?? 'bg-accent')}>{icon}</span>}
      <span className="row-inner flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-4">
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate t-body', destructive && 'text-red')}>{title}</span>
          {subtitle && <span className="block truncate t-foot text-label-2">{subtitle}</span>}
        </span>
        {value !== undefined && <span className="shrink-0 t-body text-label-2 tabular">{value}</span>}
        {children}
        {chevron && <ChevronRight size={18} className="shrink-0 text-label-3" strokeWidth={2.4} />}
      </span>
    </>
  );
  const cls = 'flex w-full items-center gap-3 pl-4 text-left transition-colors active:bg-fill';
  if (href) return <a href={href} className={cls}>{inner}</a>;
  if (onClick) return <button onClick={onClick} className={cls}>{inner}</button>;
  return <div className={cls.replace(' active:bg-fill', '')}>{inner}</div>;
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  const i = Math.max(0, options.findIndex(o => o.value === value));
  return (
    <div className={cx('relative grid rounded-[10px] bg-fill p-[2px]', className)} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <span className="absolute top-[2px] bottom-[2px] rounded-[8px] bg-surface shadow-[0_2px_6px_rgba(0,0,0,.08)] transition-all duration-300 dark:bg-fill-2"
        style={{ left: `calc(${(i / options.length) * 100}% + 2px)`, width: `calc(${100 / options.length}% - 4px)` }} />
      {options.map(o => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cx('relative z-10 h-8 t-foot font-semibold transition-colors', o.value === value ? 'text-label' : 'text-label-2')}>{o.label}</button>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className={cx('press h-8 shrink-0 rounded-full px-3.5 t-sub font-medium transition-colors', active ? 'bg-label text-surface' : 'bg-fill text-label')}>{children}</button>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-green' : 'bg-fill-2')}>
      <span className={cx('absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,.15)] transition-all duration-200', checked ? 'left-[22px]' : 'left-[2px]')} />
    </button>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-12 text-center anim-in">
      <div className="mb-3 text-label-3">{icon}</div>
      <p className="t-headline">{title}</p>
      {text && <p className="mt-1 max-w-xs t-sub text-label-2">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
  return (
    <div className="min-w-0">
      <p className="t-foot text-label-2">{label}</p>
      <p className="tabular"><span className="text-[26px] leading-8 font-semibold tracking-tight">{value}</span>{unit && <span className="ml-1 t-sub text-label-2">{unit}</span>}</p>
    </div>
  );
}

export const inputCls = 'w-full rounded-[12px] bg-fill px-4 py-3 t-body outline-none placeholder:text-label-3 focus:ring-2 focus:ring-accent/40';

/* ---------- Feuille modale ---------- */
export function Sheet({ open, onClose, title, children, action, actionLabel = 'OK', actionDisabled, full, cancelLabel = 'Annuler' }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; action?: () => void; actionLabel?: string; actionDisabled?: boolean; full?: boolean; cancelLabel?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 anim-fade sm:items-center sm:p-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title}
        className={cx('flex w-full max-w-lg flex-col rounded-t-[14px] bg-bg anim-sheet sm:rounded-[18px]', full ? 'h-[94dvh] sm:h-[88vh]' : 'max-h-[90dvh]')}>
        <div className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-fill-2 sm:hidden" />
        <div className="grid grid-cols-[1fr_auto_1fr] items-center px-4 pt-2 pb-2">
          <button onClick={onClose} className="justify-self-start t-body text-accent">{cancelLabel}</button>
          <h2 className="t-headline">{title}</h2>
          {action ? <button data-sheet-action onClick={action} disabled={actionDisabled} className="justify-self-end t-headline text-accent disabled:opacity-35">{actionLabel}</button> : <span />}
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Toasts ---------- */
interface ToastItem { id: number; msg: string; kind: 'ok' | 'error' }
let toasts: ToastItem[] = [];
const tl = new Set<() => void>();
export function toast(msg: string, kind: 'ok' | 'error' = 'ok') {
  const id = Date.now() + Math.random();
  toasts = [...toasts, { id, msg, kind }]; tl.forEach(l => l());
  setTimeout(() => { toasts = toasts.filter(t => t.id !== id); tl.forEach(l => l()); }, 2400);
}
export function ToastHost() {
  const list = useSyncExternalStore(l => { tl.add(l); return () => tl.delete(l); }, () => toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+10px)] z-[70] flex flex-col items-center gap-2 px-4">
      {list.map(t => (
        <div key={t.id} className="material flex items-center gap-2 rounded-full px-4 py-2.5 t-sub font-medium shadow-[0_8px_30px_rgba(0,0,0,.12)] anim-in">
          {t.kind === 'ok' ? <CircleCheck size={18} className="text-green" /> : <CircleAlert size={18} className="text-red" />}{t.msg}
        </div>
      ))}
    </div>
  );
}

/* ---------- Confirmation (feuille d'action) ---------- */
interface Req { title: string; message?: string; confirmLabel: string; destructive?: boolean; resolve: (v: boolean) => void }
let req: Req | null = null;
const cl = new Set<() => void>();
export function confirm(o: Omit<Req, 'resolve'>): Promise<boolean> {
  return new Promise(resolve => { req = { ...o, resolve }; cl.forEach(l => l()); });
}
export function ConfirmHost() {
  const r = useSyncExternalStore(l => { cl.add(l); return () => cl.delete(l); }, () => req);
  const [, f] = useState(0);
  const close = (v: boolean) => { r?.resolve(v); req = null; cl.forEach(l => l()); f(x => x + 1); };
  if (!r) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-2 pb-[calc(env(safe-area-inset-bottom)+8px)] anim-fade sm:items-center" onMouseDown={e => e.target === e.currentTarget && close(false)}>
      <div className="w-full max-w-sm anim-sheet">
        <div className="material overflow-hidden rounded-[14px] text-center">
          <div className="px-4 py-3.5 hairline">
            <p className="t-foot font-semibold text-label-2">{r.title}</p>
            {r.message && <p className="mt-1 t-foot text-label-2">{r.message}</p>}
          </div>
          <button onClick={() => close(true)} className={cx('h-14 w-full text-[20px] active:bg-fill', r.destructive ? 'text-red' : 'text-accent')}>{r.confirmLabel}</button>
        </div>
        <button onClick={() => close(false)} className="mt-2 h-14 w-full rounded-[14px] bg-surface text-[20px] font-semibold text-accent active:bg-fill">Annuler</button>
      </div>
    </div>
  );
}
