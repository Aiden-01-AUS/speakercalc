import { useRef, useState, type Dispatch } from 'react'
import { Upload } from 'lucide-react'
import { modelLabel, parseSpeakerLibrary, type LibraryImport, type SpeakerModel } from '../model/speakerLibrary'
import type { PlanAction } from '../model/roomReducer'

interface Props {
  models: SpeakerModel[]
  dispatch: Dispatch<PlanAction>
}

/** The speaker models available, and a button to import more from a JSON file. */
export function SpeakerLibraryPanel({ models, dispatch }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [report, setReport] = useState<(LibraryImport & { fileName: string }) | null>(null)

  async function importFile(file: File) {
    let result: LibraryImport
    try {
      result = parseSpeakerLibrary(await file.text())
    } catch {
      result = { models: [], skipped: [], problem: 'The file could not be read.' }
    }
    if (result.models.length > 0) dispatch({ type: 'importModels', models: result.models })
    setReport({ ...result, fileName: file.name })
  }

  return (
    <section className="card" aria-labelledby="library-heading">
      <h2 id="library-heading">Speaker library</h2>
      <details className="library">
        <summary>
          {models.length} model{models.length === 1 ? '' : 's'} available
        </summary>
        <ul className="model-list">
          {models.map((m) => (
            <li key={m.id} title={m.description || undefined}>
              <strong>{modelLabel(m)}</strong>
              <span className="muted">
                {m.sensitivityDb.toFixed(1)} dB · {Math.round(m.powerContinuousW)} W · max {m.maxSplDb.toFixed(1)} dB
              </span>
            </li>
          ))}
        </ul>
      </details>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void importFile(file)
          e.target.value = ''
        }}
      />
      <button type="button" onClick={() => fileInput.current?.click()}>
        <Upload size={16} aria-hidden="true" /> Import speaker data
      </button>

      {report && (
        <div className="import-report" role="status">
          {report.problem ? (
            <p className="problem">
              {report.fileName}: {report.problem}
            </p>
          ) : (
            <p>
              {report.fileName}: imported {report.models.length} speaker{report.models.length === 1 ? '' : 's'}
              {report.skipped.length > 0 && `, skipped ${report.skipped.length}`}.
            </p>
          )}
          {report.skipped.length > 0 && (
            <ul className="skipped">
              {report.skipped.map((s, i) => (
                <li key={i}>
                  <strong>{s.label}</strong> was skipped: {s.reasons.join('; ')}.
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
