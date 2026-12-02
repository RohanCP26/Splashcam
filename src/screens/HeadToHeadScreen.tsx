import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '../components/ui';
import { realtimeMatch } from '../services/realtime';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function HeadToHeadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Array.isArray(id) ? id[0] : id;
  const { db } = useApp();
  const [live, setLive] = useState<string | null>(null);
  const match = db.headToHeads.find((item) => item.id === matchId);
  if (!match) {
    return (
      <View style={styles.screen}>
        <Text style={styles.title}>Match not found</Text>
      </View>
    );
  }
  const challenger = db.people.find((person) => person.id === match.challengerId);
  const opponent = db.people.find((person) => person.id === match.opponentId);
  const winner =
    match.status === 'complete' && match.challengerScore !== undefined && match.opponentScore !== undefined
      ? match.challengerScore === match.opponentScore
        ? 'Tied'
        : match.challengerScore > match.opponentScore
          ? challenger?.displayName
          : opponent?.displayName
      : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <Text style={styles.title}>Head-to-head</Text>
      <Text style={styles.meta}>60-second rounds. Async on this phone. Live sync is stubbed.</Text>
      <Card>
        <Score name={challenger?.displayName ?? 'You'} score={match.challengerScore} />
        <Score name={opponent?.displayName ?? 'Opponent'} score={match.opponentScore} />
        <Text style={styles.meta}>Status: {match.status.replaceAll('_', ' ')}</Text>
        {winner ? <Text style={styles.winner}>{winner === 'Tied' ? 'Tied' : `${winner} wins`}</Text> : null}
      </Card>
      {match.challengerScore === undefined ? (
        <Button
          label="Play your round"
          onPress={() => router.push({ pathname: '/', params: { mode: 'head_to_head', h2h: match.id, side: 'challenger' } })}
        />
      ) : null}
      {match.opponentScore === undefined ? (
        <Button
          label="Play opponent round"
          tone="ghost"
          onPress={() => router.push({ pathname: '/', params: { mode: 'head_to_head', h2h: match.id, side: 'opponent' } })}
        />
      ) : null}
      <Button
        label="Try live room"
        tone="ghost"
        onPress={() => {
          void realtimeMatch.connect(match.id).then((result) => setLive(result.reason));
        }}
      />
      {live ? <Text style={styles.meta}>{live}</Text> : null}
    </ScrollView>
  );
}

function Score({ name, score }: { name: string; score?: number }) {
  return (
    <View style={styles.score}>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.points}>{score ?? '—'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  meta: { color: colors.muted, lineHeight: 18 },
  score: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: colors.text, fontWeight: '800', fontSize: 18 },
  points: { color: colors.gold, fontWeight: '800', fontSize: 28 },
  winner: { color: colors.make, fontWeight: '800', fontSize: 18 },
});
