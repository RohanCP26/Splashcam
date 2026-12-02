import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatElapsed } from '../domain/clock';
import { modeLabel, ZONE_LABEL } from '../domain/zones';
import { Button, Card, Chip, Pill } from '../components/ui';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessionId = Array.isArray(id) ? id[0] : id;
  const { db, flipShot, setTrick } = useApp();
  const session = db.sessions.find((item) => item.id === sessionId);
  if (!session) {
    return (
      <View style={styles.empty}>
        <Text style={styles.title}>Session not found</Text>
      </View>
    );
  }
  const highlights = db.clips.filter((clip) => clip.sessionId === session.id);
  const pct = session.attempts ? Math.round((session.makes / session.attempts) * 1000) / 10 : 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <Text style={styles.title}>{modeLabel(session.mode)}</Text>
      <Text style={styles.sub}>
        {session.makes}/{session.attempts} · {pct}% · streak {session.longestStreak} · {formatElapsed(session.durationMs)}
      </Text>
      {session.mode === 'three_point' ? <Text style={styles.sub}>{session.points} contest points</Text> : null}
      {session.mode === 'horse' ? <Text style={styles.sub}>{session.letters} letters</Text> : null}
      {session.headToHeadId ? (
        <Button
          label="Head-to-head"
          tone="ghost"
          onPress={() => router.push({ pathname: '/h2h/[id]', params: { id: session.headToHeadId! } })}
        />
      ) : null}
      <Card>
        <Text style={styles.cardTitle}>Shot log</Text>
        <Text style={styles.help}>Tap a result to flip a mislabeled make or miss.</Text>
        {session.shots.length === 0 ? (
          <Text style={styles.help}>No shots yet. The demo detector logs one about every three seconds while you record.</Text>
        ) : null}
        {session.shots.map((shot) => (
          <View key={shot.id} style={styles.shot}>
            <View style={{ flex: 1 }}>
              <Text style={styles.shotTitle}>
                {formatElapsed(shot.timestampMs)} · {ZONE_LABEL[shot.distanceZone]} · {shot.distanceFeet} ft
              </Text>
              <Text style={styles.help}>
                {shot.arcDegrees}° arc · release {shot.releaseConsistency}
                {shot.corrected ? ' · edited' : ''}
                {shot.tags.length ? ` · ${shot.tags.join(', ')}` : ''}
              </Text>
              {shot.result === 'make' ? (
                <View style={styles.chips}>
                  {[1, 2, 3, 4, 5].map((difficulty) => (
                    <Chip
                      key={difficulty}
                      label={shot.trickDifficulty === difficulty ? `Trick ${difficulty}` : `${difficulty}`}
                      selected={shot.trickDifficulty === difficulty}
                      onPress={() => setTrick(session.id, shot.id, shot.trickDifficulty === difficulty ? null : difficulty)}
                    />
                  ))}
                </View>
              ) : null}
            </View>
            <Pressable onPress={() => flipShot(session.id, shot.id)}>
              <Pill label={shot.result} tone={shot.result === 'make' ? 'make' : 'miss'} />
            </Pressable>
          </View>
        ))}
      </Card>
      <Card>
        <Text style={styles.cardTitle}>Auto highlights</Text>
        <Text style={styles.help}>Swishes, long makes, banks, buzzer-beaters, and trick shots are cut with a slow-mo release-to-net window.</Text>
        {highlights.length === 0 ? <Text style={styles.help}>None in this session.</Text> : null}
        {highlights.map((clip) => (
          <Pressable key={clip.id} onPress={() => router.push({ pathname: '/clip/[id]', params: { id: clip.id } })}>
            <Text style={styles.link}>{clip.title}</Text>
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 40 },
  empty: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  sub: { color: colors.muted, fontWeight: '700' },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  help: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  shot: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  shotTitle: { color: colors.text, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  link: { color: colors.orange, fontWeight: '800', paddingVertical: 6 },
});
