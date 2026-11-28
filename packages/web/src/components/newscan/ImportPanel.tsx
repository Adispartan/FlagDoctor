import { useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { importReportToServer } from '../../services/scanApi.js';
import { MAX_IMPORT_BYTES, formatBytes, reportPreview, type ReportPreview } from './helpers.js';

interface ImportPanelProps {
  readonly onSuccess: (scanId: string) => void;
}

type Phase = 'idle' | 'validating' | 'importing' | 'success' | 'error';

export function ImportPanel({ onSuccess }: ImportPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);

  const reset = (): void => {
    setPhase('idle');
    setFile(null);
    setPreview(null);
    setMessage(null);
    setScanId(null);
    setDragging(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const process = async (picked: File | undefined): Promise<void> => {
    if (!picked) return;
    reset();
    setFile({ name: picked.name, size: picked.size });
    if (!/\.json$/i.test(picked.name) && picked.type !== 'application/json') {
      setPhase('error');
      setMessage('Choose a FlagDoctor JSON report file.');
      return;
    }
    if (picked.size > MAX_IMPORT_BYTES) {
      setPhase('error');
      setMessage('This file is larger than the 25 MB import limit.');
      return;
    }

    setPhase('validating');
    const text = await picked.text();
    const extracted = reportPreview(text);
    if (!extracted) {
      setPhase('error');
      setMessage(
        'The file is not a valid FlagDoctor report. Check the JSON structure and schema version.',
      );
      return;
    }
    setPreview(extracted);

    setPhase('importing');
    const result = await importReportToServer(text);
    if (!result.ok) {
      setPhase('error');
      setMessage(result.error);
      return;
    }
    setScanId(result.scanId);
    setPhase('success');
    onSuccess(result.scanId);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    void process(event.dataTransfer.files[0]);
  };

  return (
    <section className="ns-section" aria-label="Import a report">
      <div className="ns-section-head">
        <div>
          <p className="ns-kicker">BRING YOUR OWN REPORT</p>
          <h2>Import a JSON report</h2>
        </div>
        <span className="ns-section-note">Validated before persistence</span>
      </div>

      <div className="ns-import-body">
        <div
          className={dragging ? 'ns-dropzone ns-dropzone-active' : 'ns-dropzone'}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            onChange={(event) => void process(event.target.files?.[0])}
            aria-label="Import a FlagDoctor JSON scan report"
          />
          <button
            type="button"
            className="ns-drop-button"
            onClick={() => inputRef.current?.click()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v3h16v-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <strong>Choose a report</strong>
            <span>or drop a .json file here</span>
          </button>
          <p className="ns-hint">FlagDoctor JSON reports only · up to 25 MB</p>
        </div>

        {file && (
          <div className="ns-file-card">
            <div>
              <strong>{file.name}</strong>
              <small>{formatBytes(file.size)}</small>
            </div>
            <span className={`ns-phase ns-phase-${phase}`}>{phase}</span>
          </div>
        )}

        {preview && (
          <div className="ns-preview">
            <div>
              <span>PROJECT</span>
              <strong>{preview.project}</strong>
            </div>
            <div>
              <span>ENVIRONMENT</span>
              <strong>{preview.environment}</strong>
            </div>
            <div>
              <span>FINDINGS</span>
              <strong>{preview.findings}</strong>
            </div>
            <div>
              <span>STATUS</span>
              <strong>{preview.status}</strong>
            </div>
          </div>
        )}

        {message && (
          <p className="ns-error" role="alert">
            {message}
          </p>
        )}

        {phase === 'success' && scanId && (
          <div className="ns-import-success" role="status">
            <div>
              <strong>Report imported.</strong>
              <p>
                It is stored with this project. Importing the same file again creates a new scan.
              </p>
            </div>
            <Link className="button button-primary" to={`/scans/${scanId}`}>
              Inspect report →
            </Link>
          </div>
        )}

        {phase !== 'idle' && phase !== 'importing' && phase !== 'validating' && (
          <button type="button" className="ns-link-button" onClick={reset}>
            Import another report
          </button>
        )}
      </div>
    </section>
  );
}
