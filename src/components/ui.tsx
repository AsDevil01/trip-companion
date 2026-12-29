import { router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { useHeadRoom } from '@/lib/head';
import { useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/theme';
import { Colors, radius, type, TypeName } from '@/theme/tokens';

import { Icon, IconName } from './Icon';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
/** A short, soft ease for presses on the web (native presses are instant). */
const motion: ViewStyle = web ? ({ transitionProperty: 'transform, opacity, background-color', transitionDuration: '160ms', transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)' } as ViewStyle) : {};
export const MAX_W = 480;

// ---------- text ----------
type ColorKey = keyof Colors;
export function T({
  v = 'body',
  c: color = 'text',
  center,
  lines,
  style,
  mask,
  selectable,
  children,
}: {
  v?: TypeName;
  c?: ColorKey | (string & {});
  center?: boolean;
  lines?: number;
  style?: StyleProp<TextStyle>;
  mask?: boolean;
  selectable?: boolean;
  children: ReactNode;
}) {
  const { c } = useTheme();
  const col = (c as Record<string, string>)[color] ?? color;
  // Money lines up in columns: ₹ figures and big amounts use same-width digits.
  const tab = v === 'amount' || hasRupee(children);
  return (
    <Text
      numberOfLines={lines}
      selectable={selectable}
      // PostHog hides text marked this way in session recordings
      {...(mask && web ? ({ dataSet: { phMask: '1' } } as object) : {})}
      style={[type[v], { color: col }, tab && TABULAR, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };
function hasRupee(n: ReactNode): boolean {
  if (typeof n === 'string') return n.includes('₹');
  if (Array.isArray(n)) return n.some(hasRupee);
  return false;
}

// ---------- layout ----------
export function Row({ gap = 8, center = true, between, wrap, style, children }: { gap?: number; center?: boolean; between?: boolean; wrap?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={[{ flexDirection: 'row', gap, alignItems: center ? 'center' : 'flex-start' }, between && { justifyContent: 'space-between' }, wrap && { flexWrap: 'wrap' }, style]}>
      {children}
    </View>
  );
}

export function Col({ gap = 8, style, children }: { gap?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

/**
 * A page whose picture runs up behind the phone's clock scrolls on under it: this keeps the clock on the colour of the sky.
 * Only when the app is on the home screen; a browser keeps its own bar there.
 */
export function UnderClock({ style }: { style?: ViewStyle }) {
  const insets = useSafeAreaInsets();
  if (!web || !insets.top) return null;
  return <View pointerEvents="none" style={[{ position: 'sticky', top: 0, height: insets.top, marginBottom: -insets.top, zIndex: 3, backgroundImage: 'linear-gradient(180deg, var(--bar) 62%, transparent)' } as unknown as ViewStyle, style]} />;
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  bg,
  footer,
  top,
  edges = ['top'],
  contentStyle,
  keyboard,
  nav,
  bleed,
  slim,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  bg?: string;
  footer?: ReactNode;
  top?: ReactNode;
  edges?: ('top' | 'bottom')[];
  contentStyle?: StyleProp<ViewStyle>;
  keyboard?: boolean;
  /** Leaves room at the bottom for the tab bar. */
  nav?: boolean;
  /** Opens with a picture that runs up behind the phone's clock (PlaceHead). */
  bleed?: boolean;
  /** Inside a trip: a tab under the small header instead of the one with the picture. */
  slim?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // Inside a trip, the shared header lies over the top of the screen.
  const { room, tight, max } = useHeadRoom();
  const over = edges.length ? 0 : slim ? tight : room;
  // Room for the phone's gesture bar, under whatever comes last. Inside a trip, the ask bar below the screen leaves it.
  const bar = edges.length ? insets.bottom : 0;
  const below = (nav ? 104 : padded ? 28 : 0) + (footer ? 0 : bar);
  const pad: ViewStyle = padded ? { paddingHorizontal: 20, paddingTop: 16 + over, paddingBottom: below } : { ...(below ? { paddingBottom: below } : null), ...(over ? { paddingTop: over } : null) };
  const body = scroll ? (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ gap: 16 }, pad, contentStyle]} keyboardShouldPersistTaps="handled">
      {bleed ? <UnderClock style={{ marginTop: -16, marginHorizontal: -20 }} /> : null}
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, gap: 16 }, pad, contentStyle]}>{children}</View>
  );
  const inner = (
    <View style={{ flex: 1, width: '100%', maxWidth: max ?? MAX_W, alignSelf: 'center' }}>
      {top}
      {body}
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 + bar }}>{footer}</View> : null}
    </View>
  );
  return (
    <SafeAreaView edges={bleed ? [] : edges} style={{ flex: 1, backgroundColor: bg ?? c.page }}>
      {keyboard ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

// ---------- surfaces ----------
export function Card({ children, onPress, accent, style, gap = 4, pad = true, flat }: { children: ReactNode; onPress?: () => void; accent?: boolean; style?: StyleProp<ViewStyle>; gap?: number; pad?: boolean; flat?: boolean }) {
  const { c } = useTheme();
  const base: ViewStyle = {
    backgroundColor: c.card,
    borderRadius: radius.card,
    gap,
    ...(pad ? { paddingVertical: 16, paddingHorizontal: 16 } : {}),
    ...(accent ? { borderWidth: 1.5, borderColor: c.accentBorder } : flat ? { borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline } : {}),
    ...(!flat ? ({ boxShadow: c.cardShadow } as ViewStyle) : {}),
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" aria-pressed={accent === undefined ? undefined : !!accent} onPress={onPress} style={({ pressed }) => [base, pointer, motion, pressed && { transform: [{ scale: 0.985 }], opacity: 0.94 }, style]}>
      {children}
    </Pressable>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.hairline, marginLeft: inset }} />;
}

// ---------- controls ----------
export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  small,
  grow = true,
  testID,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  grow?: boolean;
  testID?: string;
}) {
  const { c, dark } = useTheme();
  // While what it started is still going on, a second tap does nothing (or a payment gets marked twice on a slow line),
  // and a spinner shows if it takes more than a moment.
  const going = useRef(false);
  const [waiting, setWaiting] = useState(false);
  const press = () => {
    if (going.current) return;
    const work = onPress?.() as unknown;
    if (!(work instanceof Promise)) return;
    going.current = true;
    const show = setTimeout(() => setWaiting(true), 250);
    const done = () => {
      clearTimeout(show);
      clearTimeout(enough);
      going.current = false;
      setWaiting(false);
    };
    const enough = setTimeout(done, 20_000);
    work.then(done, done);
  };
  const bg = kind === 'primary' ? c.action : kind === 'amber' ? '#F0A63C' : kind === 'secondary' ? (dark ? c.sunken : c.card) : 'transparent';
  const fg = kind === 'primary' ? c.onAction : kind === 'amber' ? '#0F1B2E' : kind === 'danger' ? c.danger : kind === 'ghost' ? c.link : c.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading || waiting}
      onPress={press}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.button,
          paddingVertical: small ? 8 : 12,
          paddingHorizontal: small ? 12 : 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          minHeight: small ? 36 : 50,
          opacity: disabled ? 0.42 : 1,
          // A piece of paper you press flat.
          transform: [{ translateY: pressed && !disabled ? 1 : 0 }],
        },
        grow && { flexGrow: 1, flexBasis: 0 },
        kind === 'primary' && !disabled && ({ boxShadow: pressed ? 'none' : '0 1px 0 rgba(6, 18, 48, 0.55), 0 5px 12px -4px rgba(18, 48, 110, 0.45)' } as ViewStyle),
        kind === 'amber' && ({ boxShadow: pressed ? 'none' : '0 2px 0 rgba(3, 8, 22, 0.6)' } as ViewStyle),
        kind === 'secondary' && ({ boxShadow: pressed ? `0 0 0 1px ${c.edge}` : `0 0 0 1px ${c.edge}, 0 2px 0 ${c.edge}` } as ViewStyle),
        pointer,
        motion,
      ]}>
      {loading || waiting ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <T v="bodyStrong" c={fg}>
        {label}
      </T>
    </Pressable>
  );
}

