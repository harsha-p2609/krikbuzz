import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BallEvent,
  ChatMessage,
  ChatReplyRef,
  ConnectionState,
  InningsSummary,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  ReactionEmoji,
} from '../types/cricket';
import { api, detectDataMode } from '../lib/api';
import {
  computeMatchState,
  mergeAndSortBalls,
} from '../lib/cricketMath';
import { localDemoEngine } from '../lib/mockService';
import { notifyWicket } from '../lib/notifications';
import { storage } from '../lib/storage';
import { MatchSocketClient } from '../lib/ws';

export function useMatchStream(
  matchId: string,
  userId: string | undefined,
  wicketAlertsEnabled: boolean,
) {
  const cached = useMemo(() => storage.loadMatchCache(matchId), [matchId]);

  const [match, setMatch] = useState<MatchSummary | null>(() => cached?.match || null);
  const [balls, setBalls] = useState<BallEvent[]>(() => cached?.balls || []);
  const [latestLiveBall, setLatestLiveBall] = useState<BallEvent | null>(null);
  const [summaries, setSummaries] = useState<InningsSummary[]>(() => cached?.summaries || []);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatHistoryLoading, setChatHistoryLoading] = useState(true);
  const [chatHistoryError, setChatHistoryError] = useState<string | null>(null);
  const [connectedFans, setConnectedFans] = useState<number | null>(null);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [dataMode, setDataMode] = useState<'api' | 'mock'>('mock');
  const [replayedCount, setReplayedCount] = useState(0);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(() => cached?.updatedAt || null);

  const lastSeqRef = useRef<number>(cached?.lastSeq || 0);
  const wicketAlertsRef = useRef(wicketAlertsEnabled);
  const matchRef = useRef<MatchSummary | null>(cached?.match || null);
  const socketRef = useRef<MatchSocketClient | null>(null);
  const dataModeRef = useRef<'api' | 'mock'>('mock');
  const userIdRef = useRef<string | undefined>(userId);
  const summariesRef = useRef<InningsSummary[]>(cached?.summaries || []);
  const lastBallsRef = useRef<BallEvent[]>(cached?.balls || []);

  useEffect(() => {
    lastBallsRef.current = balls;
  }, [balls]);

  useEffect(() => {
    wicketAlertsRef.current = wicketAlertsEnabled;
  }, [wicketAlertsEnabled]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    summariesRef.current = summaries;
  }, [summaries]);

  const persistSnapshot = useCallback(
    (nextMatch: MatchSummary | null, nextBalls: BallEvent[], nextSummaries: InningsSummary[]) => {
      if (!nextMatch) return;
      const now = new Date().toISOString();
      const lastSeq = nextBalls.length > 0 ? nextBalls[nextBalls.length - 1].seq : 0;
      lastSeqRef.current = lastSeq;
      setLastUpdatedAt(now);
      storage.saveMatchCache({
        match: nextMatch,
        balls: nextBalls,
        lastSeq,
        summaries: nextSummaries,
        updatedAt: now,
      });
    },
    [],
  );

  const applyIncomingBalls = useCallback(
    (incoming: BallEvent[], options: { isLive: boolean; isReplay?: boolean }) => {
      if (incoming.length === 0) return;

      if (options.isLive && !options.isReplay) {
        const fresh = incoming
          .filter((b) => b.seq > lastSeqRef.current)
          .sort((a, b) => a.seq - b.seq);
        if (fresh.length === 1) {
          setLatestLiveBall(fresh[0]);
        }
      }

      setBalls((prev) => {
        const prevMaxSeq = prev.length > 0 ? prev[prev.length - 1].seq : 0;
        const merged = mergeAndSortBalls(prev, incoming);
        const newLiveBalls = merged.filter((b) => b.seq > prevMaxSeq);

        if (options.isReplay && newLiveBalls.length > 0) {
          setReplayedCount((c) => c + newLiveBalls.length);
        }

        if (merged.length > 0) {
          const newest = merged[merged.length - 1];
          lastSeqRef.current = Math.max(lastSeqRef.current, newest.seq);
          if (matchRef.current) {
            persistSnapshot(matchRef.current, merged, summariesRef.current);
          }

          if (options.isLive && wicketAlertsRef.current && matchRef.current) {
            const state = computeMatchState(matchRef.current, merged);
            const active = state.activeInnings;
            const scoreLabel = active ? `${active.runs}/${active.wickets}` : '';
            for (const b of newLiveBalls) {
              if (b.isWicket) {
                notifyWicket(b, matchRef.current.title, scoreLabel);
              }
            }
          }
        }

        return merged;
      });
    },
    [persistSnapshot],
  );

  const retryChatHistory = useCallback(async () => {
    setChatHistoryLoading(true);
    setChatHistoryError(null);
    try {
      const chat = await api.getChatHistory(matchId);
      setChatMessages(chat);
    } catch {
      setChatHistoryError('Unable to load chat history right now.');
    } finally {
      setChatHistoryLoading(false);
    }
  }, [matchId]);

  const refreshAuxiliaryData = useCallback(async () => {
    setChatHistoryLoading(true);
    setChatHistoryError(null);
    try {
      const [board, chatResult, preds, sums] = await Promise.all([
        api.getLeaderboard(matchId).catch(() => []),
        api
          .getChatHistory(matchId)
          .then((data) => ({ ok: true as const, data }))
          .catch(() => ({ ok: false as const, data: [] as ChatMessage[] })),
        userId ? api.getMyPredictions(matchId).catch(() => []) : Promise.resolve([]),
        api.getSummaries(matchId).catch(() => []),
      ]);
      setLeaderboard(board);
      if (chatResult.ok) {
        setChatMessages(chatResult.data);
      } else {
        setChatHistoryError('Unable to load chat history right now.');
      }
      setMyPredictions(preds);
      if (sums.length > 0) setSummaries(sums);
    } catch {
      // Auxiliary data errors should not disrupt the live scorecard feed.
    } finally {
      setChatHistoryLoading(false);
    }
  }, [matchId, userId]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeMock: (() => void) | null = null;

    async function init() {
      setError(null);
      const mode = await detectDataMode();
      if (cancelled) return;
      dataModeRef.current = mode;
      setDataMode(mode);

      if (!navigator.onLine) {
        setConnectionState('offline');
        setLoading(false);
        return;
      }

      try {
        const matches = await api.getMatches();
        if (cancelled) return;
        const target = matches.find((m) => m.id === matchId);
        if (!target) {
          setError(`Match "${matchId}" was not found.`);
          setLoading(false);
          return;
        }
        setMatch(target);
        matchRef.current = target;

        // Fetch missed balls after last known seq (or from 0 on first visit).
        const since = mode === 'mock' ? 0 : lastSeqRef.current;
        const initialBalls = await api.getBallsSince(matchId, since);
        if (cancelled) return;

        if (mode === 'mock') {
          setBalls(initialBalls);
          lastSeqRef.current =
            initialBalls.length > 0 ? initialBalls[initialBalls.length - 1].seq : 0;
          persistSnapshot(target, initialBalls, summariesRef.current);
        } else {
          applyIncomingBalls(initialBalls, { isLive: false, isReplay: since > 0 });
        }

        await refreshAuxiliaryData();
        if (cancelled) return;
        setLoading(false);

        if (mode === 'mock') {
          setConnectionState('simulation');
          unsubscribeMock = localDemoEngine.subscribe({
            onBall: (ball) => {
              applyIncomingBalls([ball], { isLive: true });
            },
            onChat: (msg) => {
              setChatMessages((prev) =>
                prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
              );
            },
            onReaction: (messageId, reactions) => {
              setChatMessages((prev) =>
                prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
              );
            },
            onSummary: (summary) => {
              setSummaries((prev) =>
                prev.some((s) => s.innings === summary.innings) ? prev : [...prev, summary],
              );
            },
            onLeaderboard: (board) => {
              setLeaderboard(board);
              if (userIdRef.current) {
                setMyPredictions(localDemoEngine.getUserPredictions(userIdRef.current));
              }
            },
            onReset: () => {
              setBalls([]);
              setLatestLiveBall(null);
              setSummaries([]);
              setMyPredictions([]);
              lastSeqRef.current = 0;
            },
          });
        } else {
          const client = new MatchSocketClient(matchId, {
            getLastSeq: () => lastSeqRef.current,
            onStatusChange: (status) => {
              setConnectionState(status);
            },
            onReconnectCount: () => {
              setReconnectCount((c) => c + 1);
            },
            onMessage: (msg) => {
              if (msg.type === 'ball') {
                applyIncomingBalls([msg], { isLive: true });
              } else if (msg.type === 'commentary') {
                setBalls((prev) => {
                  const updated = prev.map((b) =>
                    b.seq === msg.seq
                      ? { ...b, commentary: msg.commentary, commentaryStatus: 'ready' as const }
                      : b,
                  );
                  if (matchRef.current) {
                    persistSnapshot(matchRef.current, updated, summariesRef.current);
                  }
                  return updated;
                });
              } else if (msg.type === 'chat') {
                const incomingChat = 'message' in msg ? msg.message : msg;
                setChatMessages((prev) =>
                  prev.some((m) => m.id === incomingChat.id)
                    ? prev
                    : [...prev, incomingChat],
                );
              } else if (msg.type === 'chat_reaction') {
                setChatMessages((prev) =>
                  prev.map((m) =>
                    m.id === msg.messageId ? { ...m, reactions: msg.reactions } : m,
                  ),
                );
              } else if (msg.type === 'presence') {
                if (typeof msg.count === 'number' && Number.isFinite(msg.count)) {
                  setConnectedFans(msg.count);
                }
              } else if (msg.type === 'leaderboard') {
                setLeaderboard(msg.leaderboard);
                if (userIdRef.current) {
                  api.getMyPredictions(matchId).then(setMyPredictions).catch(() => {});
                }
              } else if (msg.type === 'innings_summary') {
                setSummaries((prev) => {
                  if (prev.some((s) => s.innings === msg.summary.innings)) return prev;
                  const next = [...prev, msg.summary];
                  if (matchRef.current) {
                    persistSnapshot(matchRef.current, lastBallsRef.current, next);
                  }
                  return next;
                });
              } else if (msg.type === 'match_reset') {
                setBalls([]);
                setLatestLiveBall(null);
                setSummaries([]);
                setMyPredictions([]);
                setLeaderboard([]);
                lastSeqRef.current = 0;
              }
            },
          });
          socketRef.current = client;
          client.connect();
        }
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Unable to load match data.';
        setError(message);
        setConnectionState(navigator.onLine ? 'offline' : 'offline');
        setLoading(false);
      }
    }

    init();

    const handleOnline = () => {
      if (dataModeRef.current === 'api' && socketRef.current) {
        socketRef.current.simulateReconnect();
      } else if (dataModeRef.current === 'mock') {
        setConnectionState('simulation');
      }
    };
    const handleOffline = () => {
      setConnectionState('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (unsubscribeMock) unsubscribeMock();
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
    // Intentionally keyed on matchId only so signing in/out does not interrupt the live feed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, applyIncomingBalls, persistSnapshot]);

  // Refresh user predictions cleanly whenever signed-in user changes.
  useEffect(() => {
    if (!userId) {
      setMyPredictions([]);
      return;
    }
    api.getMyPredictions(matchId).then(setMyPredictions).catch(() => {});
  }, [matchId, userId]);

  const matchState = useMemo(
    () => (match ? computeMatchState(match, balls) : null),
    [match, balls],
  );

  const submitPrediction = useCallback(
    async (innings: 1 | 2, over: number, bucket: PredictionBucket) => {
      const created = await api.submitPrediction(matchId, innings, over, bucket);
      setMyPredictions((prev) => [...prev, created]);
      return created;
    },
    [matchId],
  );

  const sendChatMessage = useCallback(
    async (text: string, replyTo?: ChatReplyRef | null) => {
      const sent = await api.sendChat(matchId, text, replyTo);
      setChatMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      return sent;
    },
    [matchId],
  );

  const toggleChatReaction = useCallback(
    async (messageId: string, emoji: ReactionEmoji) => {
      const updated = await api.toggleChatReaction(matchId, messageId, emoji);
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === updated.messageId ? { ...m, reactions: updated.reactions } : m,
        ),
      );
      return updated;
    },
    [matchId],
  );

  const triggerSimulateBall = useCallback(async () => {
    const ball = await api.simulateBall(matchId);
    applyIncomingBalls([ball], { isLive: true });
    return ball;
  }, [matchId, applyIncomingBalls]);

  const replayCatchUp = useCallback(async () => {
    if (dataMode === 'api' && socketRef.current) {
      setConnectionState('replaying');
      socketRef.current.simulateReconnect();
      return;
    }
    setConnectionState('replaying');
    const since = lastSeqRef.current;
    const missed = await api.getBallsSince(matchId, since);
    if (missed.length > 0) {
      applyIncomingBalls(missed, { isLive: false, isReplay: true });
    }
    setReconnectCount((c) => c + 1);
    window.setTimeout(() => setConnectionState('simulation'), 450);
  }, [dataMode, matchId, applyIncomingBalls]);

  const lastSeq = balls.length > 0 ? balls[balls.length - 1].seq : lastSeqRef.current;

  return {
    match,
    balls,
    latestLiveBall,
    matchState,
    summaries,
    leaderboard,
    myPredictions,
    chatMessages,
    chatHistoryLoading,
    chatHistoryError,
    connectedFans,
    loading,
    error,
    connectionState,
    dataMode,
    lastSeq,
    replayedCount,
    reconnectCount,
    lastUpdatedAt,
    submitPrediction,
    sendChatMessage,
    toggleChatReaction,
    retryChatHistory,
    triggerSimulateBall,
    replayCatchUp,
    refreshAuxiliaryData,
  };
}
