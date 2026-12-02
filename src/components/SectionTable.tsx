import type { LevelSection, SectionRow } from '../model/levelSection'
import { db, m } from './format'

interface Props {
  section: LevelSection
  rows: SectionRow[]
}

/** The level along the line as numbers: each speaker and the combined level, every 10 m and at the listener. */
export function SectionTable({ section, rows }: Props) {
  const listenerY = section.listener?.position.y ?? null
  return (
    <div className="table-scroll">
      <table className="section-table">
        <thead>
          <tr>
            <th scope="col">Along (m)</th>
            {section.speakers.map((s) => (
              <th key={s.id} scope="col">
                {s.name}
              </th>
            ))}
            <th scope="col">Combined</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.yM} className={r.yM === listenerY ? 'at-listener' : undefined}>
              <th scope="row">
                {m(r.yM)}
                {r.yM === listenerY && ` (${section.listener!.name})`}
              </th>
              {r.speakerLevelsDb.map((v, i) => (
                <td key={section.speakers[i].id}>{v === null ? 'off' : db(v)}</td>
              ))}
              <td>
                <strong>{r.totalDb === null ? '—' : db(r.totalDb)}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
