import { useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { PlayerInput } from '../../hooks/useAuctionSync';
import { isAvailable, type Player } from '../../store/useAuctionStore';
import {
  Button, EmptyState, Field, IconButton, Input, Modal, Money, Pill, PlayerPortrait, RolePill, Segmented, Select, Surface, TeamCrest,
} from '../../components/ui';
import { ROLES, type TabProps } from './shared';

const EMPTY_PLAYER: PlayerInput = {
  name: '',
  role: 'Batter',
  basePrice: 30,
  nationality: 'India',
  age: null,
  image: '',
  setNumber: 1,
  setName: 'Uncategorized',
  points: 50,
};

type Status = 'all' | 'available' | 'sold' | 'unsold';

export default function PlayersTab({ sync, onError }: TabProps) {
  const { players: allPlayers, teams, addPlayer, updatePlayer, removePlayer } = sync;
  const players = allPlayers.filter((p) => !p.retained);

  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState<Status>('all');
  const [editing, setEditing] = useState<Player | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PlayerInput>(EMPTY_PLAYER);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Player | null>(null);

  const filtered = players.filter((p) => {
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || p.name.toLowerCase().includes(q) || p.nationality.toLowerCase().includes(q);
    const matchesRole = role === 'all' || p.role === role;
    const matchesStatus =
      status === 'all' ||
      (status === 'sold' && p.sold) ||
      (status === 'unsold' && p.unsold && !p.sold) ||
      (status === 'available' && isAvailable(p));
    return matchesQuery && matchesRole && matchesStatus;
  });

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_PLAYER);
    setFormError(null);
    setFormOpen(true);
  };
  const openEdit = (p: Player) => {
    setEditing(p);
    setForm({
      name: p.name, role: p.role, basePrice: p.basePrice, nationality: p.nationality, age: p.age,
      image: p.image, setNumber: p.setNumber, setName: p.setName, points: p.points,
    });
    setFormError(null);
    setFormOpen(true);
  };
  const close = () => setFormOpen(false);

  const save = async () => {
    if (!form.name.trim()) return;
    const result = editing ? await updatePlayer(editing.id, form) : await addPlayer({ ...form, name: form.name.trim() });
    if (!result.success) {
      setFormError(result.message);
      return;
    }
    close();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const result = await removePlayer(deleting.id);
    onError(result.success ? null : result.message);
    setDeleting(null);
  };

  const exportPlayers = () => {
    const uri = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(players, null, 2));
    const link = document.createElement('a');
    link.setAttribute('href', uri);
    link.setAttribute('download', 'players-data.json');
    link.click();
  };

  const count = (s: Status) =>
    s === 'all' ? players.length : players.filter((p) => (s === 'sold' ? p.sold : s === 'unsold' ? p.unsold && !p.sold : isAvailable(p))).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-72">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or nation" leading={<Search className="h-4 w-4" />} />
        </div>
        <Select value={role} onChange={(e) => setRole(e.target.value)} className="!w-44" aria-label="Role">
          <option value="all">All roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </Select>
        <Segmented
          value={status}
          onChange={setStatus}
          options={(['all', 'available', 'sold', 'unsold'] as Status[]).map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1), count: count(s) }))}
        />
        <div className="ml-auto flex gap-2">
          <Button onClick={exportPlayers} icon={<Download className="h-4 w-4" />}>Export</Button>
          <Button variant="primary" onClick={openAdd} icon={<Plus className="h-4 w-4" />}>Add player</Button>
        </div>
      </div>

      <Surface padded={false} className="overflow-hidden">
        <div className="scroll-thin max-h-[calc(100vh-15rem)] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-ink-900">
              <tr className="border-b border-line text-left">
                {['Player', 'Role', 'Set', 'Rating', 'Base', 'Status', ''].map((h, i) => (
                  <th
                    key={i}
                    className={`eyebrow whitespace-nowrap px-4 py-3 font-semibold ${h === 'Base' || h === 'Rating' ? 'text-right' : ''} ${h === 'Set' ? 'hidden xl:table-cell' : ''}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((p) => {
                const team = teams.find((t) => t.id === p.teamId);
                return (
                  <tr key={p.id} className="group hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <PlayerPortrait name={p.name} image={p.image} className="h-9 w-9 rounded-ctl" initialsClassName="text-xs" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{p.name}</p>
                          <p className="truncate text-xs text-lo">{p.nationality}{p.age ? ` · ${p.age}` : ''}<span className="xl:hidden"> · {p.setName}</span></p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5"><RolePill role={p.role} /></td>
                    <td className="hidden max-w-[14rem] truncate px-4 py-2.5 text-mid xl:table-cell">{p.setName}</td>
                    <td className="num px-4 py-2.5 text-right text-mid">{p.points}</td>
                    <td className="px-4 py-2.5 text-right"><Money lakhs={p.basePrice} /></td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {p.sold ? (
                        <span className="flex items-center gap-2">
                          {team && <TeamCrest logo={team.logo} shortName={team.shortName} color={team.primaryColor || team.color} className="h-6 w-6 text-[8px]" />}
                          <Money lakhs={p.price} className="font-semibold text-gold" />
                        </span>
                      ) : p.unsold ? (
                        <Pill tone="unsold">Unsold</Pill>
                      ) : (
                        <Pill>Available</Pill>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <span className="inline-flex opacity-60 transition-opacity group-hover:opacity-100">
                        <IconButton label={`Edit ${p.name}`} onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></IconButton>
                        <IconButton label={`Delete ${p.name}`} onClick={() => setDeleting(p)} className="hover:!text-live"><Trash2 className="h-4 w-4" /></IconButton>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && <EmptyState title="No players" body="Nothing matches these filters." />}
        </div>
      </Surface>

      {/* Add / edit drawer */}
      <Modal
        open={formOpen}
        onClose={close}
        variant="drawer"
        width="max-w-md"
        title={editing ? 'Edit player' : 'Add player'}
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={save} disabled={!form.name.trim() || form.basePrice <= 0}>
              {editing ? 'Save changes' : 'Add player'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <PlayerPortrait name={form.name || '?'} image={form.image} className="h-20 w-16 rounded-ctl" initialsClassName="text-xl" />
            <div className="flex-1">
              <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Player name" autoFocus /></Field>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Role">
              <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label="Nationality"><Input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} /></Field>
            <Field label="Base price (lakhs)"><Input type="number" min={1} value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: Number(e.target.value) || 0 })} /></Field>
            <Field label="Age"><Input type="number" min={15} max={50} value={form.age ?? ''} onChange={(e) => setForm({ ...form, age: e.target.value ? Number(e.target.value) : null })} /></Field>
            <Field label="Rating (0–100)">
              <Input type="number" min={0} max={100} value={form.points} onChange={(e) => setForm({ ...form, points: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
            </Field>
            <Field label="Set number"><Input type="number" min={1} value={form.setNumber} onChange={(e) => setForm({ ...form, setNumber: Number(e.target.value) || 1 })} /></Field>
          </div>
          <Field label="Set name"><Input value={form.setName} onChange={(e) => setForm({ ...form, setName: e.target.value })} /></Field>
          <Field label="Photo" hint="A /players/… path from the photo cache, or a web address.">
            <Input value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="/players/name.jpg" />
          </Field>
          {formError && <p className="text-sm font-semibold text-live">{formError}</p>}
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete player?"
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" onClick={confirmDelete}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-mid">{deleting?.name} will be removed from the player pool.</p>
      </Modal>
    </div>
  );
}
