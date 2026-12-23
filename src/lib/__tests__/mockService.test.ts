import { describe, expect, it } from 'vitest';
import { ApiError, localDemoEngine } from '../mockService';

describe('localDemoEngine guardrails', () => {
  it('enforces fan and admin roles for simulate endpoint', () => {
    const fanAuth = localDemoEngine.signup(
      `fan-${Date.now()}@example.com`,
      'password123',
      'Test Fan',
    );
    expect(fanAuth.user.role).toBe('fan');

    expect(() => localDemoEngine.simulateAdminBall(fanAuth.token, 'demo')).toThrowError(ApiError);
    try {
      localDemoEngine.simulateAdminBall(fanAuth.token, 'demo');
    } catch (err) {
      expect((err as ApiError).status).toBe(403);
    }

    const adminAuth = localDemoEngine.login('admin@krikbuzz.local', 'admin123');
    expect(adminAuth.user.role).toBe('admin');
    const ball = localDemoEngine.simulateAdminBall(adminAuth.token, 'demo');
    expect(ball.seq).toBeGreaterThan(0);
  });

  it('enforces prediction lock and prevents double predictions', () => {
    const user = localDemoEngine.signup(
      `pred-${Date.now()}@example.com`,
      'password123',
      'Predictor Fan',
    );

    // Over 1 has already started in the seeded match state.
    try {
      localDemoEngine.submitPrediction(user.token, 'demo', 1, 1, '6-10');
      throw new Error('Expected locked prediction error');
    } catch (err) {
      expect((err as ApiError).status).toBe(409);
    }

    // Over 4 has not started yet.
    const first = localDemoEngine.submitPrediction(user.token, 'demo', 1, 4, '6-10');
    expect(first.bucket).toBe('6-10');

    try {
      localDemoEngine.submitPrediction(user.token, 'demo', 1, 4, '11+');
      throw new Error('Expected duplicate prediction error');
    } catch (err) {
      expect((err as ApiError).status).toBe(409);
    }
  });

  it('enforces chat moderation (HTTP 422) and rate limit (HTTP 429)', () => {
    const user = localDemoEngine.signup(
      `chat-${Date.now()}@example.com`,
      'password123',
      'Chat Fan',
    );

    try {
      localDemoEngine.postChat(user.token, 'demo', 'You are such an idiot');
      throw new Error('Expected moderation rejection');
    } catch (err) {
      expect((err as ApiError).status).toBe(422);
    }

    for (let i = 0; i < 5; i += 1) {
      localDemoEngine.postChat(user.token, 'demo', `Good shot number ${i + 1}`);
    }

    try {
      localDemoEngine.postChat(user.token, 'demo', 'Sixth message in 10s');
      throw new Error('Expected rate limit error');
    } catch (err) {
      expect((err as ApiError).status).toBe(429);
    }
  });

  it('grounds Ask the Match answers and refuses out-of-scope questions', () => {
    const statsAnswer = localDemoEngine.askMatch('demo', 'Who is the top scorer?');
    expect(statsAnswer.refused).not.toBe(true);
    expect(statsAnswer.answer.length).toBeGreaterThan(10);

    const refused = localDemoEngine.askMatch('demo', 'Who will win the next World Cup in 2031?');
    expect(refused.refused).toBe(true);
  });
});
