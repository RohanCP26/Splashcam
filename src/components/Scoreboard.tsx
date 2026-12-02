import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatElapsed } from '../domain/clock';
import type { ShotResult } from '../domain/types';

export function Scoreboard({
  elapsedMs,
  score,
  twos,
  threes,
  liveFeet,
  searching,
  cameraNeeded,
  last,
  detail,
  chanceLabel,
  onChance,
  bottomInset,
}: {
  elapsedMs: number;
  score: number;
  twos: number;
  threes: number;
  liveFeet: number | null;
  searching: boolean;
  cameraNeeded: boolean;
  last: { result: ShotResult; distanceFeet: number; points: number } | null;
  detail: string;
  chanceLabel?: string | null;
  onChance?: () => void;
  bottomInset: number;
}) {
  const live = cameraNeeded ? 'NO CAM' : liveFeet == null ? '--.-' : liveFeet.toFixed(1);
  const liveCaption = cameraNeeded ? 'PHONE CAMERA NEEDED' : searching ? 'SEARCHING' : 'BALL DISTANCE';
  const lastLine = last
    ? `${last.result === 'make' ? 'MAKE' : 'MISS'}   ${last.distanceFeet.toFixed(1)} FT   ${last.points > 0 ? `+${last.points}` : '+0'}`
    : 'WAITING FOR A SHOT';

  return (
    <View style={[styles.fill, { paddingBottom: bottomInset }]}>
      <View style={styles.panel}>
        <View style={styles.topRow}>
          <Text style={styles.brand}>SPLASHCAM</Text>
          <View style={styles.rec}>
            <View style={styles.lamp} />
            <Text style={styles.recText}>REC {formatElapsed(elapsedMs)}</Text>
          </View>
        </View>
        <Text style={styles.score}>{led(score)}</Text>
        <Text style={styles.scoreLabel}>POINTS</Text>
        <View style={styles.split}>
          <Column kicker="INSIDE 4 FT" value="2" count={twos} />
          <View style={styles.divider} />
          <Column kicker="OUTSIDE" value="3" count={threes} />
        </View>
        <Text style={styles.live}>{live}</Text>
        <Text style={styles.liveCaption}>{liveCaption}</Text>
        <Text style={styles.last}>{lastLine}</Text>
        <Text style={styles.detail}>{detail}</Text>
        {chanceLabel && onChance ? (
          <Pressable onPress={onChance} style={styles.chance}>
            <Text style={styles.chanceText}>{chanceLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Column({ kicker, value, count }: { kicker: string; value: string; count: number }) {
  return (
    <View style={styles.column}>
      <Text style={styles.kicker}>{kicker}</Text>
      <Text style={styles.columnValue}>{value}</Text>
      <Text style={styles.columnCount}>{led(count)}</Text>
    </View>
  );
}

function led(value: number): string {
  const text = String(Math.max(0, Math.round(value)));
  return text.length >= 2 ? text : text.padStart(2, '0');
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#070605',
    paddingHorizontal: 16,
    paddingTop: 18,
    justifyContent: 'center',
  },
  panel: {
    borderWidth: 3,
    borderColor: '#C6A15A',
    borderRadius: 22,
    backgroundColor: '#100C08',
    paddingHorizontal: 16,
    paddingVertical: 18,
    alignItems: 'center',
    gap: 4,
  },
  topRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  brand: {
    color: '#C6A15A',
    fontWeight: '800',
    letterSpacing: 2,
    fontSize: 12,
  },
  rec: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lamp: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF5C6C',
  },
  recText: {
    color: '#FFB000',
    fontWeight: '800',
    letterSpacing: 1,
    fontSize: 12,
  },
  score: {
    color: '#FFB000',
    fontSize: 92,
    lineHeight: 96,
    fontWeight: '800',
    letterSpacing: 2,
    textShadowColor: '#FF9A1A',
    textShadowRadius: 16,
    textShadowOffset: { width: 0, height: 0 },
  },
  scoreLabel: {
    color: '#8A6A32',
    fontWeight: '800',
    letterSpacing: 4,
    fontSize: 12,
    marginBottom: 8,
  },
  split: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#3A2C1C',
    paddingVertical: 8,
    marginBottom: 8,
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#3A2C1C',
  },
  kicker: {
    color: '#8A6A32',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  columnValue: {
    color: '#FFC24D',
    fontSize: 28,
    fontWeight: '800',
  },
  columnCount: {
    color: '#F6F3EC',
    fontSize: 16,
    fontWeight: '800',
  },
  live: {
    color: '#FFB000',
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 4,
  },
  liveCaption: {
    color: '#8A6A32',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  last: {
    color: '#F6F3EC',
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 10,
    fontSize: 13,
  },
  detail: {
    color: '#A88858',
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  chance: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#FFB000',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chanceText: {
    color: '#FFB000',
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
