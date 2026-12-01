import { Pressable, View } from 'react-native';

import { Back, Card, Col, ListRow, Radio, Row, Screen, T, Toggle } from '@/components/ui';
import { track } from '@/lib/analytics';
import { Mode, useTheme } from '@/theme';
import { palette, THEME_NAMES, TRIP_THEMES } from '@/theme/tokens';

function Preview({ dark }: { dark: boolean }) {
  const p = dark ? palette.dark : palette.light;
  return (
    <View style={{ height: 118, borderRadius: 14, padding: 10, gap: 6, backgroundColor: p.page, borderWidth: 1, borderColor: dark ? p.borderStrong : p.border }}>
      <View style={{ width: 44, height: 6, borderRadius: 3, backgroundColor: p.text }} />
      <View style={{ borderRadius: 8, padding: 8, gap: 5, backgroundColor: p.card }}>
        <View style={{ width: 64, height: 5, borderRadius: 3, backgroundColor: p.text }} />
        <View style={{ width: 90, height: 5, borderRadius: 3, backgroundColor: p.textSecondary }} />
      </View>
      <View style={{ height: 18, borderRadius: 6, backgroundColor: p.action }} />
    </View>
  );
}

export default function Appearance() {
  const { mode, setMode, tripThemes, setTripThemes, dark } = useTheme();
  const pick = (m: Mode) => {
    setMode(m);
    track('appearance_changed', { mode: m });
  };
  return (
    <Screen>
      <Back label="You" href="/you" />
      <T v="display">Appearance</T>
      <Row gap={10} center={false}>
        {(['light', 'dark'] as const).map((m) => (
          <Pressable key={m} onPress={() => pick(m)} style={{ flex: 1, gap: 6 }} accessibilityRole="button" accessibilityLabel={`${m} mode`}>
            <Preview dark={m === 'dark'} />
            <T v="label" center>
              {m === 'light' ? 'Light' : 'Dark'}
            </T>
          </Pressable>
        ))}
      </Row>
      <Card gap={0} style={{ paddingVertical: 2 }}>
        {(
          [
            ['light', 'Light', ''],
            ['dark', 'Dark', ''],
            ['system', 'Match phone', "Follows your phone's light or dark setting"],
          ] as const
        ).map(([m, label, sub], i) => (
          <ListRow key={m} title={label} sub={sub || undefined} right={<Radio on={mode === m} />} chevron={false} onPress={() => pick(m)} last={i === 2} />
        ))}
      </Card>
      <Card gap={12}>
        <Row gap={12} center={false}>
          <Col gap={2} style={{ flex: 1 }}>
            <T v="bodyStrong">Theme each trip by its place</T>
            <T v="caption" c="textSecondary">
              Header art, chat wallpaper and your chat bubbles follow the place. Buttons and text stay the same.
            </T>
          </Col>
          <Toggle on={tripThemes} onChange={(v) => { setTripThemes(v); track('trip_themes_toggled', { on: v }); }} label="Theme each trip by its place" />
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
          {THEME_NAMES.map((t) => (
            <View key={t} style={{ width: '25%', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: TRIP_THEMES[t][dark ? 'dark' : 'light'].accent }} />
              <T v="label" c="textSecondary">
                {t[0].toUpperCase() + t.slice(1)}
              </T>
            </View>
          ))}
        </View>
      </Card>
    </Screen>
  );
}