export function Chip({ label, selected, tag, onPress, icon }: { label: string; selected?: boolean; tag?: boolean; onPress?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  const bg = selected ? c.selected : tag ? c.tag : c.card;
  const fg = selected ? c.onSelected : tag ? c.tagText : c.text;
  const content = (
    <>
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <T v="label" c={fg} style={{ fontSize: 14, lineHeight: 18 }}>
        {label}
      </T>
    </>
  );
  const style: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: bg,
    borderRadius: radius.chip,
    paddingVertical: 8,
    paddingHorizontal: 12,
    ...(selected || tag ? {} : { borderWidth: 1, borderColor: c.hairline }),
  };
  if (!onPress) return <View style={[style, { alignSelf: 'flex-start' }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={selected === undefined ? undefined : !!selected}
      onPress={() => {
        if (selected !== undefined) haptic.select();
        onPress();
      }}
      hitSlop={6}
      style={({ pressed }) => [style, pointer, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

export type StatusKind = 'booked' | 'toBook' | 'elsewhere' | 'neutral' | 'alert';
export function Status({ kind, label }: { kind: StatusKind; label: string }) {
  const { c } = useTheme();
  return (
    <Row gap={6}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c[kind] }} />
      <T v="caption" c="textSecondary">
        {label}
      </T>
    </Row>
  );
}

export function Avatar({ name, size = 28 }: { name?: string | null; size?: number }) {
  const { c } = useTheme();
  const letter = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
      <T v={size >= 40 ? 'title' : 'label'} c="tagText">
        {letter}
      </T>
    </View>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      hitSlop={10}
      aria-checked={on}
      onPress={() => {
        haptic.select();
        onChange(!on);
      }}
      style={[{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: on ? c.action : c.neutral, alignItems: on ? 'flex-end' : 'flex-start' }, pointer]}>
      <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF' }} />
    </Pressable>
  );
}

export function Checkbox({ on, onChange, label }: { on: boolean; onChange?: (v: boolean) => void; label?: string }) {
  const { c } = useTheme();
  const box: ViewStyle = { width: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center', ...(on ? { backgroundColor: c.action } : { borderWidth: 1.5, borderColor: c.textSecondary }) };
  const tick = on ? <Icon name="check" size={13} color="#FFFFFF" strokeWidth={2.5} /> : null;
  // Part of a row that is the checkbox itself: just the drawing.
  if (!onChange)
    return (
      <View aria-hidden style={box}>
        {tick}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      hitSlop={12}
      aria-checked={on}
      onPress={() => {
        haptic.select();
        onChange(!on);
      }}
      style={[box, pointer]}>
      {tick}
    </Pressable>
  );
}

export function Radio({ on }: { on: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: on ? c.action : c.textSecondary, alignItems: 'center', justifyContent: 'center' }}>
      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.action }} /> : null}
    </View>
  );
}

