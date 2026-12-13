import { useRef, useState, type ReactNode } from 'react';
import { Check, Plus, X, Paperclip, Link as LinkIcon, StickyNote, Trash2 } from 'lucide-react';
import { COLORS, actions, useData } from '../lib/store';
import { PRIORITY_COLOR, PRIORITY_LABEL, uid } from '../lib/dates';
import { fileIcon, fmtSize, openFile, putFile } from '../lib/files';
import type { Attachment, Priority, SubItem } from '../lib/types';
import { Segmented, cx, inputCls, toast, confirm } from './ui';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block px-1 t-foot font-semibold uppercase tracking-wide text-label-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block px-1 t-foot text-label-2">{hint}</span>}
    </label>
  );
}

export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('list overflow-hidden rounded-[14px] bg-surface', className)}>{children}</div>;
}

export function FormRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center pl-4">
      <div className="row-inner flex min-h-[50px] flex-1 items-center gap-3 py-1.5 pr-3">
        <span className="shrink-0 t-body">{label}</span>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">{children}</div>
      </div>
    </div>
  );
}

export const plainInput = 'min-w-0 flex-1 bg-transparent text-right t-body text-label-2 outline-none placeholder:text-label-3';
export const pillInput = 'rounded-[8px] bg-fill px-2.5 py-1.5 t-body outline-none';

export function ColorPicker({ value, onChange, allowAuto }: { value: string | null; onChange: (c: string | null) => void; allowAuto?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {allowAuto && (
        <button type="button" onClick={() => onChange(null)} aria-label="Automatique"
          className={cx('grid h-8 w-8 place-items-center rounded-full border-2 border-dashed border-label-3 t-cap text-label-2', value === null && 'ring-2 ring-label ring-offset-2 ring-offset-bg')}>A</button>
      )}
      {COLORS.map(c => (
        <button type="button" key={c} onClick={() => onChange(c)} aria-label={`Couleur ${c}`}
          className={cx('h-8 w-8 rounded-full transition', value === c && 'ring-2 ring-label ring-offset-2 ring-offset-bg')} style={{ background: c }} />
      ))}
    </div>
  );
}

export function PriorityPicker({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  return <Segmented value={value} onChange={onChange} options={(['low', 'medium', 'high', 'urgent'] as Priority[]).map(p => ({ value: p, label: PRIORITY_LABEL[p] }))} />;
}

export function PriorityDot({ p }: { p: Priority }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: PRIORITY_COLOR[p] }} title={`Priorité ${PRIORITY_LABEL[p].toLowerCase()}`} />;
}

export function Pill({ children, color, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span className={cx('inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-semibold', className)}
      style={color ? { background: `color-mix(in srgb, ${color} 16%, transparent)`, color } : undefined}>{children}</span>
  );
}

export function ProgressBar({ value, color = 'var(--accent)', className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-fill', className)}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

export function CheckCircle({ done, onClick, color = 'var(--accent)', label }: { done: boolean; onClick: () => void; color?: string; label?: string }) {
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onClick(); try { navigator.vibrate?.(8); } catch { /* */ } }} aria-label={label ?? (done ? 'Marquer non fait' : 'Marquer fait')}
      className={cx('press grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-[1.8px] transition-colors', done ? 'border-transparent text-white' : 'border-label-3')}
      style={done ? { background: color } : undefined}>
      {done && <Check size={14} strokeWidth={3.2} />}
    </button>
  );
}

