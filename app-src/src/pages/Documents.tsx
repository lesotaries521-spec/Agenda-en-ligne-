import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useData } from '../lib/store';
import { fmtSize } from '../lib/files';
import { fmtDateShort } from '../lib/dates';
import { editors } from '../components/editors';
import { AttachmentRow, AttachmentsEditor, Group } from '../components/shared';
import { Card, Chip, Empty, Page, Section, cx, inputCls } from '../components/ui';

type Kind = 'all' | 'file' | 'link' | 'note';

export default function DocumentsPage() {
  const d = useData();
  const [kind, setKind] = useState<Kind>('all');
  const [q, setQ] = useState('');
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => { navigator.storage?.estimate?.().then(e => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {}); }, [d.attachments.length]);

  const owner = (a: (typeof d.attachments)[number]) => {
    if (a.ownerType === 'event') { const e = d.events.find(x => x.id === a.ownerId); return e ? { label: `📅 ${e.title}`, open: () => editors.viewEvent(e.id) } : null; }
    if (a.ownerType === 'task') { const t = d.tasks.find(x => x.id === a.ownerId); return t ? { label: `☑︎ ${t.title}`, open: () => editors.editTask(t.id) } : null; }
    return null;
  };
  const list = d.attachments.filter(a => (kind === 'all' || a.kind === kind) && (!q.trim() || `${a.name} ${a.text} ${a.url} ${owner(a)?.label ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => b.createdAt - a.createdAt);
  const count = (k: Kind) => (k === 'all' ? d.attachments.length : d.attachments.filter(a => a.kind === k).length);
  const totalSize = d.attachments.reduce((s, a) => s + a.size, 0);

  return (
    <Page wide title="Documents" subtitle="PDF, images, Word, Excel, liens et notes liés à tes événements et tâches">
      <div className="mx-auto max-w-3xl">
        <Section title="Ajouter un document" footer="Les fichiers restent sur cet appareil (25 Mo max. chacun). Pour les lier à un événement ou une tâche, ajoute-les depuis l’événement ou la tâche.">
          <AttachmentsEditor ownerType="none" ownerId={null} />
        </Section>

        <div className="relative mb-3">
          <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-label-2" />
          <input className={cx(inputCls, '!bg-surface pl-10')} placeholder="Rechercher un document" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
          {([['all', 'Tous'], ['file', 'Fichiers'], ['link', 'Liens'], ['note', 'Notes']] as [Kind, string][]).map(([k, l]) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{l} <span className="ml-1 opacity-60">{count(k)}</span></Chip>)}
        </div>

        {list.length ? (
          <Group>
            {list.map(a => {
              const o = owner(a);
              return (
                <div key={a.id}>
                  <AttachmentRow a={a} sub={`${a.kind === 'file' ? fmtSize(a.size) + ' · ' : ''}${fmtDateShort(a.createdAt)}${o ? ' · ' + o.label : ''}`} />
                  {o && <button onClick={o.open} className="mb-2 ml-[52px] t-foot font-semibold text-accent">Ouvrir {a.ownerType === 'event' ? 'l’événement' : 'la tâche'}</button>}
                </div>
              );
            })}
          </Group>
        ) : <Card><Empty icon={<span className="text-[34px]">🗂️</span>} title={q ? 'Aucun résultat' : 'Aucun document'} text={q ? undefined : 'Ajoute un fichier, un lien ou une note ci-dessus.'} /></Card>}

        <p className="mt-4 text-center t-foot text-label-3">
          {d.attachments.length} élément{d.attachments.length > 1 ? 's' : ''} · {fmtSize(totalSize)}
          {usage && usage.quota ? ` · stockage utilisé ${fmtSize(usage.used)} sur ${fmtSize(usage.quota)}` : ''}
        </p>
      </div>
    </Page>
  );
}
