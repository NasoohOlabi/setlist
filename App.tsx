import { syncAlert, openAlertSettings, enablePreciseTiming } from "./alerts";
import { accessToken, signOut } from "./kestrel";
import { useSignedIn, signIn } from "./sign-in";
import React, { useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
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
  coach,
  coachErrorMessage,
  withReply,
  describe,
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
export default function App() {
  const [tab, go] = useState<Tab>("Train");
  const [rows, refresh] = useState(list);
  const [draft, setDraft] = useState<Draft>();
  const [profile, setProfile] = useState(() => read("profile", ""));
  const signedIn = useSignedIn();
  React.useEffect(() => {
    Secure.deleteItemAsync("openai").catch(() =>
      Alert.alert(
        "Could not remove the old OpenAI key. Restart Setlist to retry.",
      ),
    );
  }, []);
  const [messages, setMessages] = useState(() => read<Message[]>("chat", []));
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
    write("chat", m);
    setMessages(m);
    syncChatTimers(messages, m, syncAlert);
    if (!m.length) setEditIndex(undefined);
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
  async function send() {
    if (!question.trim() || busy) return;
    const token = accessToken();
    if (!token) return Alert.alert("Sign in to Kestrel in Settings first.");
    const next: Message[] = [
      ...messages,
      { role: "user", content: question.trim() },
    ];
    wait(true);
    ask("");
    setMessages(next);
    requestAnimationFrame(() => scroll.current?.scrollToEnd());
    try {
      const reply = await coach(token, next, rows, profile, fetch, editIndex);
      history(withReply(next, reply));
      setEditIndex(undefined);
      if (reply.draft) edit({ data: reply.draft, chat: true });
      else requestAnimationFrame(() => scroll.current?.scrollToEnd());
    } catch (e) {
      setMessages(messages);
      ask(question);
      Alert.alert("Message failed", coachErrorMessage(e));
    } finally {
      wait(false);
    }
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#F4F7FF" }}>
        <StatusBar barStyle="dark-content" />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ paddingHorizontal: 20, paddingVertical: 10 }}>
            <Text
              style={[
                s.h,
                { color: blue, fontStyle: "italic", letterSpacing: -0.8 },
              ]}
            >
              Setlist
            </Text>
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
              <Tracker edit={(data, active) => edit({ data, active })} />
            ) : tab === "Log" ? (
              <>
                <Text style={s.title}>Training log</Text>
                {!rows.length && (
                  <Text style={s.sub}>
                    Log a set in Train or import your history in Settings.
                  </Text>
                )}
                {rows.map(({ id, data }, i) => (
                  <View key={id} style={s.block}>
                    {rows[i - 1]?.data.date !== data.date && (
                      <Text style={s.h}>{data.date}</Text>
                    )}
                    <Text style={s.text}>{describe(data)}</Text>
                    <View style={s.row}>
                      <Button label="Edit" onPress={() => edit({ id, data })} />
                      <Button
                        label="Delete"
                        tone="danger"
                        onPress={() =>
                          Alert.alert("Delete workout?", describe(data), [
                            { text: "Cancel" },
                            {
                              text: "Delete",
                              onPress: () => {
                                remove(id);
                                refresh(list());
                              },
                            },
                          ])
                        }
                      />
                    </View>
                  </View>
                ))}
              </>
            ) : tab === "Coach" ? (
              <>
                <Text style={s.title}>Coach</Text>
                <Text style={s.sub}>
                  Send shares your profile, 15 latest entries and up to 10
                  messages through Kestrel to OpenAI. API charges apply. Review
                  drafts before saving.
                </Text>
                {messages.map((m, i) =>
                  m.plan ? (
                    <PlanCard
                      key={i}
                      plan={m.plan}
                      reply={m.content}
                      disabled={busy}
                      canBreakDown={!question}
                      edit={(item) => {
                        setEditIndex(i);
                        if (item)
                          ask(
                            `Break down ${item} into timed intervals. Keep the same total duration.`,
                          );
                        input.current?.focus();
                      }}
                      track={(widget) => {
                        history(
                          withReply(messages, {
                            content: widget.label,
                            widget,
                          }),
                        );
                        requestAnimationFrame(() =>
                          scroll.current?.scrollToEnd(),
                        );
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
                      write("profile", v);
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
                  onPress={() =>
                    Alert.alert(
                      "Clear conversation?",
                      "Chat timers will stop. Workouts are kept.",
                      [
                        { text: "Cancel" },
                        { text: "Clear", onPress: () => history([]) },
                      ],
                    )
                  }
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
                  disabled={busy}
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
