import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShotChart } from '../components/ShotChart';
import { Card, Chip, Muted } from '../components/ui';
import { formatWhen } from '../domain/clock';
import { coachingTips } from '../domain/coaching';
import { formatPct } from '../domain/labels';
import { summarize, type StatsFilter } from '../domain/stats';
import { modeLabel } from '../domain/zones';
import { useApp } from '../state/AppContext';
import { colors, space } from '../theme';

export function StatsScreen() {
  const { mySessions } = useApp();
  const [filter, setFilter] = useState<StatsFilter>({ range: 'all' });
  const summary = useMemo(() => summarize(mySessions, filter.range === 'week' ? { range: 'week', nowMs: Date.now() } : filter), [mySessions, filter]);
  const tips = coachingTips(summary);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.title}>Stats</Text>
      <View style={styles.row}>
        <Chip label="All time" selected={filter.range === 'all'} onPress={() => setFilter({ range: 'all' })} />
        <Chip label="Week" selected={filter.range === 'week'} onPress={() => setFilter({ range: 'week', nowMs: Date.now() })} />
        <Chip label="Session" selected={filter.range === 'session'} onPress={() => setFilter({ range: 'session', sessionId: mySessions[0]?.id ?? '' })} />
      </View>
      {filter.range === 'session' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {mySessions.map((session) => (
            <Chip
              key={session.id}
              label={`${modeLabel(session.mode)} · ${formatWhen(session.startedAt)}`}
              selected={filter.sessionId === session.id}
              onPress={() => setFilter({ range: 'session', sessionId: session.id })}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.stats}>
        <Big label="Shooting" value={formatPct(summary.percentage)} />
        <Big label="Arc" value={summary.averageArc === null ? '—' : `${summary.averageArc}°`} />
        <Big label="Release" value={summary.releaseConsistency === null ? '—' : `${Math.round(summary.releaseConsistency)}`} />
      </View>
      <ShotChart shots={summary.chartShots} />
      <Muted>Green is a make, red is a miss. Heat marks where makes cluster.</Muted>
      <Card>
        <Text style={styles.cardTitle}>By distance</Text>
        {summary.zones.map((zone) => (
          <View key={zone.zone} style={styles.zone}>
            <Text style={styles.zoneName}>{zone.label}</Text>
            <Text style={styles.zoneStat}>
              {zone.makes}/{zone.attempts} · {formatPct(zone.percentage)}
            </Text>
          </View>
        ))}
      </Card>
      <View style={styles.records}>
        <Record label="Longest make" value={summary.longestMakeFeet === null ? '—' : `${summary.longestMakeFeet} ft`} />
        <Record label="Longest streak" value={String(summary.longestStreak)} />
        <Record
          label="Best session"
          value={summary.bestSession ? `${formatPct(summary.bestSession.percentage)} · ${summary.bestSession.makes}/${summary.bestSession.attempts}` : '—'}
        />
      </View>
      <Card>
        <Text style={styles.cardTitle}>Coaching</Text>
        {tips.map((tip) => (
          <Text key={tip.id} style={styles.tip}>
            {tip.text}
          </Text>
        ))}
      </Card>
    </ScrollView>
    </SafeAreaView>
  );
}

function Big({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.big}>
      <Text style={styles.bigValue}>{value}</Text>
      <Text style={styles.bigLabel}>{label}</Text>
    </View>
  );
}

function Record({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.record}>
      <Text style={styles.recordValue}>{value}</Text>
      <Text style={styles.bigLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: space.md, gap: space.md, paddingBottom: 48 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  big: { flex: 1, backgroundColor: colors.bgElevated, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line },
  bigValue: { color: colors.text, fontSize: 22, fontWeight: '800' },
  bigLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 4 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  zone: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  zoneName: { color: colors.text, fontWeight: '700' },
  zoneStat: { color: colors.gold, fontWeight: '700' },
  records: { gap: 8 },
  record: { backgroundColor: colors.bgElevated, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line },
  recordValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  tip: { color: colors.text, lineHeight: 20 },
});
