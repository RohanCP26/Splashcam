export interface RealtimeConnectResult {
  ok: false;
  reason: string;
}

/**
 * Live head-to-head is intentionally stubbed. Async rounds work without it.
 * A future client can replace this object and keep the same call.
 */
export const realtimeMatch = {
  available: false,
  async connect(_matchId: string): Promise<RealtimeConnectResult> {
    return {
      ok: false,
      reason: 'Live head-to-head is not connected in this beta. Play the async round on this phone.',
    };
  },
};
