import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../services/apiClient.js';
import { loadScan, loadScans } from '../services/scanApi.js';
import type { StoredScan } from '../services/scanService.js';

function describe(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return 'Could not reach the FlagDoctor API.';
}

/** Sends signed-out users to the login page; everything else is shown to the person. */
function useFailureHandler(): (error: unknown) => string {
  const navigate = useNavigate();
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) navigate('/login');
      return describe(error);
    },
    [navigate],
  );
}

export interface ScansState {
  /** null while the first request is in flight. */
  readonly scans: StoredScan[] | null;
  readonly error: string | null;
  readonly reload: () => void;
}

/** Scans of the active project, straight from the API. */
export function useScans(): ScansState {
  const [scans, setScans] = useState<StoredScan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const onFailure = useFailureHandler();

  useEffect(() => {
    let active = true;
    setError(null);
    loadScans()
      .then((result) => {
        if (active) setScans(result);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setError(onFailure(caught));
        setScans([]);
      });
    return () => {
      active = false;
    };
  }, [version, onFailure]);

  return { scans, error, reload: () => setVersion((value) => value + 1) };
}

export interface ScanState {
  /** undefined while loading, null when the scan does not exist. */
  readonly scan: StoredScan | null | undefined;
  readonly error: string | null;
}

export function useScan(scanId: string | undefined): ScanState {
  const [scan, setScan] = useState<StoredScan | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const onFailure = useFailureHandler();

  useEffect(() => {
    let active = true;
    setScan(undefined);
    setError(null);
    if (!scanId) {
      setScan(null);
      return;
    }
    loadScan(scanId)
      .then((result) => {
        if (active) setScan(result);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setError(onFailure(caught));
        setScan(null);
      });
    return () => {
      active = false;
    };
  }, [scanId, onFailure]);

  return { scan, error };
}
