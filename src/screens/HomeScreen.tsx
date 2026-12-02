import { router, useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BasketballButton } from '../components/BasketballButton';
import { CameraStage } from '../components/CameraStage';
import { ModeWheel } from '../components/ModeWheel';
import { Scoreboard } from '../components/Scoreboard';
import { MODE_META } from '../domain/zones';
import type { GameMode, HeadToHeadSide } from '../domain/types';
import { useShotRecorder } from '../features/recorder/useShotRecorder';
import { useApp } from '../state/AppContext';
import { colors } from '../theme';

// Home remounts after a session, so the wheel keeps the last pick.
let rememberedMode: GameMode = 'free_shoot';

const TAB_BAR = {
  backgroundColor: colors.bg,
  borderTopColor: colors.line,
  height: 64,
  paddingTop: 6,
  paddingBottom: 8,
};

export function HomeScreen() {
  const focused = useIsFocused();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; h2h?: string; side?: string }>();
  const { profile, db } = useApp();
  const [mode, setMode] = useState<GameMode>(rememberedMode);
  const requestedMode = first(params.mode);
  const h2hId = first(params.h2h);
  const side: HeadToHeadSide = first(params.side) === 'opponent' ? 'opponent' : 'challenger';
  const match = db.headToHeads.find((item) => item.id === h2hId);

  useEffect(() => {
    const next = MODE_META.find((item) => item.id === requestedMode)?.id;
    if (next) {
      rememberedMode = next;
      setMode(next);
    }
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

  useEffect(() => {
    navigation.setOptions({ tabBarStyle: recording ? { display: 'none', height: 0 } : TAB_BAR });
    return () => {
      navigation.setOptions({ tabBarStyle: TAB_BAR });
    };
  }, [navigation, recording]);

  const opponent = db.people.find((person) => person.id === (side === 'challenger' ? match?.opponentId : match?.challengerId));

  return (
    <View style={styles.root}>
      <CameraStage ref={recorder.cameraRef} active={focused || recording} stills showStatus={!recording} />
      {recording ? (
        <Scoreboard
          elapsedMs={recorder.elapsedMs}
          score={recorder.board.score}
          twos={recorder.board.twos}
          threes={recorder.board.threes}
          liveFeet={recorder.board.liveFeet}
          searching={recorder.board.searching}
          cameraNeeded={recorder.board.cameraNeeded}
          last={recorder.board.last}
          detail={recorder.snapshot.detail}
          chanceLabel={
            recorder.snapshot.mode === 'around_the_world'
              ? recorder.snapshot.atwChanceArmed
                ? 'CHANCE ARMED'
                : 'ARM CHANCE'
              : null
          }
          onChance={recorder.toggleChance}
          bottomInset={insets.bottom + 168}
        />
      ) : (
        <View style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 168 }]} pointerEvents="box-none">
          <Text style={styles.brand}>SPLASHCAM</Text>
          {match ? (
            <Text style={styles.banner}>
              {side === 'challenger' ? 'Your round' : 'Opponent round'}
              {opponent ? ` vs ${opponent.displayName}` : ''}
            </Text>
          ) : null}
          {recorder.notice ? <Text style={styles.banner}>{recorder.notice}</Text> : null}
          <View style={{ flex: 1 }} />
          <ModeWheel
            value={h2hId ? 'head_to_head' : mode}
            onChange={(next) => {
              rememberedMode = next;
              setMode(next);
            }}
            disabled={recorder.phase !== 'idle' || Boolean(h2hId)}
          />
          <Text style={styles.rule}>Inside 4 ft scores 2. Outside scores 3.</Text>
        </View>
      )}
      <View style={[styles.dock, { paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
        <BasketballButton
          recording={recording}
          disabled={recorder.phase === 'saving'}
          onPress={recording ? () => void recorder.stop() : () => void recorder.start()}
        />
      </View>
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
    paddingHorizontal: 12,
    gap: 10,
  },
  brand: {
    color: colors.orange,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
  },
  banner: {
    color: colors.gold,
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    overflow: 'hidden',
  },
  rule: {
    color: colors.text,
    textAlign: 'center',
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignSelf: 'center',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
  },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
});
