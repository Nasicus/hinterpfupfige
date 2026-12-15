import { useState, type FormEvent } from 'react';
import { getNote, getOpponent, getStarter, isRoundDone, NOTE_MAX, saveNote, type Duel } from '../duel';
import { useT } from '../i18n';

// both players' lines on a round, in the order they played it; nothing before you've played it yourself
export function RoundNotes({ d, uid, r, canWrite = false }: { d: Duel; uid: string; r: number; canWrite?: boolean }) {
  const t = useT();
  if (!isRoundDone(d, uid, r)) return null;
  const o = getOpponent(d, uid);
  const myNote = getNote(d, uid, r), theirNote = o ? getNote(d, o, r) : '';
  const mine = myNote ? <p key="me" className="note mine"><b>{t.you}</b>{myNote}</p>
    : canWrite && !d.abandonedBy && <NoteForm key="form" d={d} uid={uid} r={r} />;
  const theirs = theirNote && <p key="them" className="note"><b>{d.names[o!]}</b>{theirNote}</p>;
  if (!mine && !theirs) return null;
  return <div className="notes">{getStarter(d, r) === uid ? [mine, theirs] : [theirs, mine]}</div>;
}

function NoteForm({ d, uid, r }: { d: Duel; uid: string; r: number }) {
  const t = useT();
  const [text, setText] = useState('');
  const [save, setSave] = useState<'idle' | 'saving' | 'error'>('idle');
  const o = getOpponent(d, uid);
  return <>
    <form className="row" onSubmit={handleSubmit}>
      <input value={text} onChange={e => setText(e.target.value)} maxLength={NOTE_MAX} enterKeyHint="send"
        placeholder={t.noteTo(o && d.names[o])} aria-label={t.noteTo(o && d.names[o])} />
      <button className="btn" disabled={!text.trim() || save === 'saving'}>{t.noteSend}</button>
    </form>
    {save === 'error' ? <p className="worth bad">{t.noteFailed}</p> : !isRoundDone(d, o, r) && <p className="worth">{t.noteHidden}</p>}
  </>;

  // the form stays until the duel's snapshot brings the note back
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSave('saving');
    try {
      await saveNote(d.id, uid, r, text);
    } catch {
      setSave('error');
    }
  }
}
