import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Chip, Pill, ProgressBar } from '../components/ui';
import { formatWhen } from '../domain/clock';
import { activityStreak, buildFeed, challengeProgress, dailyChallenges, seasonalEvent, trickBoard, weeklyBoard } from '../domain/social';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

type Panel = 'feed' | 'boards' | 'challenges' | 'tricks' | 'leagues';

export function ShowcaseScreen() {
  const { db, profile } = useApp();
  const [panel, setPanel] = useState<Panel>('feed');
  const now = new Date();
  const feed = buildFeed(db.clips, profile?.following ?? [], profile?.id ?? '');
  const weekly = weeklyBoard(db.sessions, db.people, now.getTime()).slice(0, 5);
  const tricks = trickBoard(db.clips, db.people).filter((row) => row.value > 0);
  const season = seasonalEvent();

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.title}>Showcase</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {(['feed', 'boards', 'challenges', 'tricks', 'leagues'] as Panel[]).map((item) => (
          <Chip key={item} label={labelFor(item)} selected={panel === item} onPress={() => setPanel(item)} />
        ))}
      </ScrollView>
      {panel === 'feed'
        ? feed.map((clip) => {
            const person = db.people.find((item) => item.id === clip.userId);
            return (
              <Pressable key={clip.id} onPress={() => router.push({ pathname: '/clip/[id]', params: { id: clip.id } })}>
                <Card>
                  <View style={styles.rowSpread}>
                    <Text style={styles.name}>{person?.displayName ?? 'Player'}</Text>
                    {clip.sample ? <Pill label="Sample" /> : null}
                  </View>
                  <Text style={styles.clipTitle}>{clip.title}</Text>
                  <Text style={styles.meta}>
                    {formatWhen(clip.createdAt)} · {clip.reactions.length} reactions · {clip.comments.length} comments
                  </Text>
                  <View style={styles.row}>
                    {clip.tags.map((tag) => (
                      <Pill key={tag} label={tag.replaceAll('_', ' ')} tone="gold" />
                    ))}
                  </View>
                </Card>
              </Pressable>
            );
          })
        : null}
      {panel === 'boards' ? (
        <View style={{ gap: space.md }}>
          <Card>
            <Text style={styles.name}>This week</Text>
            {weekly.map((row, index) => (
              <Text key={row.userId} style={styles.line}>
                {index + 1}. {row.name} · {row.detail}
                {row.sample ? ' · sample' : ''}
              </Text>
            ))}
          </Card>
          <Text style={styles.name}>Friend, region, and age boards</Text>
          <ButtonLink label="Open leaderboards" onPress={() => router.push('/leaderboards')} />
        </View>
      ) : null}
      {panel === 'challenges' && profile ? (
        <View style={{ gap: space.md }}>
          <Card>
            <Text style={styles.name}>{activityStreak(db.sessions, profile.id, now)}-day shooting streak</Text>
            <Text style={styles.meta}>A day counts when you save a session. Today still counts if you shoot later.</Text>
          </Card>
          {dailyChallenges(now).map((challenge) => {
            const progress = challengeProgress(challenge, db.sessions, profile.id, now);
            return (
              <Card key={challenge.id}>
                <Text style={styles.name}>{challenge.title}</Text>
                <Text style={styles.meta}>{challenge.description}</Text>
                <ProgressBar value={progress / challenge.target} />
                <Text style={styles.meta}>
                  {Math.min(progress, challenge.target)}/{challenge.target}
                  {progress >= challenge.target ? ' · done' : ''}
                </Text>
              </Card>
            );
          })}
          <Card>
            <Text style={styles.name}>{season.name}</Text>
            <Text style={styles.meta}>{season.description}</Text>
            <Text style={styles.meta}>Status: {season.status}. Sponsor name and logo are ready on league screens.</Text>
          </Card>
        </View>
      ) : null}
      {panel === 'tricks' ? (
        <Card>
          <Text style={styles.name}>Trick shots</Text>
          <Text style={styles.meta}>Score is difficulty × 10, plus 2 for a swish. Mark difficulty on a make in the session log.</Text>
          {tricks.length === 0 ? <Text style={styles.meta}>No trick scores yet.</Text> : null}
          {tricks.map((row, index) => (
            <Text key={row.userId} style={styles.line}>
              {index + 1}. {row.name} · {row.detail}
            </Text>
          ))}
        </Card>
      ) : null}
      {panel === 'leagues' ? (
        <View style={{ gap: space.md }}>
          {db.leagues.map((league) => (
            <Pressable key={league.id} onPress={() => router.push({ pathname: '/leagues/[id]', params: { id: league.id } })}>
              <Card>
                <Text style={styles.name}>{league.name}</Text>
                <Text style={styles.meta}>
                  {league.kind} · {league.memberIds.length} players
                  {league.sponsorName ? ` · ${league.sponsorName}` : ''}
                </Text>
              </Card>
            </Pressable>
          ))}
          <ButtonLink label="New league" onPress={() => router.push('/leagues/new')} />
        </View>
      ) : null}
    </ScrollView>
    </SafeAreaView>
  );
}

function ButtonLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.linkButton}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

function labelFor(panel: Panel): string {
  if (panel === 'feed') return 'Feed';
  if (panel === 'boards') return 'Boards';
  if (panel === 'challenges') return 'Challenges';
  if (panel === 'tricks') return 'Tricks';
  return 'Leagues';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 48 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  rowSpread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: colors.text, fontWeight: '800', fontSize: 16 },
  clipTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  meta: { color: colors.muted, lineHeight: 18 },
  line: { color: colors.text, paddingVertical: 4 },
  linkButton: {
    backgroundColor: colors.orange,
    borderRadius: 26,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: { color: colors.ink, fontWeight: '800', fontSize: 16 },
});
