import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BasketballButton } from '../components/BasketballButton';
import { CameraStage } from '../components/CameraStage';
import { ModeSelector } from '../components/ModeSelector';
import { formatElapsed } from '../domain/clock';
import { MODE_META } from '../domain/zones';
import type { GameMode, HeadToHeadSide } from '../domain/types';
import { useShotRecorder } from '../features/recorder/useShotRecorder';
import { useApp } from '../state/AppContext';
import { colors } from '../theme';

export function HomeScreen() {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; h2h?: string; side?: string }>();
  const { profile, db } = useApp();
  const [mode, setMode] = useState<GameMode>('free_shoot');
  const requestedMode = first(params.mode);
  const h2hId = first(params.h2h);
  const side: HeadToHeadSide = first(params.side) === 'opponent' ? 'opponent' : 'challenger';
  const match = db.headToHeads.find((item) => item.id === h2hId);

  useEffect(() => {
    const next = MODE_META.find((item) => item.id === requestedMode)?.id;
    if (next) setMode(next);
  }, [requestedMode]);

  const recorder = useShotRecorder({
    mode: h2hId ? 'head_to_head' : mode,
    userId: profile?.id ?? null,
    headToHead: match ? { id: match.id, side } : null,
    onSaved: (sessionId) => {
      router.push({ pathname: '/session/[id]', params: { id: sessionId } });
    },
  });

  const recording = recorder.phase === 'recording';
  const opponent = db.people.find((person) => person.id === (side === 'challenger' ? match?.opponentId : match?.challengerId));

  return (
    <View style={styles.root}>
      <CameraStage ref={recorder.cameraRef} active={focused} showStatus={!recording} />
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, gap: 8 }} pointerEvents="box-none">
          {recording ? null : (
            <ModeSelector value={h2hId ? 'head_to_head' : mode} onChange={setMode} disabled={recorder.phase !== 'idle'} />
          )}
          {recording ? null : (
            <Text style={styles.demo}>Demo detector — shots are simulated until a model is connected.</Text>
          )}
          {match && !recording ? (
            <Text style={styles.banner}>
              {side === 'challenger' ? 'Your round' : 'Opponent round'}
              {opponent ? ` vs ${opponent.displayName}` : ''}
            </Text>
          ) : null}
          {recorder.notice ? <Text style={styles.banner}>{recorder.notice}</Text> : null}
        </View>
        <View style={{ flex: 1 }} />
        {recording ? (
          <View style={styles.hud} pointerEvents="box-none">
            <Text style={styles.timer}>{formatElapsed(recorder.elapsedMs)}</Text>
            <Text style={styles.detail}>{recorder.snapshot.detail}</Text>
            <View style={styles.row}>
              <Hud label="Makes" value={`${recorder.snapshot.makes}/${recorder.snapshot.attempts}`} />
              <Hud label="Streak" value={String(recorder.snapshot.streak)} />
            </View>
            {recorder.snapshot.mode === 'around_the_world' ? (
              <Pressable onPress={recorder.toggleChance} style={styles.chance}>
                <Text style={styles.chanceText}>{recorder.snapshot.atwChanceArmed ? 'Chance armed' : 'Chance'}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={{ alignItems: 'center', paddingBottom: insets.bottom + 18 }}>
          <BasketballButton
            recording={recording}
            disabled={recorder.phase === 'saving'}
            onPress={recording ? () => void recorder.stop() : () => void recorder.start()}
          />
        </View>
      </View>
    </View>
  );
}

function Hud({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.hudStat}>
      <Text style={styles.hudValue}>{value}</Text>
      <Text style={styles.hudLabel}>{label}</Text>
    </View>
  );
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
  },
  demo: {
    color: colors.text,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
  },
  banner: {
    color: colors.gold,
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  hud: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  timer: {
    color: colors.text,
    fontFamily: 'SpaceMono',
    fontSize: 42,
    fontWeight: '700',
  },
  detail: { color: colors.gold, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 22, marginTop: 4 },
  hudStat: { alignItems: 'center' },
  hudValue: { color: colors.text, fontSize: 22, fontWeight: '800' },
  hudLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  chance: {
    marginTop: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.orange,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chanceText: { color: colors.orange, fontWeight: '800' },
});
