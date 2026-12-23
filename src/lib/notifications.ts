import type { BallEvent } from '../types/cricket';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestWicketNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationSupported()) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export function notifyWicket(ball: BallEvent, matchTitle: string, scoreLabel: string): void {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return;

  const dismissed = ball.dismissedBatter || ball.batter;
  const body = `${dismissed} ${ball.wicketType || 'out'} (${ball.battingTeam} ${scoreLabel}, over ${ball.over - 1}.${ball.ballInOver})`;

  try {
    new Notification(`Wicket: ${matchTitle}`, {
      body,
      icon: '/favicon.svg',
      tag: `wicket-${ball.matchId}-${ball.seq}`,
      data: { url: `/matches/${ball.matchId}` },
    });
  } catch {
    // Ignore notification delivery errors in restricted contexts.
  }
}
