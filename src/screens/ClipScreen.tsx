import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ShareCard } from '../components/ShareCard';
import { Button, Card, Chip, Field, Pill } from '../components/ui';
import { formatWhen } from '../domain/clock';
import { shareCardFromClip } from '../domain/share';
import type { ReactionEmoji } from '../domain/types';
import { exportShareCard } from '../services/shareExport';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

const EMOJIS: { id: ReactionEmoji; label: string }[] = [
  { id: 'fire', label: 'Fire' },
  { id: 'splash', label: 'Splash' },
  { id: 'clap', label: 'Clap' },
];

export function ClipScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const clipId = Array.isArray(id) ? id[0] : id;
  const { db, profile, react, comment } = useApp();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const clip = db.clips.find((item) => item.id === clipId);
  if (!clip || !profile) {
    return (
      <View style={styles.empty}>
        <Text style={styles.title}>Clip not found</Text>
      </View>
    );
  }
  const session = db.sessions.find((item) => item.id === clip.sessionId);
  const card = shareCardFromClip(clip, session);
  const author = db.people.find((person) => person.id === clip.userId);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{clip.title}</Text>
      <Text style={styles.meta}>
        {author?.displayName ?? 'Player'} · {formatWhen(clip.createdAt)}
      </Text>
      <View style={styles.tags}>
        {clip.tags.map((tag) => (
          <Pill key={tag} label={tag.replaceAll('_', ' ')} tone="gold" />
        ))}
      </View>
      <ShareCard input={card} />
      <Text style={styles.meta}>
        Slow-mo window {clip.slowMo.startMs}–{clip.slowMo.endMs} ms at {clip.slowMo.playbackRate}×. Segment {clip.videoSegment.startMs}–{clip.videoSegment.endMs} ms.
      </Text>
      {status ? <Text style={styles.meta}>{status}</Text> : null}
      <Button
        label="Share 9:16 card"
        onPress={() => {
          void exportShareCard(card).then(setStatus);
        }}
      />
      <View style={styles.tags}>
        {EMOJIS.map((emoji) => {
          const count = clip.reactions.filter((reaction) => reaction.emoji === emoji.id).length;
          const mine = clip.reactions.some((reaction) => reaction.userId === profile.id && reaction.emoji === emoji.id);
          return <Chip key={emoji.id} label={`${emoji.label} ${count}`} selected={mine} onPress={() => react(clip.id, emoji.id)} />;
        })}
      </View>
      <Card>
        <Text style={styles.section}>Comments</Text>
        {clip.comments.length === 0 ? <Text style={styles.meta}>No comments yet.</Text> : null}
        {clip.comments.map((item) => {
          const person = db.people.find((entry) => entry.id === item.userId);
          return (
            <View key={item.id} style={styles.comment}>
              <Text style={styles.commentName}>{person?.displayName ?? 'Player'}</Text>
              <Text style={styles.commentBody}>{item.text}</Text>
            </View>
          );
        })}
        <Field label="Comment" value={text} onChangeText={setText} placeholder="Say something" />
        <Button
          label="Post"
          tone="ghost"
          onPress={() => {
            comment(clip.id, text);
            setText('');
          }}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 40 },
  empty: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  meta: { color: colors.muted, lineHeight: 18 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  section: { color: colors.text, fontWeight: '800', fontSize: 16 },
  comment: { gap: 2, paddingVertical: 6 },
  commentName: { color: colors.gold, fontWeight: '800' },
  commentBody: { color: colors.text },
});
