import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip } from '../components/ui';
import { makesBoard, trickBoard, weeklyBoard, type BoardRow } from '../domain/social';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

type Board = 'weekly' | 'friends' | 'region' | 'bracket' | 'tricks';

export function LeaderboardsScreen() {
  const { db, profile } = useApp();
  const [board, setBoard] = useState<Board>('weekly');
  if (!profile) return null;
  const rows = rowsFor(board, db.sessions, db.clips, db.people, profile);
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <View style={styles.chips}>
        {(
          [
            ['weekly', 'Weekly'],
            ['friends', 'Friends'],
            ['region', 'Region'],
            ['bracket', 'Age / skill'],
            ['tricks', 'Tricks'],
          ] as [Board, string][]
        ).map(([id, label]) => (
          <Chip key={id} label={label} selected={board === id} onPress={() => setBoard(id)} />
        ))}
      </View>
      {rows.length === 0 ? <Text style={styles.meta}>Nobody in this bracket yet.</Text> : null}
      {rows.map((row, index) => (
        <View key={row.userId} style={styles.row}>
          <Text style={styles.rank}>{index + 1}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{row.name}</Text>
            <Text style={styles.meta}>
              @{row.username}
              {row.sample ? ' · sample' : ''}
            </Text>
          </View>
          <Text style={styles.value}>{row.detail}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function rowsFor(
  board: Board,
  sessions: Parameters<typeof weeklyBoard>[0],
  clips: Parameters<typeof trickBoard>[0],
  people: Parameters<typeof weeklyBoard>[1],
  profile: { id: string; following: string[]; region: string; ageBracket: string; skillLevel: string },
): BoardRow[] {
  if (board === 'weekly') return weeklyBoard(sessions, people, Date.now());
  if (board === 'tricks') return trickBoard(clips, people);
  if (board === 'friends') {
    const ids = new Set([profile.id, ...profile.following]);
    return makesBoard(sessions, people.filter((person) => ids.has(person.id)));
  }
  if (board === 'region') {
    const region = profile.region.trim().toLowerCase();
    return makesBoard(
      sessions,
      people.filter((person) => person.region.trim().toLowerCase() === region),
    );
  }
  return makesBoard(
    sessions,
    people.filter((person) => person.ageBracket === profile.ageBracket && person.skillLevel === profile.skillLevel),
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: 8, paddingBottom: 40 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.bgElevated,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rank: { color: colors.gold, fontWeight: '800', width: 24 },
  name: { color: colors.text, fontWeight: '800' },
  meta: { color: colors.muted },
  value: { color: colors.text, fontWeight: '800' },
});
