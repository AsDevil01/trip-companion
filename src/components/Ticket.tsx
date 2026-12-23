// A booked bus, train or flight as the ticket itself: torn along the dotted line, your seats on the stub.
import { View, ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Row, T } from '@/components/ui';
import { kindIcon } from '@/lib/bookingMeta';
import { day } from '@/lib/format';
import type { BookingKind, TicketFields } from '@/lib/types';
import { useTheme } from '@/theme';

export function Ticket({ kind, t, foot }: { kind: BookingKind; t: TicketFields; foot?: string }) {
  const { c } = useTheme();
  const bite: ViewStyle = { position: 'absolute', top: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: c.page };
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: 8, overflow: 'hidden' }, { boxShadow: c.cardShadow } as ViewStyle]}>
      <View style={{ backgroundColor: '#F0A63C', paddingHorizontal: 16, paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="bodyStrong" c="#0F1B2E" lines={1} style={{ flex: 1 }}>
          {t.operator || 'Your ticket'}
        </T>
        {t.date ? (
          <T v="bodyStrong" c="#0F1B2E">
            {/^\d{4}-\d{2}-\d{2}$/.test(t.date) ? day(t.date) : t.date}
          </T>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 2 }}>
        <Row between center={false}>
          <End place={t.from} time={t.depart} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 32 }}>
            <View style={{ flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }} />
            <Icon name={kindIcon[kind]} size={20} color={c.link} strokeWidth={1.8} />
            <View style={{ flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }} />
          </View>
          <End place={t.to} time={t.arrive} right />
        </Row>
      </View>
      {t.seats || t.pnr || foot ? (
        <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, paddingHorizontal: 16, paddingVertical: 13, gap: 10 }}>
          <View style={[bite, { left: -10 }]} />
          <View style={[bite, { right: -10 }]} />
          <Row gap={18} center={false}>
            {t.seats ? <Fact label="Seats" value={t.seats} /> : null}
            {t.pnr ? <Fact label="Booking ID" value={t.pnr} mask /> : null}
          </Row>
          {foot ? (
            <T v="caption" c="textSecondary">
              {foot}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function End({ place, time, right }: { place?: string; time?: string; right?: boolean }) {
  return (
    <View style={{ maxWidth: '40%', alignItems: right ? 'flex-end' : 'flex-start' }}>
      <T v="display" lines={1} style={{ fontSize: 25, lineHeight: 32 }}>
        {(place ?? '').split(',')[0] || '–'}
      </T>
      {time ? (
        <T c="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
          {time}
        </T>
      ) : null}
    </View>
  );
}

function Fact({ label, value, mask }: { label: string; value: string; mask?: boolean }) {
  return (
    <View style={{ flexShrink: 1 }}>
      <T v="caption" c="textSecondary">
        {label}
      </T>
      <T v="bodyStrong" mask={mask}>
        {value}
      </T>
    </View>
  );
}
