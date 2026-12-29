/**
 * Export and import card (the one new feature in this refactor).
 * Export downloads the full dataset as JSON. Import validates a file or pasted text (an export or a legacy
 * backup) and shows the counts next to the current data before anything is written. The user then picks
 * merge or replace (replace asks for confirmation). An automatic export of the current data is saved first.
 */
import { toYmd } from '../../domain/dates';
import { combine, countDataset, exportFilename, exportJson, parseImport, type Counts } from '../../data/exportImport';
import type { AppState } from '../../data/schema';
import { downloadFile } from '../../platform/downloads';
import { applyFeatures, ask, toast } from '../app/frame';
import { byId, input, paint, repo } from '../app/store';
import { Slot } from '../components/Slot';
import { grid } from '../log/log';
import { renderAll } from '../render';

const TEXTAREA = { width: '100%', fontSize: '16px', borderRadius: '10px', border: '1px solid var(--line)', background: 'var(--card)', padding: '10px' };
let incoming: AppState | null = null;

export const ExportImportCard = () => (
  <div className="card" id="xcard">
    <h2>Export and import</h2>
    <p className="mute" style={{ marginTop: '0' }}>
      A complete copy of your data as a JSON file. Importing checks the file and shows what it contains before anything changes, and saves an export of your
      current data first.
    </p>
    <div className="chips">
      <button id="xexp">Export data</button>
      <button id="xpick">Import a file</button>
    </div>
    <input type="file" id="xfile" accept="application/json,.json" hidden />
    <label className="mute" htmlFor="xtext" style={{ display: 'block', marginTop: '12px' }}>
      Or paste an export or backup here
    </label>
    <textarea id="xtext" rows={3} style={TEXTAREA}></textarea>
    <button id="xcheck" style={{ marginTop: '8px' }}>
      Check import
    </button>
    <Slot id="xpreview" />
  </div>
);

const ROWS: [keyof Counts, string][] = [
  ['days', 'Training days'],
  ['sets', 'Sets'],
  ['exercises', 'Exercises'],
  ['routines', 'Routines'],
  ['statusEntries', 'Status entries'],
  ['bodyweightEntries', 'Bodyweight entries'],
];
const range = (c: Counts) => (c.firstDay ? `${c.firstDay} to ${c.lastDay}` : '–');

function showPreview(text: string) {
  const parsed = parseImport(text);
  if (!parsed.ok) {
    incoming = null;
    return paint('xpreview', <p className="mute" style={{ color: 'var(--acc)' }}>{`Can’t import: ${parsed.error}.`}</p>);
  }
  incoming = parsed.data;
  const now = countDataset(repo.state as AppState),
    inc = countDataset(parsed.data);
  paint(
    'xpreview',
    <div style={{ marginTop: '12px' }}>
      <b>{parsed.source === 'export' ? 'Export file' : 'Backup file'}</b>
      <table style={{ marginTop: '6px' }}>
        <thead>
          <tr>
            <th></th>
            <th style={{ textAlign: 'right' }}>Now</th>
            <th style={{ textAlign: 'right' }}>In file</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([k, l]) => (
            <tr key={k}>
              <td>{l}</td>
              <td className="n">{String(now[k])}</td>
              <td className="n">{String(inc[k])}</td>
            </tr>
          ))}
          <tr>
            <td>Dates</td>
            <td className="n">{range(now)}</td>
            <td className="n">{range(inc)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mute" style={{ fontSize: '13px' }}>
        Merge keeps everything you have and adds the file’s days; a set in both is taken from the file. Replace swaps your data for the file’s.
      </p>
      <div className="chips">
        <button id="xmerge" className="pri">
          Merge into my data
        </button>
        <button id="xreplace">Replace my data</button>
      </div>
    </div>,
  );
}

async function apply(mode: 'merge' | 'replace') {
  if (!incoming) return;
  const next = combine(repo.state as AppState, incoming, mode);
  try {
    await downloadFile('auto-before-import-' + exportFilename(toYmd(new Date())), exportJson(repo.state as AppState));
  } catch {
    return toast('Import stopped: the automatic export was cancelled');
  }
  repo.applyDataset(next);
  incoming = null;
  input('xtext').value = '';
  paint('xpreview', null);
  applyFeatures();
  renderAll();
  grid();
  toast(mode === 'merge' ? 'Data merged' : 'Data replaced');
}

export function initExportImport() {
  byId('tab-more').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.id === 'xexp') {
      void downloadFile(exportFilename(toYmd(new Date())), exportJson(repo.state as AppState)).then(
        () => toast('Export saved'),
        () => toast('Export cancelled'),
      );
    } else if (b.id === 'xpick') byId('xfile').click();
    else if (b.id === 'xcheck') showPreview(input('xtext').value);
    else if (b.id === 'xmerge') void apply('merge');
    else if (b.id === 'xreplace')
      ask('Replace all your data with this file? An export of your current data is saved first.', () => void apply('replace'), 'Replace');
  });
  byId('tab-more').addEventListener('change', async e => {
    const t = e.target as HTMLInputElement;
    if (t.id !== 'xfile' || !t.files || !t.files[0]) return;
    showPreview(await t.files[0].text());
    t.value = '';
  });
}
