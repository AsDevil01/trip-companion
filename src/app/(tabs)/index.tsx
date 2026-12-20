import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";

import { Story } from "@/components/Story";
import { HeroReel } from "@/components/HeroReel";
import { World } from "@/components/World";
import { Icon } from "@/components/Icon";
import { Icon3D, type Icon3DName } from "@/components/Icon3D";
import {
  Carousel,
  Glass,
  Photo,
  PlaceCard,
  PressScale,
  shadow,
} from "@/components/photo";
import {
  Button,
  Card,
  Chip,
  Eyebrow,
  Row,
  Screen,
  SectionTitle,
  Sheet,
  T,
  useToast,
} from "@/components/ui";
import { myTrips } from "@/lib/api";
import { pickTicketImage } from "@/lib/image";
import { setPendingShot } from "@/lib/pending";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth";
import { daysIn, longWeekends } from "@/lib/dates";
import {
  compactRange,
  firstName,
  isoDay,
  nextWeekend,
  parseDay,
  range,
} from "@/lib/format";
import { CITIES, ideasFrom, themeForPlace } from "@/lib/ideas";
import { forYou, type Interest, interests, remember } from "@/lib/foryou";
import { motionTag, scrollToTop } from "@/lib/motion";
import { prefetchPhotos } from "@/lib/photos";
import { placeAt, placeIn } from "@/lib/places";
import { namesByZone, type Zone, zoneFor } from "@/lib/world/zones";
import { supabase } from "@/lib/supabase";
import { nextIndex } from "@/lib/today";
import { useDictation } from "@/lib/voice";
import type { Trip } from "@/lib/types";
import { useTheme } from "@/theme";
import { type } from "@/theme/tokens";

const EXAMPLES: { label: string; icon: Icon3DName; text: string }[] = [
  {
    label: "Hills with friends",
    icon: "mountain",
    text: "4 of us, hills and coffee estates, Christmas long weekend, veg food, bus is fine",
  },
  {
    label: "Beach, low budget",
    icon: "beach",
    text: "5 friends, a quiet beach, next weekend, under ₹8k each",
  },
  {
    label: "Couple getaway",
    icon: "couple",
    text: "Me and my partner, relaxed trip, New Year long weekend, nice stay",
  },
  {
    label: "Family by train",
    icon: "train",
    text: "Family of 4 with kids, 4 days in January, by train, not too much walking",
  },
];

// A 3D icon for each long weekend.
const HOLIDAY_ICON: Record<string, Icon3DName> = {
  Christmas: "tree",
  "New Year": "fireworks",
  "Republic Day": "india",
  "Independence Day": "india",
  "Good Friday": "sun",
  "May Day": "sun",
  "Gandhi Jayanti": "calendar",
};
// Height of the photo hero; the trip box overlaps its lower edge.
const HERO = 470;
// Height of the 3D island further down.
const ISLAND = 360;