/** Liste d'étapes / sous-tâches éditable. */
export function SubItemsEditor({ items, onChange, placeholder }: { items: SubItem[]; onChange: (x: SubItem[]) => void; placeholder: string }) {
  const [txt, setTxt] = useState('');
  const add = () => { if (txt.trim()) { onChange([...items, { id: uid(), title: txt.trim(), done: false }]); setTxt(''); } };
  return (
    <Group>
      {items.map(s => (
        <div key={s.id} className="flex items-center gap-3 pl-4">
          <CheckCircle done={s.done} onClick={() => onChange(items.map(x => (x.id === s.id ? { ...x, done: !x.done } : x)))} />
          <div className="row-inner flex min-h-[46px] flex-1 items-center gap-2 pr-2">
            <input value={s.title} onChange={e => onChange(items.map(x => (x.id === s.id ? { ...x, title: e.target.value } : x)))}
              className={cx('min-w-0 flex-1 bg-transparent t-body outline-none', s.done && 'text-label-2 line-through')} />
            <button type="button" onClick={() => onChange(items.filter(x => x.id !== s.id))} aria-label="Retirer" className="p-1.5 text-label-3"><X size={17} /></button>
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3 pl-4">
        <Plus size={20} className="text-accent" />
        <div className="row-inner flex min-h-[46px] flex-1 items-center pr-3">
          <input value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} onBlur={add}
            placeholder={placeholder} className="min-w-0 flex-1 bg-transparent t-body outline-none placeholder:text-label-3" />
        </div>
      </div>
    </Group>
  );
}

/** Pièces jointes d'un événement ou d'une tâche (ou isolées). */
export function AttachmentsEditor({ ownerType, ownerId }: { ownerType: Attachment['ownerType']; ownerId: string | null }) {
  const d = useData();
  const list = d.attachments.filter(a => a.ownerType === ownerType && a.ownerId === ownerId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'link' | 'note' | null>(null);
  const [v1, setV1] = useState('');
  const [v2, setV2] = useState('');

  async function addFiles(files: FileList | null) {
    for (const f of Array.from(files ?? [])) {
      if (f.size > 25 * 1024 * 1024) { toast(`${f.name} : 25 Mo maximum`, 'error'); continue; }
      const id = uid();
      try {
        await putFile(id, f);
        actions.addAttachment({ id, kind: 'file', name: f.name, mime: f.type, size: f.size, url: '', text: '', ownerType, ownerId, createdAt: Date.now() });
      } catch { toast("Impossible d'ajouter le fichier", 'error'); }
    }
  }
  function addOther() {
    if (mode === 'link' && v1.trim()) {
      const url = /^https?:\/\//.test(v1.trim()) ? v1.trim() : `https://${v1.trim()}`;
      actions.addAttachment({ id: uid(), kind: 'link', name: v2.trim() || url.replace(/^https?:\/\//, ''), mime: '', size: 0, url, text: '', ownerType, ownerId, createdAt: Date.now() });
    }
    if (mode === 'note' && v2.trim()) {
      actions.addAttachment({ id: uid(), kind: 'note', name: v1.trim() || 'Note', mime: '', size: 0, url: '', text: v2.trim(), ownerType, ownerId, createdAt: Date.now() });
    }
    setMode(null); setV1(''); setV2('');
  }

  return (
    <div>
      {list.length > 0 && (
        <Group className="mb-2">
          {list.map(a => <AttachmentRow key={a.id} a={a} />)}
        </Group>
      )}
      {mode ? (
        <div className="space-y-2 rounded-[14px] bg-surface p-3">
          {mode === 'link' ? (
            <>
              <input className={inputCls} placeholder="https://…" value={v1} onChange={e => setV1(e.target.value)} autoFocus inputMode="url" />
              <input className={inputCls} placeholder="Titre (facultatif)" value={v2} onChange={e => setV2(e.target.value)} />
            </>
          ) : (
            <>
              <input className={inputCls} placeholder="Titre de la note" value={v1} onChange={e => setV1(e.target.value)} autoFocus />
              <textarea className={cx(inputCls, 'min-h-24 resize-none')} placeholder="Contenu" value={v2} onChange={e => setV2(e.target.value)} />
            </>
          )}
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setMode(null)} className="t-body text-label-2">Annuler</button>
            <button type="button" onClick={addOther} className="t-headline text-accent">Ajouter</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className="press flex flex-col items-center gap-1 rounded-[12px] bg-surface py-3 t-foot font-semibold text-accent"><Paperclip size={18} /> Fichier</button>
          <button type="button" onClick={() => setMode('link')} className="press flex flex-col items-center gap-1 rounded-[12px] bg-surface py-3 t-foot font-semibold text-accent"><LinkIcon size={18} /> Lien</button>
          <button type="button" onClick={() => setMode('note')} className="press flex flex-col items-center gap-1 rounded-[12px] bg-surface py-3 t-foot font-semibold text-accent"><StickyNote size={18} /> Note</button>
        </div>
      )}
      <input ref={fileRef} type="file" multiple hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,image/*,application/*" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

export function AttachmentRow({ a, sub }: { a: Attachment; sub?: string }) {
  const [openNote, setOpenNote] = useState(false);
  async function open() {
    if (a.kind === 'link') window.open(a.url, '_blank', 'noopener');
    else if (a.kind === 'note') setOpenNote(o => !o);
    else { try { await openFile(a.id, a.name); } catch { toast('Fichier introuvable sur cet appareil', 'error'); } }
  }
  return (
    <div className="pl-4">
      <div className="row-inner flex min-h-[52px] items-center gap-3 py-2 pr-2">
        <button type="button" onClick={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="text-[22px]">{a.kind === 'link' ? '🔗' : a.kind === 'note' ? '📝' : fileIcon(a.mime, a.name)}</span>
          <span className="min-w-0">
            <span className="block truncate t-body">{a.name}</span>
            <span className="block truncate t-foot text-label-2">{sub ?? (a.kind === 'file' ? fmtSize(a.size) : a.kind === 'link' ? a.url : a.text.slice(0, 60))}</span>
          </span>
        </button>
        <button type="button" aria-label="Supprimer" onClick={async () => { if (await confirm({ title: `Supprimer « ${a.name} » ?`, confirmLabel: 'Supprimer', destructive: true })) actions.deleteAttachment(a.id); }} className="p-1.5 text-label-3"><Trash2 size={17} /></button>
      </div>
      {openNote && <p className="whitespace-pre-wrap pb-3 pr-4 t-sub text-label-2">{a.text}</p>}
    </div>
  );
}

/* ---------- Graphiques simples ---------- */
export function Bars({ data, height = 140, color = 'var(--accent)', format = (v: number) => String(v) }: { data: { label: string; value: number; highlight?: boolean; color?: string }[]; height?: number; color?: string; format?: (v: number) => string }) {
  const max = Math.max(1, ...data.map(d => d.value));
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="t-cap tabular text-label-2">{d.value ? format(d.value) : ''}</span>
          <div className="w-full rounded-[5px] transition-all duration-700" style={{ height: `calc((100% - 36px) * ${Math.max(d.value ? 0.03 : 0.015, d.value / max)})`, background: d.color ?? color, opacity: d.value ? (d.highlight === false ? 0.45 : 1) : 0.15 }} />
          <span className={cx('max-w-full truncate t-cap', d.highlight ? 'font-bold text-label' : 'text-label-2')}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ parts, size = 132, children }: { parts: { value: number; color: string }[]; size?: number; children?: ReactNode }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = size / 2 - 10, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill)" strokeWidth="14" />
        {total > 0 && parts.filter(p => p.value > 0).map((p, i) => {
          const len = (p.value / total) * c;
          const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth="14" strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-off} />;
          off += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
