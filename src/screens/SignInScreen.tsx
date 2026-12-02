import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AGE_OPTIONS, SKILL_OPTIONS } from '../domain/labels';
import type { AgeBracket, SkillLevel } from '../domain/types';
import { Button, Chip, Field, Muted } from '../components/ui';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function SignInScreen() {
  const { signIn } = useApp();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [region, setRegion] = useState('');
  const [ageBracket, setAgeBracket] = useState<AgeBracket>('18_24');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('intermediate');
  const [error, setError] = useState<string | null>(null);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.ball} />
        <Text style={styles.brand}>SPLASHCAM</Text>
        <Text style={styles.headline}>Mount the phone. Call your shot.</Text>
        <Muted>A profile stays on this device until cloud sync is configured. Sample players are already in the showcase.</Muted>
        <Field label="Name" value={displayName} onChangeText={setDisplayName} placeholder="Jordan" autoCapitalize="words" />
        <Field label="Username" value={username} onChangeText={setUsername} placeholder="jordan" autoCapitalize="none" />
        <Field label="Region" value={region} onChangeText={setRegion} placeholder="Brooklyn" />
        <Text style={styles.group}>Age bracket</Text>
        <View style={styles.chips}>
          {AGE_OPTIONS.map((option) => (
            <Chip key={option.id} label={option.label} selected={ageBracket === option.id} onPress={() => setAgeBracket(option.id)} />
          ))}
        </View>
        <Text style={styles.group}>Skill</Text>
        <View style={styles.chips}>
          {SKILL_OPTIONS.map((option) => (
            <Chip key={option.id} label={option.label} selected={skillLevel === option.id} onPress={() => setSkillLevel(option.id)} />
          ))}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label="Continue"
          onPress={() => {
            const message = signIn({ displayName, username, ageBracket, skillLevel, region });
            setError(message);
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.lg, gap: space.md, paddingBottom: 48 },
  ball: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.orange,
    borderWidth: 3,
    borderColor: '#1A120C',
  },
  brand: { color: colors.orange, fontWeight: '800', letterSpacing: 3 },
  headline: { color: colors.text, fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  group: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: colors.miss, fontWeight: '700' },
});
