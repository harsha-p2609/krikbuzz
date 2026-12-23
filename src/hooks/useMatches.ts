import { useCallback, useEffect, useState } from 'react';
import type { MatchSummary } from '../types/cricket';
import { api, detectDataMode } from '../lib/api';
import { storage } from '../lib/storage';

export function useMatches() {
  const [matches, setMatches] = useState<MatchSummary[]>(() => storage.loadMatchesList() || []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'api' | 'mock'>('mock');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detected = await detectDataMode();
      setMode(detected);
      const list = await api.getMatches();
      setMatches(list);
    } catch (err) {
      const cached = storage.loadMatchesList();
      if (cached && cached.length > 0) {
        setMatches(cached);
        setError('Showing cached matches while offline.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load matches.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { matches, loading, error, mode, refresh };
}
