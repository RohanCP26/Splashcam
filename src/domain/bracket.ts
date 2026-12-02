import type { BracketSlot } from './types';

const FIELD_SIZE = 8;

export function buildBracket(memberIds: string[]): BracketSlot[] {
  const field = memberIds.slice(0, FIELD_SIZE);
  while (field.length < FIELD_SIZE) field.push('');
  const quarters: BracketSlot[] = [];
  for (let index = 0; index < 4; index += 1) {
    const playerA = field[index * 2] || undefined;
    const playerB = field[index * 2 + 1] || undefined;
    const slot: BracketSlot = { id: `q${index}`, round: 0, index, playerA, playerB };
    if (playerA && !playerB) slot.winnerId = playerA;
    if (playerB && !playerA) slot.winnerId = playerB;
    quarters.push(slot);
  }
  return propagate([...quarters, emptySlot('s0', 1, 0), emptySlot('s1', 1, 1), emptySlot('f', 2, 0)]);
}

export function recordWinner(slots: BracketSlot[], slotId: string, winnerId: string, scoreA?: number, scoreB?: number): BracketSlot[] {
  const next = slots.map((slot) => {
    if (slot.id !== slotId) return slot;
    const allowed = winnerId === slot.playerA || winnerId === slot.playerB;
    if (!allowed) return slot;
    return { ...slot, winnerId, scoreA, scoreB };
  });
  return propagate(next);
}

function propagate(slots: BracketSlot[]): BracketSlot[] {
  const byId = new Map(slots.map((slot) => [slot.id, { ...slot }]));
  const feed = (targetId: string, playerA?: string, playerB?: string) => {
    const target = byId.get(targetId);
    if (!target) return;
    target.playerA = playerA;
    target.playerB = playerB;
    if (target.winnerId && target.winnerId !== playerA && target.winnerId !== playerB) {
      target.winnerId = undefined;
      target.scoreA = undefined;
      target.scoreB = undefined;
    }
  };
  const winner = (id: string) => byId.get(id)?.winnerId;
  feed('s0', winner('q0'), winner('q1'));
  feed('s1', winner('q2'), winner('q3'));
  feed('f', winner('s0'), winner('s1'));
  return ['q0', 'q1', 'q2', 'q3', 's0', 's1', 'f'].map((id) => byId.get(id)!);
}

function emptySlot(id: string, round: number, index: number): BracketSlot {
  return { id, round, index };
}
