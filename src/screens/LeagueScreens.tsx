import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Chip, Field } from '../components/ui';
import { LEAGUE_KINDS } from '../domain/labels';
import type { LeagueKind } from '../domain/types';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function NewLeagueScreen() {
  const { db, profile, createLeague } = useApp();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<LeagueKind>('office');
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorLogoUrl, setSponsorLogoUrl] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;
  const choices = db.people.filter((person) => person.id !== profile.id);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <Field label="League name" value={name} onChangeText={setName} placeholder="Tuesday lunch" />
      <View style={styles.chips}>
        {LEAGUE_KINDS.map((option) => (
          <Chip key={option.id} label={option.label} selected={kind === option.id} onPress={() => setKind(option.id)} />
        ))}
      </View>
      <Field label="Sponsor name" value={sponsorName} onChangeText={setSponsorName} placeholder="Optional" />
      <Field label="Sponsor logo URL" value={sponsorLogoUrl} onChangeText={setSponsorLogoUrl} placeholder="https://" autoCapitalize="none" />
      <Text style={styles.meta}>First 8 players, including you, fill the bracket.</Text>
      <View style={styles.chips}>
        {choices.map((person) => (
          <Chip
            key={person.id}
            label={person.displayName}
            selected={members.includes(person.id)}
            onPress={() =>
              setMembers((current) => (current.includes(person.id) ? current.filter((id) => id !== person.id) : [...current, person.id]))
            }
          />
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Create league"
        onPress={() => {
          const message = createLeague({ name, kind, sponsorName, sponsorLogoUrl, memberIds: members });
          setError(message);
          if (!message) router.back();
        }}
      />
    </ScrollView>
  );
}

export function LeagueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leagueId = Array.isArray(id) ? id[0] : id;
  const { db, setBracketWinner } = useApp();
  const league = db.leagues.find((item) => item.id === leagueId);
  if (!league) {
    return (
      <View style={styles.screen}>
        <Text style={styles.title}>League not found</Text>
      </View>
    );
  }
  const nameOf = (personId?: string) => db.people.find((person) => person.id === personId)?.displayName ?? (personId ? 'Player' : 'Bye');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <Text style={styles.title}>{league.name}</Text>
      <Text style={styles.meta}>
        {league.kind}
        {league.sponsorName ? ` · ${league.sponsorName}` : ' · no sponsor yet'}
      </Text>
      {league.sponsorLogoUrl ? <Text style={styles.meta}>Logo: {league.sponsorLogoUrl}</Text> : null}
      <Card>
        <Text style={styles.section}>Players</Text>
        {league.memberIds.map((memberId) => (
          <Text key={memberId} style={styles.line}>
            {nameOf(memberId)}
          </Text>
        ))}
      </Card>
      {['Quarterfinal', 'Semifinal', 'Final'].map((label, round) => (
        <View key={label} style={{ gap: 8 }}>
          <Text style={styles.section}>{label}</Text>
          {league.slots
            .filter((slot) => slot.round === round)
            .map((slot) => (
              <Card key={slot.id}>
                <PlayerLine
                  name={nameOf(slot.playerA)}
                  winner={slot.winnerId === slot.playerA && Boolean(slot.playerA)}
                  onPress={slot.playerA ? () => setBracketWinner(league.id, slot.id, slot.playerA!) : undefined}
                />
                <PlayerLine
                  name={nameOf(slot.playerB)}
                  winner={slot.winnerId === slot.playerB && Boolean(slot.playerB)}
                  onPress={slot.playerB ? () => setBracketWinner(league.id, slot.id, slot.playerB!) : undefined}
                />
                <Text style={styles.meta}>Tap a player to advance them.</Text>
              </Card>
            ))}
        </View>
      ))}
    </ScrollView>
  );
}

function PlayerLine({ name, winner, onPress }: { name: string; winner: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.player}>
      <Text style={[styles.line, winner && { color: colors.make }]}>{name}</Text>
      {winner ? <Text style={styles.win}>Advances</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  meta: { color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: colors.miss, fontWeight: '700' },
  section: { color: colors.text, fontWeight: '800', fontSize: 16 },
  line: { color: colors.text, fontWeight: '700' },
  player: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  win: { color: colors.make, fontWeight: '800' },
});
