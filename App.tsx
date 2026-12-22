import { durableState, schedule, requestReply } from "./runtime.ts";
import { Log } from "./Log";
import { Workout } from "./Workout";
import { identify, today, type Session, type Plan } from "./training";
import { saveWorkout } from "./store";
import { syncAlert, openAlertSettings, enablePreciseTiming } from "./alerts";
import { accessToken, signOut } from "./kestrel";
import { useSignedIn, signIn } from "./sign-in";
import React, { useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  type TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Secure from "expo-secure-store";
import { Button, Field, s, blue, muted, ice } from "./ui";
import {
  syncChatTimers,
  freshChat,
  trackerReadings,
  coach,
  coachErrorMessage,
  coachBatch,
  completeBatch,
  type Entry,
  type Message,
} from "./training";
import { list, read, remove, restore, save, share, write } from "./store";
import { Tracker, clearTracker } from "./Tracker";
import { Composer, PlanCard, WidgetCard } from "./CoachChat";
import { Editor } from "./Editor";

const tabs = ["Train", "Log", "Coach", "Settings"] as const;
type Tab = (typeof tabs)[number];
type Draft = { data: Entry; id?: string; active?: boolean; chat?: boolean };
function useSetting<A>(key: string, fallback: A) {
  const [state] = useState(() =>
    durableState(
      () => read<A>(key, fallback),
      (value) => write(key, value),
    ),
  );
  return [
    React.useSyncExternalStore(state.subscribe, state.get),
    state.commit,
  ] as const;
}

export default function App() {
  const [tab, go] = useState<Tab>("Train");
  const [rows, refresh] = useState(list);
  const [draft, setDraft] = useState<Draft>();
  const [profile, setProfile] = useSetting<string>("profile", "");
  const [memories, updateNotes] = useSetting<string[]>("coachMemories", []);
  const [note, setNote] = useState<string>();
  function newChat() {
    const readings = trackerReadings(messages);
    Alert.alert(
      "Start a new chat?",
      (readings.length
        ? readings.length +
          " tracker readings may be missing from Log. Review dates and remove duplicates before saving. "
        : "") +
        "This deletes chat messages and standalone trackers, and stops chat timers. Your active workout, log, profile and saved memories stay.",
      [
        { text: "Cancel", style: "cancel" },
        ...(readings.length
          ? [
              {
                text: "Review readings",
                onPress: () =>
                  edit({
                    data: {
                      kind: "note",
                      date: today(),
                      notes: readings.join("\n"),
                    },
                  }),
              },
            ]
          : []),
        {
          text: "New chat",
          style: "destructive",
          onPress: () => {
            history(freshChat(messages));
            setSuggestion(undefined);
            setReview(undefined);
            setFailure("");
            setAttempt(0);
            ask("");
            setEditIndex(undefined);
            openingChat.current = false;
            top();
          },
        },
      ],
    );
  }
  const signedIn = useSignedIn();
  React.useEffect(() => {
    Secure.deleteItemAsync("openai").catch(() =>
      Alert.alert(
        "Could not remove the old OpenAI key. Restart Setlist to retry.",
      ),
    );
  }, []);
  const [conversation] = useState(() =>
    durableState(
      () => read<Message[]>("chat", []),
      (m) => write("chat", m),
    ),
  );
  const messages = React.useSyncExternalStore(
    conversation.subscribe,
    conversation.get,
  );
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  const running = useRef(false);
  const [question, ask] = useState("");
  const [editIndex, setEditIndex] = useState<number>();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [busy, wait] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const openingChat = useRef(false);
  function top() {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function edit(d: Draft) {
    setDraft(d);
    top();
  }
  function history(m: Message[]) {
    const previous = conversation.get();
    conversation.commit(m);
    syncChatTimers(previous, m, syncAlert);
    if (!m.length) setEditIndex(undefined);
  }
  const live = messages.findIndex((m) => m.session);
  const active = messages[live];
  function change(session: Session, plan = active.plan!) {
    const prev = active.session!;
    history(messages.map((m, i) => (i === live ? { ...m, session, plan } : m)));
    if (prev.rest !== session.rest)
      syncAlert(
        "session-rest",
        "Rest complete · " +
          plan.steps.find((x) => x.id === session.current)?.label,
        session.rest,
      );
    if (prev.timer !== session.timer)
      syncAlert(
        "session-clock",
        session.timer?.label ?? "Workout",
        session.timer?.until,
        session.timer?.intervals ?? prev.timer?.intervals,
      );
    if (prev.current !== session.current || session.review !== prev.review)
      top();
  }
  function finish(entries: Entry[]) {
    const next = messages.map((m, i) =>
      i === live ? { ...m, session: undefined, archived: !!entries.length } : m,
    );
    conversation.commit(next, (m) => saveWorkout(entries, m));
    syncAlert("session-rest", "Rest");
    syncAlert(
      "session-clock",
      "Workout",
      undefined,
      active.session?.timer?.intervals,
    );
    refresh(list());
    go(entries.length ? "Log" : "Train");
    top();
  }
  function close(saved: boolean) {
    if (draft?.chat)
      history([
        ...messages,
        {
          role: "assistant",
          content: saved ? "Saved after review." : "Draft discarded.",
        },
      ]);
    setDraft(undefined);
    if (draft?.chat) requestAnimationFrame(() => scroll.current?.scrollToEnd());
    else top();
  }
  function send() {
    const content = question.trim();
    if (!content) return;
    try {
      history([
        ...conversation.get(),
        { role: "user", content, pending: { editIndex } },
      ]);
    } catch {
      Alert.alert(
        "Could not save your message",
        "Your text is still in the composer.",
      );
      return;
    }
    ask("");
    setEditIndex(undefined);
    setFailure("");
    setAttempt(0);
    requestAnimationFrame(() => scroll.current?.scrollToEnd());
  }

  const pending = messages.some((m) => m.pending);
  const inChat = tab === "Coach" && !draft;
  const viewingChat = useRef(inChat);
  React.useLayoutEffect(() => {
    viewingChat.current = inChat;
  }, [inChat]);
  const [suggestion, setSuggestion] = useState<string>();
  const [review, setReview] = useState<Entry>();
  React.useEffect(() => {
    if (!inChat) {
      setFailure("");
      setAttempt(0);
    } else if (suggestion && note === undefined) {
      setNote(suggestion);
      setSuggestion(undefined);
    } else if (review) {
      edit({ data: review, chat: true });
      setReview(undefined);
    }
  }, [inChat, review, suggestion, note]);
  React.useEffect(() => {
    if (!inChat || review || !pending || !signedIn || busy) return;
    if (failure && attempt >= 1) return;
    return schedule(failure ? 30000 : 0, () => {
      if (running.current || conversation.get() !== messages) return;
      const token = accessToken();
      if (!token) return;
      running.current = true;
      wait(true);
      const { context, editIndex } = coachBatch(messages);
      requestReply((signal) =>
        coach(
          token,
          context,
          rows,
          profile,
          (url, init) => fetch(url, { ...init, signal }),
          editIndex,
          memories,
        ),
      )
        .then((reply) => {
          const { updated, messages: result } = completeBatch(
            messages,
            conversation.get(),
            reply,
          );
          if (updated && updated.current !== active?.session?.current) {
            updated.rest = undefined;
            syncAlert("session-rest", "Rest");
          }
          history(result);
          setFailure("");
          setAttempt(0);
          if (reply.proposedMemory) setSuggestion(reply.proposedMemory);
          if (reply.draft) setReview(reply.draft);
          else if (viewingChat.current)
            requestAnimationFrame(() => scroll.current?.scrollToEnd());
        })
        .catch((error) => {
          setFailure(coachErrorMessage(error));
          if (failure) setAttempt(1);
        })
        .finally(() => {
          running.current = false;
          wait(false);
        });
    });
  }, [
    inChat,
    review,
    pending,
    signedIn,
    busy,
    messages,
    failure,
    attempt,
    rows,
    profile,
    memories,
  ]);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#F4F7FF" }}>
        <Modal
          visible={note !== undefined}
          animationType="slide"
          onRequestClose={() => setNote(undefined)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: "#F4F7FF" }}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ padding: 20, gap: 16 }}
              >
                <View style={[s.row, { justifyContent: "space-between" }]}>
                  <Text style={s.title}>Memory</Text>
                  <Button label="Close" onPress={() => setNote(undefined)} />
                </View>
                <Text style={s.sub}>
                  Only notes you save here carry over as memories. They stay on
                  this phone and are sent with future Coach messages. Your
                  profile and log are separate.
                </Text>
                <Field
                  multi
                  label="What should Coach remember?"
                  value={note ?? ""}
                  set={(v) => setNote(v.slice(0, 300))}
                />
                <Button
                  label="Save memory"
                  tone="primary"
                  disabled={
                    !note?.trim() ||
                    memories.length >= 20 ||
                    memories.some(
                      (m) => m.toLowerCase() === note.trim().toLowerCase(),
                    )
                  }
                  onPress={() => {
                    if (note?.trim()) {
                      updateNotes([...memories, note.trim()]);
                      setNote("");
                    }
                  }}
                />
                <Text style={s.h}>Saved notes · {memories.length}/20</Text>
                {memories.map((m, i) => (
                  <View key={m} style={s.block}>
                    <Text style={s.text}>{m}</Text>
                    <Button
                      label="Forget"
                      tone="danger"
                      onPress={() =>
                        Alert.alert("Forget this note?", m, [
                          { text: "Cancel" },
                          {
                            text: "Forget",
                            style: "destructive",
                            onPress: () =>
                              updateNotes(memories.filter((_, j) => i !== j)),
                          },
                        ])
                      }
                    />
                  </View>
                ))}
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
        <StatusBar barStyle="dark-content" />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View
            style={[
              s.row,
              {
                paddingHorizontal: 16,
                paddingVertical: 8,
                justifyContent: "space-between",
              },
            ]}
          >
            <Text
              style={[
                s.h,
                { color: blue, fontStyle: "italic", letterSpacing: -0.8 },
              ]}
            >
              Setlist
            </Text>
            {tab === "Coach" && !draft && (
              <View style={s.row}>
                <Button
                  label="Memory"
                  disabled={busy}
                  onPress={() => setNote("")}
                />
                <Button label="New chat" disabled={busy} onPress={newChat} />
              </View>
            )}
          </View>
          <ScrollView
            ref={scroll}
            onContentSizeChange={() => {
              if (!openingChat.current) return;
              openingChat.current = false;
              scroll.current?.scrollToEnd({ animated: false });
            }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingBottom: 30,
              gap: 16,
            }}
          >
            {draft ? (
              <Editor
                initial={draft.data}
                cancel={() => close(false)}
                done={(data) => {
                  save(data, draft.id);
                  if (draft.active) clearTracker();
                  refresh(list());
                  close(true);
                  go("Log");
                }}
              />
            ) : tab === "Train" ? (
              active ? (
                <Workout
                  key={
                    active.session!.current +
                    ":" +
                    active.session!.sets[active.session!.current]?.length
                  }
                  p={active.plan!}
                  v={active.session!}
                  change={change}
                  finish={finish}
                  coach={() => {
                    openingChat.current = true;
                    go("Coach");
                  }}
                />
              ) : (
                <Tracker edit={(data, active) => edit({ data, active })} />
              )
            ) : tab === "Log" ? (
              <Log
                rows={rows}
                edit={(row) => edit(row)}
                remove={(id) => {
                  remove(id);
                  refresh(list());
                }}
              />
            ) : tab === "Coach" ? (
              <>
                <Text style={s.title}>Coach</Text>
                <Text style={s.sub}>
                  Sending shares your profile, approved memories, recent chat,
                  active workout and 15 latest log entries through Kestrel to
                  OpenAI. Messages save on this phone first. Coach retries once
                  after 30 seconds in this chat. API charges apply per attempt.
                </Text>
                {active && (
                  <Button
                    label={"Resume · " + active.plan!.title}
                    onPress={() => {
                      go("Train");
                      top();
                    }}
                  />
                )}
                {messages.map((m, i) =>
                  m.plan ? (
                    <PlanCard
                      key={i}
                      plan={m.plan}
                      loads={m.session?.loads}
                      reply={m.content}
                      disabled={busy}
                      canBreakDown={!question}
                      edit={(item) => {
                        if (live >= 0 && live !== i)
                          return Alert.alert(
                            "Finish your current workout first.",
                          );
                        setEditIndex(i);
                        if (item)
                          ask(
                            `Break down ${item} into timed intervals. Keep the same total duration.`,
                          );
                        input.current?.focus();
                      }}
                      live={live === i}
                      track={(widget) => {
                        if (live >= 0 && live !== i)
                          return Alert.alert(
                            "Finish your current workout in Train first.",
                          );
                        if (live < 0) {
                          const plan = identify(m.plan!);
                          const current =
                            plan.steps[
                              Math.max(
                                0,
                                m.plan!.steps.indexOf(
                                  widget as Plan["steps"][number],
                                ),
                              )
                            ].id!;
                          history(
                            messages.map((a, j) =>
                              i === j
                                ? {
                                    ...a,
                                    plan,
                                    archived: false,
                                    session: {
                                      date: today(),
                                      current,
                                      sets: {},
                                      done: [],
                                    },
                                  }
                                : a,
                            ),
                          );
                        }
                        go("Train");
                        top();
                      }}
                    />
                  ) : m.widget ? (
                    <WidgetCard
                      key={i}
                      widget={m.widget}
                      disabled={busy}
                      update={(widget) =>
                        history(
                          messages.map((message, index) =>
                            index === i ? { ...message, widget } : message,
                          ),
                        )
                      }
                    />
                  ) : (
                    <View
                      key={i}
                      style={{
                        backgroundColor: m.role === "user" ? blue : "white",
                        ...(m.role === "user"
                          ? { borderBottomRightRadius: 4 }
                          : { borderTopLeftRadius: 4 }),
                        borderRadius: 18,
                        padding: 14,
                        alignSelf:
                          m.role === "user" ? "flex-end" : "flex-start",
                        maxWidth: "94%",
                      }}
                    >
                      <Text
                        selectable
                        style={[
                          s.text,
                          m.role === "user" && { color: "white" },
                        ]}
                      >
                        {m.content}
                      </Text>
                    </View>
                  ),
                )}
                {pending && (
                  <View style={{ gap: 8 }}>
                    <Text style={s.sub}>
                      Saved on this phone.{" "}
                      {!signedIn
                        ? "Sign in from Settings to send."
                        : busy
                          ? "Waiting for Coach..."
                          : failure
                            ? failure +
                              (attempt ? "" : " Retrying in 30 seconds.")
                            : "Queued for Coach."}
                    </Text>
                    {signedIn && !busy && !!failure && (
                      <Button
                        label="Retry now"
                        onPress={() => {
                          setFailure("");
                          setAttempt(0);
                        }}
                      />
                    )}
                  </View>
                )}
              </>
            ) : (
              <>
                <Text style={s.title}>Settings</Text>
                <Text style={s.h}>Workout history</Text>
                <Text style={s.sub}>
                  Imports merge by ID and keep existing entries. Exports include
                  your profile. Keep the JSON private.
                </Text>
                <Button
                  label="Import JSON"
                  onPress={async () => {
                    try {
                      const n = await restore();
                      if (n != null) {
                        refresh(list());
                        setProfile(read("profile", ""));
                        Alert.alert("Imported " + n + " entries");
                      }
                    } catch {
                      Alert.alert(
                        "Could not import",
                        "Select a valid Setlist backup.",
                      );
                    }
                  }}
                />
                <Button
                  label="Export JSON"
                  onPress={() =>
                    share().catch(() => Alert.alert("Export failed"))
                  }
                />
                <Field
                  label="Coach profile"
                  multi
                  value={profile}
                  set={(v) => {
                    if (v.length <= 4000) {
                      setProfile(v);
                    }
                  }}
                />
                <Text style={s.h}>Timer alerts</Text>
                <Text style={s.sub}>
                  Allow notifications and turn on sound for Timer completion.
                  Allow precise timing for rests with the screen locked.
                </Text>
                <Button
                  label="Notification settings"
                  onPress={() => void openAlertSettings()}
                />
                <Button
                  label="Allow precise timing"
                  onPress={() => void enablePreciseTiming()}
                />
                <Text style={s.h}>Kestrel</Text>
                <Text style={s.sub}>
                  {signedIn
                    ? "Signed in until you sign out or revoke access."
                    : "Sign in through your browser to use Coach. Training works offline."}
                </Text>
                <Button
                  disabled={busy}
                  label={signedIn ? "Sign out" : "Sign in to Kestrel"}
                  onPress={async () => {
                    wait(true);
                    try {
                      if (signedIn) await signOut();
                      else await signIn();
                    } catch {
                      Alert.alert(
                        signedIn
                          ? "Could not revoke access. Try again when online."
                          : "Kestrel sign-in failed. Try again.",
                      );
                    } finally {
                      wait(false);
                    }
                  }}
                />
                <Button
                  label="Clear conversation"
                  tone="danger"
                  disabled={busy}
                  onPress={newChat}
                />
              </>
            )}
          </ScrollView>
          {!draft && tab === "Coach" && (
            <Composer
              input={input}
              question={question}
              ask={ask}
              busy={busy}
              send={send}
              editing={
                editIndex === undefined
                  ? undefined
                  : messages[editIndex]?.plan?.title
              }
              cancelEdit={() => setEditIndex(undefined)}
            />
          )}
          {!draft && (
            <View
              style={[
                s.row,
                {
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  backgroundColor: "white",
                  gap: 2,
                },
              ]}
            >
              {tabs.map((t) => (
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: t === tab }}
                  key={t}
                  onPress={() => {
                    openingChat.current = t === "Coach" && tab !== t;
                    go(t);
                    if (t !== "Coach") top();
                    else if (tab === t)
                      scroll.current?.scrollToEnd({ animated: false });
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    backgroundColor: t === tab ? ice : "white",
                    borderRadius: 12,
                  }}
                >
                  <Text
                    style={{
                      textAlign: "center",
                      color: t === tab ? blue : muted,
                      fontWeight: "800",
                      fontSize: 15,
                    }}
                  >
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