export default function Home() {
  const { c, dark } = useTheme();
  const { profile, setHomeCity, problem } = useAuth();
  const city = profile?.home_city || "Bengaluru";
  const first = profile?.name ? firstName(profile.name) : "";
  const [text, setText] = useState("");
  const [focus, setFocus] = useState(false);
  const [pickCity, setPickCity] = useState(false);
  const [next, setNext] = useState<Trip | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [seen, setSeen] = useState<Interest[]>([]);
  const [toBook, setToBook] = useState(0);
  const toast = useToast();
  const [wkStart, wkEnd] = nextWeekend();
  const weekends = useMemo(() => longWeekends(isoDay(new Date()), 4), []);

  const all = useMemo(() => ideasFrom(city), [city]);
  const short = all.filter((i) => i.length === "weekend");
  const longer = all.filter((i) => i.length !== "weekend");
  // A different hero photo each day.
  const [dayNo] = useState(() => Math.floor(Date.now() / 86_400_000));
  const hero = short.length ? short[dayNo % short.length] : all[0];
  // The hero photos: today's pick first, then the other weekend ideas.
  const reel = useMemo(() => {
    const wk = all.filter((i) => i.length === "weekend");
    const lead = wk.length ? wk[dayNo % wk.length] : all[0];
    return (lead ? [lead, ...all.filter((i) => i !== lead)] : all).slice(0, 5);
  }, [all, dayNo]);

  useEffect(() => {
    prefetchPhotos(all.map((i) => i.place));
  }, [all]);

  useFocusEffect(
    useCallback(() => {
      const today = isoDay(new Date());
      interests().then(setSeen);
      myTrips()
        .then(async (ts) => {
          setTrips(ts);
          const n = ts.find((t) => !t.end_date || t.end_date >= today) ?? null;
          setNext(n);
          if (!n) return setToBook(0);
          const { count } = await supabase
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .eq("trip_id", n.id)
            .eq("status", "to_book");
          setToBook(count ?? 0);
        })
        .catch(() => {});
    }, []),
  );

  // The globe: your city, the ideas, and whatever place you are typing about.
  const homeAt = useMemo(() => placeAt(city), [city]);
  const globePlaces = useMemo(
    () =>
      all
        .map((i) => placeAt(i.place))
        .filter((a): a is [number, number] => !!a)
        .map((at) => ({ at })),
    [all],
  );
  const typedAt = useMemo(() => placeIn(text), [text]);
  // Which corner of the island to fly to: what you're typing, or the idea card you're pointing at.
  const [pointed, setPointed] = useState<Zone | null>(null);
  const zone = useMemo(() => zoneFor(text, all) ?? pointed, [text, all, pointed]);
  const names = useMemo(() => namesByZone(all), [all]);

  // Ideas picked from your trips and searches (or a nearby / India / abroad mix when you're new).
  const picks = useMemo(() => forYou(city, trips, seen), [city, trips, seen]);
  const plan = (params: Record<string, string>) => {
    if (params.destination) remember({ kind: "view", text: params.destination, theme: themeForPlace(params.destination) });
    router.push({ pathname: "/plan", params });
  };
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    track("discover_plan_tapped", { typed: true, chars: t.length });
    remember({ kind: "search", text: t, theme: zoneFor(t, all) ?? themeForPlace(t) });
    plan({ text: t });
  };

  const hour = new Date().getHours();
  const greet =
    hour < 5
      ? "Up late"
      : hour < 12
        ? "Good morning"
        : hour < 17
          ? "Good afternoon"
          : "Good evening";
  const input = useRef<{ focus: () => void } | null>(null);
  const endRef = useRef<unknown>(null);
  const addText = useCallback(
    (t: string) => setText((prev) => (prev.trim() ? `${prev.trim()} ${t}` : t)),
    [],
  );
  const voice = useDictation(addText);
  const today = isoDay(new Date());
  const daysAway = next?.start_date
    ? Math.round(
        (parseDay(next.start_date)!.getTime() - parseDay(today)!.getTime()) /
          86_400_000,
      )
    : null;
  // During the trip the card opens Today and says what's next.
  const onTrip =
    daysAway !== null &&
    daysAway <= 0 &&
    !!next?.end_date &&
    next.end_date >= today;
  const tripDays = next?.plan?.days ?? [];
  const nowItems = tripDays.find((d) => d.date === today)?.items ?? [];
  const nowNext = onTrip
    ? nowItems[
        nextIndex(
          nowItems,
          new Date().getHours() * 60 + new Date().getMinutes(),
        )
      ]
    : undefined;
  const tripDayNo = tripDays.findIndex((d) => d.date === today);

  const pasteLink = async () => {
    track("home_link_tapped");
    try {
      // Some browsers ask first or never answer, so give up after a moment and use the box instead.
      const read =
        Platform.OS === "web" && typeof navigator !== "undefined"
          ? navigator.clipboard?.readText?.()
          : undefined;
      const clip = read
        ? await Promise.race([
            read,
            new Promise<string>((res) => setTimeout(() => res(""), 1500)),
          ])
        : "";
      const url = clip?.match(/https?:\/\/\S+/)?.[0];
      if (url) {
        addText(url);
        toast(
          "Added the link you copied. Add anything else, then tap the arrow.",
        );
        return;
      }
    } catch {
      // The browser may not let pages read what was copied. Fall back to the box.
    }
    input.current?.focus();
    toast("Paste the link to a reel, blog or itinerary in the box.");
  };

  const fromShot = async () => {
    const pic = await pickTicketImage().catch(() => null);
    if (!pic) return;
    track("discover_plan_tapped", { typed: !!text.trim(), screenshot: true });
    setPendingShot(pic);
    plan({ shot: "1", ...(text.trim() ? { text: text.trim() } : {}) });
  };

  return (
    <Screen nav>
      {/* Hero: full-bleed photos of places you could go, one after another, with the question over them. */}
      <HeroReel
        ideas={reel}
        height={HERO}
        page={c.page}
        onPick={(i) => {
          track("idea_tapped", { place: i.place, city, reel: true });
          plan({ destination: i.place, length: i.length });
        }}
      >
        <T v="label" c="rgba(255,255,255,0.86)" style={{ letterSpacing: 1.2, textTransform: "uppercase", fontSize: 11 }}>
          {first ? `${greet}, ${first}` : greet}
        </T>
        <T
          v="hero"
          c="#FFFFFF"
          style={[
            { fontSize: 46, lineHeight: 50, letterSpacing: -1 },
            Platform.OS === "web" ? ({ textShadow: "0 2px 24px rgba(0,0,0,0.35)" } as object) : null,
          ]}
        >
          Where to next?
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Starting from ${city}. Change city`}
          onPress={() => setPickCity(true)}
          style={({ pressed }) => [
            {
              alignSelf: "flex-start",
              marginTop: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: "rgba(255,255,255,0.18)",
              borderWidth: 0.5,
              borderColor: "rgba(255,255,255,0.32)",
              borderRadius: 999,
              paddingVertical: 8,
              paddingHorizontal: 12,
            },
            Platform.OS === "web"
              ? ({
                  cursor: "pointer",
                  backdropFilter: "blur(14px)",
                  WebkitBackdropFilter: "blur(14px)",
                } as object)
              : null,
            pressed && { transform: [{ scale: 0.96 }] },
          ]}
        >
          <Icon3D name="pin" size={18} />
          <T v="label" c="#FFFFFF">{`From ${city}`}</T>
          <Icon name="chevron-down" size={13} color="rgba(255,255,255,0.85)" />
        </Pressable>
      </HeroReel>

      <Card
        gap={12}
        style={[
          {
            padding: 16,
            marginTop: -96,
            borderWidth: focus ? 1.5 : 0,
            borderColor: c.accentBorder,
          },
          shadow(dark ? 0.4 : 0.1),
        ]}
      >
        <Row between>
          <Eyebrow c="sunText">Describe the trip</Eyebrow>
          {voice.listening ? (
            <T v="label" c="action">
              Listening…
            </T>
          ) : null}
        </Row>
        <TextInput
          ref={input as never}
          value={text}
          onChangeText={setText}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          multiline
          accessibilityLabel="Describe your trip"
          placeholder="4 of us, hills, Christmas long weekend, veg food, bus is fine"
          placeholderTextColor={c.mute}
          onKeyPress={(e) => {
            const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
            if (Platform.OS === "web" && ev.key === "Enter" && !ev.shiftKey) {
              (
                e as unknown as { preventDefault?: () => void }
              ).preventDefault?.();
              submit();
            }
          }}
          style={[
            type.title,
            {
              fontFamily: "Fraunces_400Regular",
              fontSize: 20,
              lineHeight: 27,
              color: c.text,
              minHeight: 82,
              textAlignVertical: "top",
            },
            Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
          ]}
        />
        <Row between>
          <Row gap={6} style={{ flex: 1 }} wrap>
            <Chip label="Link" icon="link" onPress={pasteLink} />
            <Chip label="Photo" icon="photo" onPress={fromShot} />
            {voice.available ? (
              <Chip
                label={voice.listening ? "Stop" : "Voice"}
                icon="microphone"
                selected={voice.listening}
                onPress={() => (voice.listening ? voice.stop() : voice.start())}
              />
            ) : null}
          </Row>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Plan it"
            disabled={!text.trim()}
            onPress={submit}
            style={({ pressed }) => [
              {
                width: 48,
                height: 48,
                borderRadius: 24,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: text.trim() ? c.action : c.segTrack,
              },
              Platform.OS === "web" && text.trim()
                ? ({ cursor: "pointer" } as object)
                : null,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Icon
              name="arrow-up"
              size={22}
              color={text.trim() ? "#FFFFFF" : c.mute}
              strokeWidth={2.4}
            />
          </Pressable>
        </Row>
      </Card>

      {!text.trim() ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
          style={{ marginHorizontal: -20, marginTop: -4 }}
        >
          <View style={{ width: 14 }} />
          {EXAMPLES.map((e, i) => (
            <Pressable
              key={e.label}
              accessibilityRole="button"
              accessibilityLabel={e.label}
              onPress={() => {
                setText(e.text);
                track("example_tapped", { example: e.label });
              }}
              onHoverIn={() => setPointed(zoneFor(e.text, all))}
              onHoverOut={() => setPointed(null)}
              {...motionTag({ rise: "", press: "" })}
              style={[
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  backgroundColor: c.card,
                  borderRadius: 999,
                  paddingVertical: 7,
                  paddingLeft: 8,
                  paddingRight: 14,
                  borderWidth: 0.5,
                  borderColor: c.hairline,
                },
                dark ? null : shadow(0.06),
                Platform.OS === "web"
                  ? ({ cursor: "pointer", "--i": i } as object)
                  : null,
              ]}
            >
              <Icon3D name={e.icon} size={26} float={i * 0.9} />
              <T v="label">{e.label}</T>
            </Pressable>
          ))}
          <View style={{ width: 14 }} />
        </ScrollView>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          track("discover_plan_tapped", { typed: false });
          plan({});
        }}
        style={[
          { alignSelf: "flex-start", paddingVertical: 2 },
          Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null,
        ]}
      >
        <T v="caption" c="link" style={{ fontFamily: "Manrope_600SemiBold" }}>
          Or pick it step by step
        </T>
      </Pressable>

      {/* Your own trip comes before ideas: it's what you open the app for. */}
      {next ? (
        <>
          <SectionTitle
            right={
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push("/trips")}
              >
                <T v="label" c="link">
                  All trips
                </T>
              </Pressable>
            }
          >
            {onTrip ? "Your trip now" : "Your next trip"}
          </SectionTitle>
          <PressScale
            label={`Open ${next.title}`}
            onPress={() =>
              router.push(
                onTrip ? `/trip/${next.id}/travel` : `/trip/${next.id}`,
              )
            }
            style={[
              {
                borderRadius: 24,
                backgroundColor: c.card,
                overflow: "hidden",
                borderWidth: 0.5,
                borderColor: c.hairline,
              },
              dark ? null : shadow(0.1),
            ]}
          >
            <Photo
              place={next.destination ?? next.title}
              theme={next.theme}
              shade="bottom"
              style={{ height: 190 }}
            >
              <View
                style={{
                  position: "absolute",
                  top: 12,
                  left: 12,
                  flexDirection: "row",
                  gap: 6,
                }}
              >
                <Glass
                  label={
                    daysAway === null
                      ? "Dates to pick"
                      : onTrip && tripDayNo >= 0
                        ? `Day ${tripDayNo + 1} of ${tripDays.length}`
                        : daysAway <= 0
                          ? "Happening now"
                          : daysAway === 1
                            ? "Tomorrow"
                            : `In ${daysAway} days`
                  }
                  icon="calendar"
                />
              </View>
              <View
                style={{
                  position: "absolute",
                  left: 16,
                  right: 16,
                  bottom: 14,
                  gap: 2,
                }}
              >
                <T v="display" c="#FFFFFF" lines={1}>
                  {next.title}
                </T>
                <T v="caption" c="rgba(255,255,255,0.9)" lines={1}>
                  {[
                    compactRange(next.start_date, next.end_date),
                    next.travellers
                      ? `${next.travellers} ${next.travellers === 1 ? "person" : "people"}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </T>
              </View>
            </Photo>
            <Row between style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              {onTrip ? (
                <T v="caption" c="text" style={{ flex: 1 }} lines={1}>
                  {nowNext
                    ? `Next: ${nowNext.title}${nowNext.time ? ` · ${nowNext.time}` : ""}`
                    : "Your day, tickets and spends"}
                </T>
              ) : toBook ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: c.sunSoft,
                    borderRadius: 999,
                    paddingVertical: 5,
                    paddingHorizontal: 10,
                  }}
                >
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: c.sun,
                    }}
                  />
                  <T
                    v="label"
                    c="sunText"
                  >{`${toBook} ${toBook === 1 ? "thing" : "things"} to book`}</T>
                </View>
              ) : (
                <T v="caption" c="textSecondary">
                  Plan, bookings and chat in one place
                </T>
              )}
              <Row gap={4}>
                <T v="label" c="link">
                  {onTrip ? "Open today" : "Open trip"}
                </T>
                <Icon name="arrow-right" size={15} color={c.link} />
              </Row>
            </Row>
          </PressScale>
        </>
      ) : null}

      {picks.picks.length ? (
        <>
          <View style={{ gap: 2 }}>
            <SectionTitle>{picks.title}</SectionTitle>
            <T v="caption" c="textSecondary" style={{ marginTop: -6 }}>
              {picks.sub}
            </T>
          </View>
          <Carousel itemWidth={236}>
            {picks.picks.map(({ spot, reason }) => (
              <PlaceCard
                key={spot.place}
                place={spot.place}
                theme={spot.theme}
                title={spot.place}
                sub={spot.line}
                badge={reason}
                badgeIcon={spot.abroad ? "plane" : picks.personal ? "sparkles" : "map-pin"}
                width={236}
                height={290}
                onPress={() => {
                  track("foryou_tapped", { place: spot.place, reason, personal: picks.personal, abroad: !!spot.abroad });
                  plan({ destination: spot.place, length: spot.length });
                }}
              />
            ))}
          </Carousel>
        </>
      ) : null}

      {problem ? (
        <Card gap={8}>
          <T v="bodyStrong">{"Can't connect right now"}</T>
          <T v="caption" c="textSecondary">
            {problem}
          </T>
          <Button
            label="Try again"
            kind="secondary"
            grow={false}
            onPress={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
          />
        </Card>
      ) : null}


      {weekends.length ? (
        <>
          <SectionTitle>Long weekends ahead</SectionTitle>
          <Carousel itemWidth={168} gap={10}>
            {weekends.map((w) => {
              const days = daysIn(w.start, w.end);
              const leave = days === 4 ? "Take 1 day off" : `${days} days`;
              return (
                <PressScale
                  key={w.start}
                  label={`${w.label} long weekend`}
                  onPress={() => {
                    track("long_weekend_tapped", { label: w.label });
                    plan({
                      start: w.start,
                      end: w.end,
                      label: `${w.label} long weekend`,
                      ...(text.trim() ? { text: text.trim() } : {}),
                    });
                  }}
                  style={[
                    {
                      width: 168,
                      backgroundColor: c.card,
                      borderRadius: 20,
                      padding: 14,
                      gap: 4,
                      borderWidth: 0.5,
                      borderColor: c.hairline,
                    },
                    dark ? null : shadow(0.06),
                  ]}
                >
                  <Row between>
                    <View
                      style={{
                        backgroundColor: c.sunSoft,
                        borderRadius: 999,
                        paddingVertical: 3,
                        paddingHorizontal: 8,
                      }}
                    >
                      <T v="label" c="sunText">
                        {leave}
                      </T>
                    </View>
                    <Icon3D
                      name={HOLIDAY_ICON[w.label] ?? "calendar"}
                      size={40}
                      float={weekends.indexOf(w) * 1.3}
                      style={{ marginTop: -6, marginRight: -4 }}
                    />
                  </Row>
                  <T v="title" lines={1} style={{ fontSize: 19, marginTop: 4 }}>
                    {w.label}
                  </T>
                  <T v="caption" c="textSecondary" lines={1}>
                    {range(w.start, w.end)}
                  </T>
                </PressScale>
              );
            })}
          </Carousel>
        </>
      ) : null}

      {hero ? (
        <>
          <SectionTitle>Idea of the day</SectionTitle>
          <View {...motionTag({ reveal: "" })}>
            <PlaceCard
              place={hero.place}
              theme={hero.theme}
              title={hero.place}
              sub={hero.line}
              badge={`From ${city}`}
              badgeIcon="sparkles"
              height={240}
              onPress={() => {
                track("idea_tapped", { place: hero.place, city, hero: true });
                plan({ destination: hero.place, length: hero.length });
              }}
            />
          </View>
        </>
      ) : null}

      {short.length ? (
        <>
          <SectionTitle
            right={<T v="label" c="mute">{`Next: ${range(wkStart, wkEnd)}`}</T>}
          >
            Weekend getaways
          </SectionTitle>
          <Carousel itemWidth={236}>
            {short.map((i) => (
              <PlaceCard
                key={i.place}
                place={i.place}
                theme={i.theme}
                title={i.place}
                sub={i.line}
                badge="Weekend"
                badgeIcon="calendar"
                width={236}
                height={300}
                onPress={() => {
                  track("idea_tapped", { place: i.place, city });
                  plan({ destination: i.place, length: i.length });
                }}
              />
            ))}
          </Carousel>
        </>
      ) : null}

      {longer.length ? (
        <>
          <SectionTitle>Longer trips</SectionTitle>
          <Carousel itemWidth={292}>
            {longer.map((i) => (
              <PlaceCard
                key={i.place}
                place={i.place}
                theme={i.theme}
                title={i.place}
                sub={i.line}
                badge={i.length === "week" ? "A week" : "4–6 days"}
                badgeIcon="luggage"
                width={292}
                height={196}
                onPress={() => {
                  track("idea_tapped", { place: i.place, city });
                  plan({ destination: i.place, length: i.length });
                }}
              />
            ))}
          </Carousel>
        </>
      ) : null}

      {!all.length ? (
        <T v="caption" c="textSecondary">
          {`Type a place above and I'll plan it from ${city}.`}
        </T>
      ) : null}

      {/* The 3D island: a plane flies from your city to each kind of trip, or to the one you type. */}
      <SectionTitle>Kinds of trips</SectionTitle>
      <View
        style={{
          height: ISLAND,
          marginHorizontal: -20,
          marginTop: -8,
          overflow: "hidden",
        }}
      >
        <World
          height={ISLAND}
          dark={dark}
          bg={c.page}
          city={city}
          focus={zone}
          names={names}
          home={homeAt}
          places={globePlaces}
          focusAt={typedAt}
        />
      </View>

      {/* How it works, as a short scroll-through film. */}
      <Story
        onStart={() => {
          track("story_start_tapped", {});
          input.current?.focus();
        }}
      />

      {/* The end of the page, said plainly, so nobody keeps scrolling for more. */}
      <View
        {...motionTag({ reveal: "" })}
        style={{
          alignItems: "center",
          gap: 10,
          paddingTop: 28,
          paddingBottom: 12,
          borderTopWidth: 0.5,
          borderColor: c.hairline,
        }}
      >
        <Icon3D name="airplane" size={60} float />
        <T v="title" center>
          {"That's everything for now"}
        </T>
        <T v="caption" c="textSecondary" center style={{ maxWidth: 300 }}>
          New ideas show up here every day. Come back tomorrow, or plan a trip now.
        </T>
        <Row gap={8}>
          <Button
            label="Back to top"
            kind="secondary"
            small
            grow={false}
            onPress={() => {
              track("home_end_top", {});
              if (!scrollToTop(endRef.current)) input.current?.focus();
            }}
          />
          <Button
            label="Plan a trip"
            small
            grow={false}
            onPress={() => {
              track("home_end_plan", {});
              input.current?.focus();
            }}
          />
        </Row>
        <View ref={endRef as never} />
        <Pressable
          onPress={() => router.push("/about")}
          style={{ alignSelf: "center", paddingVertical: 8 }}
        >
          <T v="label" c="mute" center>
            Place photos from Wikipedia · Prices are estimates until you book · About
          </T>
        </Pressable>
      </View>

      <Sheet
        visible={pickCity}
        onClose={() => setPickCity(false)}
        title="Where do you start from?"
      >
        <Row gap={6} wrap>
          {CITIES.map((cty) => (
            <Chip
              key={cty}
              label={cty}
              selected={cty === city}
              onPress={() => {
                setHomeCity(cty);
                setPickCity(false);
                track("home_city_set", { city: cty });
              }}
            />
          ))}
        </Row>
        <T v="caption" c="textSecondary">
          Not listed? Type your city when you plan a trip.
        </T>
      </Sheet>
    </Screen>
  );
}
