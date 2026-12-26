import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatchStream } from '../hooks/useMatchStream';
import {
  isNotificationSupported,
  requestWicketNotificationPermission,
} from '../lib/notifications';
import { storage } from '../lib/storage';
import { ScoreboardHeader } from '../components/ScoreboardHeader';
import { LiveBallVisualizer } from '../components/LiveBallVisualizer';
import { ThisOverStrip } from '../components/ThisOverStrip';
import { OverRunsChart } from '../components/OverRunsChart';
import { BallFeed } from '../components/BallFeed';
import { ScorecardTable } from '../components/ScorecardTable';
import { PredictionsPanel } from '../components/PredictionsPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { FanChatPanel } from '../components/FanChatPanel';
import { AskMatchPanel } from '../components/AskMatchPanel';
import { InningsSummaryCard } from '../components/InningsSummaryCard';
import { AdminControls } from '../components/AdminControls';
import { LoadingState } from '../components/LoadingState';
import { ErrorBanner } from '../components/ErrorBanner';

type MobileTab = 'live' | 'scorecard' | 'predict' | 'chat' | 'ask';
type DesktopLeftTab = 'live' | 'scorecard' | 'ask';
type DesktopRightTab = 'predict' | 'leaderboard' | 'chat';

export function MatchCentrePage() {
  const { id = 'demo' } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState<boolean>(() =>
    storage.getWicketAlertsEnabled(),
  );
  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [desktopLeftTab, setDesktopLeftTab] = useState<DesktopLeftTab>('live');
  const [desktopRightTab, setDesktopRightTab] = useState<DesktopRightTab>('predict');
  const [notifyNote, setNotifyNote] = useState<string | null>(null);

  const notificationsSupported = isNotificationSupported();

  const stream = useMatchStream(id, user?.id, wicketAlertsEnabled);

  async function handleToggleWicketAlerts() {
    setNotifyNote(null);
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      storage.setWicketAlertsEnabled(false);
      return;
    }
    const perm = await requestWicketNotificationPermission();
    if (perm === 'granted') {
      setWicketAlertsEnabled(true);
      storage.setWicketAlertsEnabled(true);
    } else {
      setNotifyNote('Browser notification permission was blocked. Enable it in site settings to receive wicket alerts.');
    }
  }

  if (stream.loading) {
    return (
      <div className="space-y-4">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.05em] text-[#929292] hover:text-[#F5F5F2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to matches
        </Link>
        <LoadingState label="Loading match centre" />
      </div>
    );
  }

  if (stream.error && !stream.match) {
    return (
      <div className="space-y-4">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.05em] text-[#929292] hover:text-[#F5F5F2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to matches
        </Link>
        <ErrorBanner message={stream.error} onRetry={stream.replayCatchUp} />
      </div>
    );
  }

  if (!stream.match || !stream.matchState) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#929292]">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.05em] transition-colors hover:text-[#F5F5F2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All matches
        </Link>
        {stream.lastUpdatedAt && (
          <span className="tabular-nums">
            Last sync: {new Date(stream.lastUpdatedAt).toLocaleTimeString()}
            {stream.reconnectCount > 0 ? ` · Reconnects: ${stream.reconnectCount}` : ''}
          </span>
        )}
      </div>

      {stream.connectionState === 'offline' && (
        <div
          className="flex items-center gap-2 rounded-lg border border-[#593221] bg-[#281B15] px-4 py-2.5 text-xs text-[#F5F5F2]"
          role="status"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-[#FF7939]" aria-hidden="true" />
          <span>
            You are offline. Showing the cached scorecard up to seq {stream.lastSeq}. When network returns, missed balls replay automatically.
          </span>
        </div>
      )}

      {notifyNote && <ErrorBanner message={notifyNote} tone="warning" />}

      <ScoreboardHeader
        match={stream.match}
        state={stream.matchState}
        connectionState={stream.connectionState}
        wicketAlertsEnabled={wicketAlertsEnabled}
        notificationsSupported={notificationsSupported}
        onToggleWicketAlerts={handleToggleWicketAlerts}
        onReplay={stream.replayCatchUp}
      />

      <LiveBallVisualizer
        latestBall={stream.balls.length > 0 ? stream.balls[stream.balls.length - 1] : null}
        liveBallEvent={stream.latestLiveBall}
      />

      {user?.role === 'admin' && (
        <AdminControls onSimulate={stream.triggerSimulateBall} />
      )}

      <ThisOverStrip innings={stream.matchState.activeInnings} allBalls={stream.balls} />

      <OverRunsChart
        balls={stream.balls}
        activeInnings={stream.matchState.activeInnings}
        oversLimit={stream.match.oversLimit}
      />

      {stream.summaries.length > 0 && (
        <div className="space-y-2.5">
          {stream.summaries.map((summary) => (
            <InningsSummaryCard key={summary.innings} summary={summary} />
          ))}
        </div>
      )}

      {/* Mobile tabbed workspace */}
      <div className="space-y-4 lg:hidden">
        <div
          role="tablist"
          aria-label="Match centre sections"
          className="flex gap-1 overflow-x-auto rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-1"
        >
          {(
            [
              ['live', 'Feed'],
              ['scorecard', 'Scorecard'],
              ['predict', 'Predict'],
              ['chat', 'Chat'],
              ['ask', 'Q&A'],
            ] as const
          ).map(([key, label]) => {
            const active = mobileTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileTab(key)}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF7939] text-[#151515]'
                    : 'text-[#929292] hover:bg-[#242424] hover:text-[#F5F5F2]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div role="tabpanel">
          {mobileTab === 'live' && <BallFeed balls={stream.balls} />}
          {mobileTab === 'scorecard' && <ScorecardTable state={stream.matchState} />}
          {mobileTab === 'predict' && (
            <div className="space-y-4">
              <PredictionsPanel
                match={stream.match}
                state={stream.matchState}
                user={user}
                myPredictions={stream.myPredictions}
                onSubmit={stream.submitPrediction}
              />
              <LeaderboardPanel entries={stream.leaderboard} currentUserId={user?.id} />
            </div>
          )}
          {mobileTab === 'chat' && (
            <FanChatPanel
              messages={stream.chatMessages}
              balls={stream.balls}
              summaries={stream.summaries}
              user={user}
              connectionState={stream.connectionState}
              connectedFans={stream.connectedFans}
              historyLoading={stream.chatHistoryLoading}
              historyError={stream.chatHistoryError}
              onRetryHistory={stream.retryChatHistory}
              onSend={stream.sendChatMessage}
              onReact={stream.toggleChatReaction}
            />
          )}
          {mobileTab === 'ask' && <AskMatchPanel matchId={stream.match.id} />}
        </div>
      </div>

      {/* Desktop two-column broadcast desk */}
      <div className="hidden lg:grid lg:grid-cols-[1.45fr_1fr] lg:items-start lg:gap-5">
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Primary match view"
            className="inline-flex rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-1"
          >
            {(
              [
                ['live', 'Ball-by-ball'],
                ['scorecard', 'Scorecard'],
                ['ask', 'Stats Q&A'],
              ] as const
            ).map(([key, label]) => {
              const active = desktopLeftTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDesktopLeftTab(key)}
                  className={`rounded-md px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF7939] text-[#151515]'
                      : 'text-[#929292] hover:bg-[#242424] hover:text-[#F5F5F2]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div role="tabpanel">
            {desktopLeftTab === 'live' && <BallFeed balls={stream.balls} />}
            {desktopLeftTab === 'scorecard' && <ScorecardTable state={stream.matchState} />}
            {desktopLeftTab === 'ask' && <AskMatchPanel matchId={stream.match.id} />}
          </div>
        </div>

        <aside className="sticky top-[72px] space-y-4">
          <div
            role="tablist"
            aria-label="Fan engagement tools"
            className="flex rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-1"
          >
            {(
              [
                ['predict', 'Predict'],
                ['leaderboard', 'Leaderboard'],
                ['chat', 'Fan Chat'],
              ] as const
            ).map(([key, label]) => {
              const active = desktopRightTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDesktopRightTab(key)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#242424] text-[#FF7939] border border-[#3C3C3C]'
                      : 'text-[#929292] hover:bg-[#242424] hover:text-[#F5F5F2] border border-transparent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div role="tabpanel">
            {desktopRightTab === 'predict' && (
              <PredictionsPanel
                match={stream.match}
                state={stream.matchState}
                user={user}
                myPredictions={stream.myPredictions}
                onSubmit={stream.submitPrediction}
              />
            )}
            {desktopRightTab === 'leaderboard' && (
              <LeaderboardPanel entries={stream.leaderboard} currentUserId={user?.id} />
            )}
            {desktopRightTab === 'chat' && (
              <FanChatPanel
                messages={stream.chatMessages}
                balls={stream.balls}
                summaries={stream.summaries}
                user={user}
                connectionState={stream.connectionState}
                connectedFans={stream.connectedFans}
                historyLoading={stream.chatHistoryLoading}
                historyError={stream.chatHistoryError}
                onRetryHistory={stream.retryChatHistory}
                onSend={stream.sendChatMessage}
                onReact={stream.toggleChatReaction}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
