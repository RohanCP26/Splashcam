import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AGE_OPTIONS, SKILL_OPTIONS, ageLabel, skillLabel } from '../domain/labels';
import type { AgeBracket, SkillLevel } from '../domain/types';
import { Button, Card, Chip, Field, Muted } from '../components/ui';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function AccountScreen() {
  const { profile, db, updateProfile, setTrainingMode, signOut, syncWarning } = useApp();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [region, setRegion] = useState(profile?.region ?? '');
  const [ageBracket, setAgeBracket] = useState<AgeBracket>(profile?.ageBracket ?? '18_24');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(profile?.skillLevel ?? 'intermediate');
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;
  const friends = db.people.filter((person) => profile.following.includes(person.id));

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.title}>Account</Text>
      <Card>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{profile.displayName.slice(0, 1).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{profile.displayName}</Text>
        <Muted>
          @{profile.username} · {ageLabel(profile.ageBracket)} · {skillLabel(profile.skillLevel)} · {profile.region}
        </Muted>
        {editing ? (
          <View style={{ gap: 10 }}>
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
              label="Save profile"
              onPress={() => {
                const message = updateProfile({ displayName, username, region, ageBracket, skillLevel });
                setError(message);
                if (!message) setEditing(false);
              }}
            />
          </View>
        ) : (
          <Button label="Edit profile" tone="ghost" onPress={() => setEditing(true)} />
        )}
      </Card>
      <Card>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>Training mode</Text>
            <Muted>Training mode opens the front camera and draws a green outline around the ball, with the detection confidence and estimated distance. Home recording keeps the scoreboard.</Muted>
          </View>
          <Switch
            value={profile.trainingMode}
            onValueChange={setTrainingMode}
            trackColor={{ false: '#2A2E34', true: colors.orangeDeep }}
            thumbColor={profile.trainingMode ? colors.orange : '#EEE'}
          />
        </View>
      </Card>
      <Card>
        <Text style={styles.name}>Friends</Text>
        {friends.length === 0 ? <Muted>Follow players to fill your feed and challenge them.</Muted> : null}
        {friends.slice(0, 4).map((person) => (
          <Text key={person.id} style={styles.line}>
            {person.displayName}
            {person.sample ? ' · sample' : ''}
          </Text>
        ))}
        <Button label="Friends" tone="ghost" onPress={() => router.push('/friends')} />
      </Card>
      {syncWarning ? <Muted>{syncWarning}</Muted> : <Muted>Data is stored on this device. Add Supabase keys to sync the document.</Muted>}
      <Button label="Sign out" tone="danger" onPress={signOut} />
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 48 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800' },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.ink, fontSize: 28, fontWeight: '800' },
  name: { color: colors.text, fontSize: 18, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: colors.miss, fontWeight: '700' },
  switchRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  line: { color: colors.text, fontWeight: '700' },
});
