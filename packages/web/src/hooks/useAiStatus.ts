import { useEffect, useState } from 'react';
import { resolveActiveProject } from '../services/activeProject.js';
import { api } from '../services/apiClient.js';

export interface AiStatus {
  /** null while loading. */
  readonly configured: boolean | null;
  readonly model: string;
}

/** Whether the API server has an AI key configured. The key itself is never exposed. */
export function useAiStatus(): AiStatus {
  const [status, setStatus] = useState<AiStatus>({ configured: null, model: '' });

  useEffect(() => {
    let active = true;
    resolveActiveProject()
      .then((project) => (project ? api.summary(project.workspaceId, project.projectId) : null))
      .then((summary) => {
        if (active)
          setStatus({
            configured: summary?.ai?.configured ?? false,
            model: summary?.ai?.model ?? '',
          });
      })
      .catch(() => {
        if (active) setStatus({ configured: false, model: '' });
      });
    return () => {
      active = false;
    };
  }, []);

  return status;
}