export function Seg<V extends string>({ items, value, onChange }: { items: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const { c } = useTheme();
  return (
    <View role="tablist" style={{ flexDirection: 'row', backgroundColor: c.segTrack, borderRadius: 8, padding: 3, gap: 2 }}>
      {items.map((it) => {
        const on = it.value === value;
        return (
          <Pressable
            key={it.value}
            accessibilityRole="tab"
            aria-selected={on}
            onPress={() => {
              if (!on) haptic.select();
              onChange(it.value);
            }}
            style={[
              { flex: 1, paddingVertical: 9, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.segActive : 'transparent' },
              on && ({ boxShadow: c.cardShadow } as ViewStyle),
              pointer,
            ]}>
            <T v="label" center c={on ? 'text' : 'textSecondary'} style={{ fontSize: 14, lineHeight: 18, fontFamily: on ? 'Anek_700' : 'Anek_600' }}>
              {it.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Back to the screen it names. With `exact`, it always lands on `href`, even when you came from somewhere else. */
export function Back({ label, href, exact }: { label: string; href?: string; exact?: boolean }) {
  const { c } = useTheme();
  const go = () => {
    if (exact && href) router.navigate(href as never);
    else if (router.canGoBack()) router.back();
    else router.replace((href ?? '/') as never);
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${label}`} onPress={go} hitSlop={10} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 4 }, pointer]}>
      <Icon name="arrow-left" size={19} color={c.text} />
      <T v="caption" c="textSecondary">
        {label}
      </T>
    </Pressable>
  );
}

export function ListRow({
  icon,
  iconColor,
  title,
  sub,
  right,
  onPress,
  last,
  chevron = !!onPress,
  danger,
  left,
}: {
  icon?: IconName;
  iconColor?: string;
  title: string;
  sub?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  chevron?: boolean;
  danger?: boolean;
  left?: ReactNode;
}) {
  const { c } = useTheme();
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 48 }}>
      {last ? null : <View style={{ position: 'absolute', left: icon || left ? 30 : 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: c.hairline }} />}
      {left}
      {icon ? <Icon name={icon} size={18} color={iconColor ?? (danger ? c.danger : c.text)} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <T v="body" c={danger ? 'danger' : 'text'}>
          {title}
        </T>
        {sub ? (
          <T v="caption" c="textSecondary">
            {sub}
          </T>
        ) : null}
      </View>
      {typeof right === 'string' ? (
        <T v="caption" c="textSecondary">
          {right}
        </T>
      ) : (
        right
      )}
      {chevron ? <Icon name="chevron-right" size={15} color={c.neutral} /> : null}
    </View>
  );
  if (!onPress) return inner;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [pointer, { borderRadius: 8, marginHorizontal: -6, paddingHorizontal: 6 }, pressed && { backgroundColor: c.press }]}>
      {inner}
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label?: string; ref?: React.Ref<unknown> }) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <T v="caption" c="textSecondary">
          {label}
        </T>
      ) : null}
      <TextInput
        placeholderTextColor={c.textSecondary}
        accessibilityLabel={label}
        {...(props as TextInputProps)}
        onFocus={(e) => {
          setFocus(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          props.onBlur?.(e);
        }}
        style={[
          type.body,
          {
            color: c.text,
            backgroundColor: c.card,
            borderRadius: radius.button,
            borderWidth: focus ? 1.5 : 1,
            borderColor: focus ? c.accentBorder : c.borderStrong,
            paddingHorizontal: 14,
            paddingVertical: 11,
            ...(web ? ({ outlineStyle: 'none' } as object) : {}),
          },
          props.multiline && { minHeight: 84, textAlignVertical: 'top' },
          style,
        ]}
      />
    </View>
  );
}

export function Skeleton({ w = '60%', h = 12 }: { w?: number | `${number}%`; h?: number }) {
  const { c } = useTheme();
  const [anim] = useState(() => new Animated.Value(0.5));
  const still = useReduceMotion();
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 700, useNativeDriver: !web }),
        Animated.timing(anim, { toValue: 0.5, duration: 700, useNativeDriver: !web }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anim, still]);
  return <Animated.View style={{ width: w, height: h, borderRadius: 4, backgroundColor: c.sunken, opacity: anim }} />;
}

export function Loading({ label }: { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, backgroundColor: c.page }}>
      <ActivityIndicator color={c.action} />
      {label ? (
        <T v="caption" c="textSecondary">
          {label}
        </T>
      ) : null}
    </View>
  );
}

export function Empty({ icon = 'compass', title, sub, action }: { icon?: IconName; title: string; sub?: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 16 }}>
      <Icon name={icon} size={30} color={c.mute} strokeWidth={1.6} />
      <T v="bodyStrong" center>
        {title}
      </T>
      {sub ? (
        <T v="caption" c="textSecondary" center>
          {sub}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: 6, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export function Notice({ icon = 'info', children, tone = 'tag' }: { icon?: IconName; children: ReactNode; tone?: 'tag' | 'ai' | 'warn' }) {
  const { c } = useTheme();
  const bg = tone === 'ai' ? c.ai : tone === 'warn' ? c.alertSoft : c.tag;
  const fg = tone === 'tag' ? c.tagText : c.text;
  return (
    <View style={{ flexDirection: 'row', gap: 10, backgroundColor: bg, borderRadius: radius.tile, paddingVertical: 11, paddingHorizontal: 13, alignItems: 'flex-start' }}>
      <View style={{ paddingTop: 1 }}>
        <Icon name={icon} size={16} color={tone === 'ai' ? c.aiIcon : tone === 'warn' ? c.alert : fg} />
      </View>
      <View style={{ flex: 1 }}>
        {typeof children === 'string' ? (
          <T v="caption" c={fg}>
            {children}
          </T>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

// ---------- bottom sheet ----------
export function Sheet({ visible, onClose, children, title }: { visible: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
          <View style={{ width: '100%', maxWidth: MAX_W, alignSelf: 'center', backgroundColor: c.card, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(26, insets.bottom + 14), gap: 12, maxHeight: '88%' }}>
            <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.sunken }} />
            {title ? <T v="title">{title}</T> : null}
            <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- toast ----------
type ToastMsg = { text: string; action?: { label: string; onPress: () => void } };
const ToastCtx = createContext<(m: ToastMsg | string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: ToastMsg | string) => {
    setMsg(typeof m === 'string' ? { text: m } : m);
    if (timer.current) clearTimeout(timer.current);
    // Something to tap ("Undo") stays up longer than a plain message.
    timer.current = setTimeout(() => setMsg(null), typeof m !== 'string' && m.action ? 8000 : 4200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? (
        <View pointerEvents="box-none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, bottom: 112 + insets.bottom, alignItems: 'center', paddingHorizontal: 16 }}>
          <View style={{ width: '100%', maxWidth: MAX_W - 32, backgroundColor: c.selected, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, ...({ boxShadow: c.heroShadow } as ViewStyle) }}>
            <T v="caption" c="onSelected" style={{ flex: 1 }}>
              {msg.text}
            </T>
            {msg.action ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={12}
                onPress={() => {
                  msg.action?.onPress();
                  setMsg(null);
                }}
                style={[{ paddingVertical: 6, paddingHorizontal: 4 }, pointer]}>
                <T v="label" c="#F7C274">
                  {msg.action.label}
                </T>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastCtx.Provider>
  );
}

// ---------- pill for floating actions ----------
export function Pill({ label, icon, onPress, dark }: { label: string; icon?: IconName; onPress?: () => void; dark?: boolean }) {
  const { c } = useTheme();
  const bg = dark ? c.selected : c.card;
  const fg = dark ? c.onSelected : c.text;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: bg, borderRadius: radius.chip, paddingVertical: 9, paddingHorizontal: 14, alignSelf: 'flex-start' }, !dark && { borderWidth: 1, borderColor: c.hairline }, pointer, pressed && { opacity: 0.8 }]}>
      {icon ? <Icon name={icon} size={15} color={dark ? fg : c.aiIcon} /> : null}
      <T v="label" c={fg}>
        {label}
      </T>
    </Pressable>
  );
}

export function SectionTitle({ children, right, sub }: { children: string; right?: ReactNode; sub?: string }) {
  return (
    <View style={{ marginTop: 14, gap: 2 }}>
      <Row between>
        <T v="title" lines={1} style={{ flexShrink: 1 }}>
          {children}
        </T>
        {right}
      </Row>
      {sub ? (
        <T v="caption" c="textSecondary">
          {sub}
        </T>
      ) : null}
    </View>
  );
}

/** A short label above a heading. */
export function Eyebrow({ children, c: color = 'mute' }: { children: string; c?: ColorKey | (string & {}) }) {
  return (
    <T v="eyebrow" c={color}>
      {children}
    </T>
  );
}

/** The one dark card on a screen: the next thing to do, with a lamp lit for each thing done. */
export function HeroCard({
  eyebrow,
  title,
  sub,
  done,
  total,
  action,
  onAction,
  secondary,
  onSecondary,
  icon,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
  done?: number;
  total?: number;
  action?: string;
  onAction?: () => void;
  secondary?: string;
  onSecondary?: () => void;
  icon?: IconName;
}) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.hero, borderRadius: radius.card, padding: 18, gap: 8, ...({ boxShadow: c.heroShadow } as ViewStyle) }}>
      <Row between>
        <Row gap={6}>
          {icon ? <Icon name={icon} size={15} color={c.sun} /> : null}
          <T v="label" c="sun">
            {eyebrow}
          </T>
        </Row>
        {total ? (
          <T v="label" c="heroSub">
            {`${done ?? 0} of ${total} done`}
          </T>
        ) : null}
      </Row>
      {total ? <Lamps done={done ?? 0} total={total} /> : null}
      <T v="title" c="heroText">
        {title}
      </T>
      {sub ? (
        <T v="caption" c="heroSub">
          {sub}
        </T>
      ) : null}
      {action || secondary ? (
        <Row gap={10} style={{ marginTop: 6 }}>
          {action ? (
            <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={({ pressed }) => [{ backgroundColor: c.heroBtn, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 16, flexGrow: 1, alignItems: 'center', transform: [{ translateY: pressed ? 1 : 0 }] }, pointer]}>
              <T v="bodyStrong" c="heroBtnText">
                {action}
              </T>
            </Pressable>
          ) : null}
          {secondary ? (
            <Pressable accessibilityRole="button" accessibilityLabel={secondary} onPress={onSecondary} style={({ pressed }) => [{ borderRadius: radius.button, paddingVertical: 11, paddingHorizontal: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center' }, pointer, pressed && { opacity: 0.85 }]}>
              <T v="bodyStrong" c="heroText">
                {secondary}
              </T>
            </Pressable>
          ) : null}
        </Row>
      ) : null}
    </View>
  );
}

/** A string of lamps, lit up to where you are. */
export function Lamps({ done, total, style }: { done: number; total: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const n = Math.min(total, 14);
  const on = Math.round((done / Math.max(1, total)) * n);
  return (
    <View accessibilityElementsHidden style={[{ flexDirection: 'row', alignItems: 'center', height: 14 }, style]}>
      <View style={{ position: 'absolute', left: 4, right: 4, top: 6.5, height: 1, backgroundColor: 'rgba(255,255,255,0.22)' }} />
      {Array.from({ length: n }).map((_, i) => (
        <View key={i} style={{ flex: 1, alignItems: i === 0 ? 'flex-start' : i === n - 1 ? 'flex-end' : 'center' }}>
          <View style={[{ width: 9, height: 9, borderRadius: 5 }, i < on ? ({ backgroundColor: c.sun, boxShadow: `0 0 9px 2px ${c.sun}88` } as ViewStyle) : { backgroundColor: '#3A5186' }]} />
        </View>
      ))}
    </View>
  );
}
