import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AGE_OPTIONS, SKILL_OPTIONS } from '../domain/labels';
import type { AgeBracket, SkillLevel } from '../domain/types';
import { Button, Card, Chip, Field } from '../components/ui';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function FriendsScreen() {
  const { db, profile, follow, unfollow, addFriend, createHeadToHead } = useApp();
  const [open, setOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [region, setRegion] = useState('');
  const [ageBracket, setAgeBracket] = useState<AgeBracket>('18_24');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('intermediate');
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;
  const people = db.people.filter((person) => person.id !== profile.id);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      {people.map((person) => {
        const following = profile.following.includes(person.id);
        return (
          <Card key={person.id}>
            <Text style={styles.name}>{person.displayName}</Text>
            <Text style={styles.meta}>
              @{person.username} · {person.region}
              {person.sample ? ' · sample' : ''}
            </Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button label={following ? 'Unfollow' : 'Follow'} tone="ghost" onPress={() => (following ? unfollow(person.id) : follow(person.id))} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Challenge"
                  onPress={() => {
                    const match = createHeadToHead(person.id);
                    if (match) router.push({ pathname: '/h2h/[id]', params: { id: match.id } });
                  }}
                />
              </View>
            </View>
          </Card>
        );
      })}
      {open ? (
        <Card>
          <Field label="Name" value={displayName} onChangeText={setDisplayName} />
          <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" />
          <Field label="Region" value={region} onChangeText={setRegion} />
          <View style={styles.chips}>
            {AGE_OPTIONS.map((option) => (
              <Chip key={option.id} label={option.label} selected={ageBracket === option.id} onPress={() => setAgeBracket(option.id)} />
            ))}
          </View>
          <View style={styles.chips}>
            {SKILL_OPTIONS.map((option) => (
              <Chip key={option.id} label={option.label} selected={skillLevel === option.id} onPress={() => setSkillLevel(option.id)} />
            ))}
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label="Add friend"
            onPress={() => {
              const message = addFriend({ displayName, username, region, ageBracket, skillLevel });
              setError(message);
              if (!message) {
                setDisplayName('');
                setUsername('');
                setOpen(false);
              }
            }}
          />
        </Card>
      ) : (
        <Button label="Add a friend" tone="ghost" onPress={() => setOpen(true)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 40 },
  name: { color: colors.text, fontSize: 18, fontWeight: '800' },
  meta: { color: colors.muted },
  row: { flexDirection: 'row', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: colors.miss, fontWeight: '700' },
});
