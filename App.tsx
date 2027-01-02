import { DeviceEventEmitter, NativeModules, type TextInput as NativeInput } from "react-native";
import { coachExport } from "./coachExport.ts";
import { Attachments, VoiceProvider, forgetMedia, readPhoto, type Media } from "./CoachMedia";
import { ExerciseForm, PlanEditor } from "./PlanEditor";
import { durableState, schedule, requestReply } from "./runtime.ts";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { CoachStreamError, type CoachLink, type CoachProgress } from "./coachLink.ts";
import { localCoach, quickQuestions } from "./localCoach.ts";
import { useNetworkState } from "expo-network";
import type { Diagnostic } from "./diagnostics.ts";
import {
  loadConversation,
  recordCoach,
  shareCoachEvents,
  coachEvents,
  saveWorkout,
  list,
  recentJournal,
  read,
  remove,
  restore,
  save,
  share,
  write,
} from "./store";
import { Log } from "./Log";
import { Workout } from "./Workout";
import { useFloatingTimer } from "./FloatingTimer";
import { useMotionTelemetry } from "./MotionTelemetry";
import { syncAlert } from "./alerts";
import {
  PermissionNudge,
  PermissionSettings,
  useAppPermissions,
} from "./Permissions";
import { prepareCoach, type CoachNotes, type LookupCache } from "./coachContext";
import { accessToken, signOut } from "./kestrel";
import { useSignedIn, signIn } from "./sign-in";
import React, { useRef, useState } from "react";
import { Alert, type FlatList, Keyboard, KeyboardAvoidingView, ScrollView, StatusBar, Switch, Text, View } from "react-native";
import * as Secure from "expo-secure-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import { OneUIProvider, Screen, TabBar, PageTitle, PageModal, Group, Sheet, Button, Field, Pressable, useBackHandler, s, blue, ice, muted, size, space, radius } from "./ui";
import {
  identify,
  today,
  timerLeft,
  sessionEvent,
  type Session,
  type Plan,
  syncChatTimers,
  freshChat,
  trackerReadings,
  coach,
  describePhoto,
  coachErrorMessage,
  coachModels,
  selectedCoachModel,
  type CoachModel,
  type Delivery,
  backoff,
  retryableStatus,
  coachBatch,
  completeBatch,
  workoutRequest,
  endWorkout,
  type Entry,
  type Row,
  type Message,
} from "./training";
import { Tracker, clearTracker } from "./Tracker";
import {
  CoachHeader,
  ChatIntro,
  DeliveryStatus, formatMessageTime,
  Composer,
  PlanCard,
  WidgetCard,
} from "./CoachChat";
import { MachinePreviews } from "./Guide";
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
  React.useEffect(() => {
    const bridge = NativeModules.CoachExport;
    if (!bridge) return;
    const subscription = DeviceEventEmitter.addListener(
      "coachExport", ({ id, day }: { id: string; day: string }) => {
        try {
          const data = coachExport(day, read<Message[]>("chat", []), coachEvents());
          bridge.respond(id, JSON.stringify(data));
        } catch {
          bridge.respond(id, "");
        }
      },
    );
    bridge.enable();
    return () => subscription.remove();
  }, []);
  return (
    <OneUIProvider>
      <VoiceProvider><Setlist /></VoiceProvider>
    </OneUIProvider>
  );
}

function Setlist() {
  const [confirmClear, setConfirmClear] = useState(false);
  const dismissClear = () => setConfirmClear(false);
  const [tab, go] = useState<Tab>("Train");
  const [draft, setDraft] = useState<Draft>();
  const [journalVersion, refresh] = React.useReducer((v: number) => v + 1, 0);
  const showingLog = tab === "Log" && !draft;
  const rows = React.useMemo(
    () => (showingLog ? list() : []),
    [showingLog, journalVersion],
  );
  const [profile, setProfile] = useSetting<string>("profile", "");
  const [modelId, saveModel] = useSetting<CoachModel>("coachModel", coachModels[0].id);
  const model = selectedCoachModel(modelId);
  const [fastModels, saveFastModels] = useSetting<CoachModel[]>("coachFastModels", []);
  const fast = fastModels.includes(model.id);
  function toggleFast(enabled: boolean) {
    try {
      saveFastModels(enabled ? [...fastModels, model.id] : fastModels.filter(id => id !== model.id));
    } catch {
      Alert.alert("Could not save Fast mode", "Please try again.");
    }
  }
  const [pickingModel, showModels] = useState(false);
  function chooseModel(id: CoachModel) {
    try {
      saveModel(id);
    } catch {
      Alert.alert("Could not save your Coach model", "Please try again.");
    }
  }
  const [autoNotes, saveAutoNotes] = useSetting<CoachNotes>("coachContext", {});
  const [memories, updateNotes] = useSetting<string[]>("coachMemories", []);
  const [note, setNote] = useState<string>();
  const [composerKey, resetComposer] = useState(0);
  const [progress] = useState(() => durableState<CoachProgress | undefined>(() => undefined, () => {}));
  const draftMedia = useRef<Media>({});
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
            const current = conversation.get();
            history(freshChat(current));
            running.current?.controller.abort();
            current.forEach(forgetMedia);
            forgetMedia(draftMedia.current);
            draftMedia.current = {};
            resetComposer(k => k + 1);
            blockStorage(undefined);
            setSuggestion(undefined);
            setReview(undefined);
            setSelectedMessage(undefined);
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
  const offline = useNetworkState().isConnected === false;
  const lookup = React.useMemo<LookupCache>(() => ({}), [signedIn, composerKey]);
  // A new conversation or authentication session never references the old
  // compression dictionary. Progress only re-renders the delivery indicator.
  const link = React.useMemo<CoachLink>(() => ({
    digest: async text => (await digestStringAsync(CryptoDigestAlgorithm.SHA256, text)).slice(0, 32),
    progress: progress.commit,
    // Only the server's public vocabulary version survives an app restart.
    supported: read<string>("coachDictionary", "") || undefined,
    remember: value => write("coachDictionary", value ?? ""),
  }), [signedIn, composerKey, progress]);
  // A receipt means Kestrel can replay this turn. Stop waiting on a dead
  // radio now. The outbox will rejoin it when Android reconnects.
  React.useEffect(() => {
    if (offline) link.disconnect?.();
  }, [offline, link]);
  React.useEffect(() => {
    Secure.deleteItemAsync("openai").catch(() =>
      Alert.alert(
        "Could not remove the old OpenAI key. Restart Setlist to retry.",
      ),
    );
  }, []);
  const [conversation] = useState(() =>
    durableState(loadConversation, (m) => write("chat", m)),
  );
  const messages = React.useSyncExternalStore(
    conversation.subscribe,
    conversation.get,
  );
  const running = useRef<{ id: string; controller: AbortController } | null>(
    null,
  );
  const [storageBlocked, blockStorage] = useState<string>();
  // Keep the draft across tab switches, in memory only. Outside the composer
  // only the starter prompts and plan actions care whether it is empty.
  const [question] = useState(() => durableState(() => "", () => {}));
  const ask = question.commit;
  const showPrompts = !messages.length || messages.some((m) => m.plan);
  const hasQuestion = React.useSyncExternalStore(
    question.subscribe,
    () => showPrompts && !!question.get(),
  );
  const [editIndex, setEditIndex] = useState<number>();
  const [selectedMessage, setSelectedMessage] = useState<number>();
  const input = useRef<React.ComponentRef<typeof NativeInput>>(null);
  const [busy, wait] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const log = useRef<FlatList<Row>>(null);
  const openingChat = useRef(false);
  function top() {
    log.current?.scrollToOffset({ offset: 0, animated: false });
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
  const shortcuts = React.useMemo(
    () => quickQuestions(messages, active, offline), [messages, active, offline],
  );
  const [floatingEnabled, setFloatingEnabled] = useState(() =>
    read<boolean>("floatingTimer", false),
  );
  const floatingTimer = useFloatingTimer(
    active?.plan,
    active?.session,
    setFloatingEnabled,
  );
  const motionTelemetry = useMotionTelemetry(active?.plan, active?.session);
  const permissions = useAppPermissions(floatingEnabled);
  const [nudgeDismissed, dismissNudge] = useState(false);
  const permissionBanner = (
    <PermissionNudge
      permissions={permissions}
      dismissed={nudgeDismissed}
      dismiss={() => dismissNudge(true)}
    />
  );
  const [preview, showPlan] = useState<Plan>();
  const identifiedPreview = React.useMemo(
    () => preview && identify(preview),
    [preview],
  );
  const proposal = messages.findLast(
    (m) => m.plan && !m.archived && !m.session,
  )?.plan;
  const [addition, setAddition] = useState<{ plan: Plan; label: string }>();
  const targetPlan = active ? active.plan : proposal;
  const canAppend = targetPlan && targetPlan.steps.length < 12 && !active?.session?.review &&
    !messages.some(m => m.pending) && editIndex === undefined && !busy;
  function startWorkout(
    plan: Plan,
    index = 0,
    existing = messages.findIndex((m) => m.plan === preview),
  ) {
    const session = {
      date: today(),
      current: plan.steps[index].id!,
      sets: {},
      done: [],
    };
    if (existing >= 0)
      history(
        messages.map((m, i) =>
          i === existing ? { ...m, plan, session, archived: false } : m,
        ),
      );
    else
      history([
        ...messages,
        {
          role: "assistant",
          at: Date.now(),
          content: "Manually created workout",
          plan,
          session,
        },
      ]);
    showPlan(undefined);
    go("Train");
    top();
  }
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
        session.timer ? session.timer.intervals : prev.timer?.intervals,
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
    go(entries.length ? "Log" : "Train");
    top();
  }
  function close(saved: boolean) {
    if (draft?.chat)
      history([
        ...messages,
        {
          role: "assistant",
          at: Date.now(),
          content: saved ? "Saved after review." : "Draft discarded.",
        },
      ]);
    setDraft(undefined);
    if (draft?.chat) requestAnimationFrame(() => scroll.current?.scrollToEnd());
    else top();
  }
  useBackHandler(() => {
    if (draft) {
      close(false);
      return true;
    }
    if (tab === "Coach" && editIndex !== undefined) {
      setEditIndex(undefined);
      return true;
    }
    if (tab !== "Train") {
      go("Train");
      top();
      return true;
    }
    return false;
  });
  const [ending, setEnding] = useState<Message>();
  function confirmEnd(choice: "review" | "discard" | "delete") {
    if (!ending) return;
    setEnding(undefined);
    const current = conversation.get();
    if (!current.includes(ending)) return Alert.alert("Workout changed. Ask again.");
    try {
      history(endWorkout(current, ending, choice, Date.now()));
    } catch {
      return Alert.alert("Could not save workout changes.");
    }
    syncAlert("session-rest", "Rest");
    syncAlert("session-clock", "Workout", undefined, ending.session?.timer?.intervals);
    if (choice === "review") {
      go("Train");
      top();
    } else requestAnimationFrame(() => scroll.current?.scrollToEnd());
  }

  function send(media: Media, shortcut?: string) {
    if (shortcut && (question.get() || editIndex !== undefined)) return false;
    const content = shortcut || question.get().trim() || (media.photo ? "What can you tell me about this photo?" : "");
    if (!content) return false;
    if (active && workoutRequest(content)) {
      try {
        history([...conversation.get(), { role: "user", at: Date.now(), content }]);
      } catch {
        Alert.alert("Could not save your message"); return false;
      }
      ask("");
      setEditIndex(undefined);
      setEnding(active);
      return true;
    }
    const id = randomUUID();
    const current = conversation.get();
    const local = !media.photo && editIndex === undefined && localCoach(current, content);
    // A one-tap answer must never silently become a paid question if the
    // workout changed between rendering the button and tapping it.
    if (shortcut && !local) return false;
    const message: Message = { role: "user", at: Date.now(), content, ...media };
    try {
      history(local ? [...current, message, { ...local, at: message.at }] : [
        ...current,
        { ...message, pending: { id, editIndex, model: model.id, fast, state: "queued" } },
      ]);
    } catch {
      recordCoach(id, { stage: "save_failed", reason: "storage" });
      Alert.alert(
        "Could not save your message",
        "Your message is still in the composer.",
      );
      return false;
    }
    ask("");
    setEditIndex(undefined);
    recordCoach(id, { stage: local ? "local" : "queued" });
    requestAnimationFrame(() => scroll.current?.scrollToEnd());
    return true;
  }

  function changeDelivery(id: string, next?: Delivery) {
    const current = conversation.get();
    const item = current.find((m) => m.pending?.id === id);
    if (!item) return false;
    try {
      history(
        next
          ? current.map((m) => (m === item ? { ...m, pending: next } : m))
          : current.filter((m) => m !== item),
      );
      if (storageBlocked === id) blockStorage(undefined);
      return true;
    } catch {
      recordCoach(id, { stage: "save_failed", reason: "storage" });
      blockStorage(id);
      Alert.alert(
        "Could not save delivery status",
        "Check storage space and try again.",
      );
      return false;
    }
  }
  function editUnsent(p: Delivery) {
    const message = conversation.get().find(m => m.pending?.id === p.id);
    if (!message || message.pending?.state !== "failed") return;
    if (question.get() || draftMedia.current.photo || draftMedia.current.audio || editIndex !== undefined) {
      Alert.alert("Finish your draft first", "Send or clear the current draft before editing this message.");
      return;
    }
    if (!changeDelivery(p.id)) return;
    draftMedia.current = { photo: message.photo, audio: message.audio };
    ask(message.content);
    setEditIndex(p.editIndex);
    resetComposer(k => k + 1);
    requestAnimationFrame(() => input.current?.focus());
  }
  function removeUnsent(p: Delivery) {
    const message = conversation.get().find(m => m.pending?.id === p.id);
    if (!message || running.current?.id === p.id || !changeDelivery(p.id)) return;
    forgetMedia(message);
    recordCoach(p.id, { stage: "cancel" });
  }
  const queued = messages.find((m) => m.pending?.state === "queued")?.pending;
  const inChat = tab === "Coach" && !draft;
  const [typing, setTyping] = useState(false);
  const pinned = useRef(true);
  React.useEffect(() => {
    if (!inChat) return;
    const show = Keyboard.addListener("keyboardDidShow", () => {
      if (!input.current?.isFocused()) return;
      setTyping(true);
      requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
      setTyping(false);
    };
  }, [inChat]);
  const viewingChat = useRef(inChat);
  React.useLayoutEffect(() => {
    viewingChat.current = inChat;
  }, [inChat]);
  const [suggestion, setSuggestion] = useState<string>();
  const [review, setReview] = useState<Entry>();
  React.useEffect(() => {
    if (!inChat) return;
    if (suggestion && note === undefined) {
      setNote(suggestion);
      setSuggestion(undefined);
    } else if (review) {
      edit({ data: review, chat: true });
      setReview(undefined);
    }
  }, [inChat, review, suggestion, note]);
  React.useEffect(() => {
    if (!inChat || review || !queued || !signedIn || offline || busy || storageBlocked)
      return;
    const delay = Math.min(2147483647, Math.max(0, (queued.dueAt ?? 0) - Date.now()));
    return schedule(delay, () => {
      if (running.current || conversation.get() !== messages) return;
      const token = accessToken();
      if (!token) return;
      const { id } = queued;
      // A ticking timer or midnight must not give an automatic retry a
      // different request body. Actual edits still change the turn key.
      const attempt = { ...queued, contextAt: queued.contextAt ?? Date.now() };
      if (!changeDelivery(id, { ...attempt, state: "sending" })) return;
      if (queued.retries) recordCoach(id, { stage: "retry" });
      let snapshot = conversation.get();
      const { context, editIndex } = coachBatch(snapshot);
      let recent;
      try {
        recent = recentJournal();
      } catch {
        recordCoach(id, { stage: "failed", reason: "storage" });
        changeDelivery(id, {
          ...attempt,
          state: "failed",
          error: "Could not read the training log. Try again.",
        });
        return;
      }
      const controller = new AbortController();
      running.current = { id, controller };
      progress.commit(undefined);
      wait(true);
      const start = Date.now();
      let reason: Diagnostic["reason"] = "unknown";
      function record(event: Diagnostic) {
        if (controller.signal.aborted) return;
        if (event.stage === "response" && event.status)
          reason = event.status === 200 ? "invalid_reply" : "http";
        if (event.stage === "invalid") reason = event.reason;
        recordCoach(id, { ...event, elapsedMs: Date.now() - start });
      }
      record({ stage: "attempt" });
      const selected = context.at(-1)!;
      const timeout = selected.photo ? 210000 : 90000;
      let description = queued.photoDescription;
      let status = 0;
      let retryAfter: string | null = null;
      let notes = autoNotes;
      let firstDraft: Awaited<ReturnType<typeof coach>> | undefined;
      requestReply(
        async (signal) => {
          const request: typeof fetch = async (url, init) => {
            reason = "network";
            const response = await fetch(url, { ...init, signal: init?.signal ?? signal });
            status = response.status;
            reason = response.ok ? "invalid_reply" : "http";
            retryAfter = response.headers.get("Retry-After");
            return response;
          };
          if (selected.photo) {
            reason = "unknown";
            if (!description) {
              progress.commit({ phase: "photo" });
              description = await describePhoto(token, await readPhoto(selected.photo), request, record);
              progress.commit(undefined);
              if (signal.aborted) throw Error("Photo request interrupted.");
              // Save the paid photo result before asking for the workout. Replace
              // only this row in the snapshot so concurrent workout edits still fail.
              reason = "storage";
              if (!changeDelivery(id, { ...attempt, state: "sending", photoDescription: description }))
                throw Error("Could not save photo observations.");
              const saved = conversation.get().find(m => m.pending?.id === id)!;
              snapshot = snapshot.map(m => m === selected ? saved : m);
            }
            context[context.length - 1] = { ...selected, photoDescription: description };
          }
          const prepared = await prepareCoach(token, context, list, autoNotes, request, {
            recent, signal, record, cache: lookup,
          });
          if (signal.aborted) throw Error("Cancelled");
          notes = prepared.notes;
          return coach(
            token,
            context,
            recent,
            profile,
            request,
            editIndex,
            memories,
            record,
            (draft) => { firstDraft = draft; },
            notes,
            prepared.history,
            link,
          );
        },
        timeout,
        controller.signal,
      )
        .catch((error) => {
          // A slow quality review must not make us replay the paid first turn.
          if (firstDraft && error?._tag === "TimeoutError") return firstDraft;
          throw error;
        })
        .then((reply) => {
          if (controller.signal.aborted) return;
          reason = "changed";
          const { updated, messages: result } = completeBatch(
            snapshot,
            conversation.get(),
            { ...reply, at: Date.now() },
            description,
          );
          const resetRest =
            updated && updated.current !== active?.session?.current;
          if (resetRest) updated.rest = undefined;
          reason = "storage";
          history(result);
          lookup.last = undefined;
          if (JSON.stringify(notes) !== JSON.stringify(autoNotes) &&
              JSON.stringify(read("coachContext", {})) === JSON.stringify(autoNotes))
            saveAutoNotes(notes);
          if (reply.treadmillEdit && updated?.timer && updated.timer !== active?.session?.timer) {
            syncAlert("session-clock", updated.timer.label, updated.timer.until,
              updated.timer.intervals);
          }
          if (reply.manageWorkout && active) setEnding(active);
          record({ stage: "saved" });
          if (resetRest) syncAlert("session-rest", "Rest");
          if (reply.proposedMemory) setSuggestion(reply.proposedMemory);
          if (reply.draft) setReview(reply.draft);
          else if (viewingChat.current && pinned.current)
            requestAnimationFrame(() => scroll.current?.scrollToEnd());
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          if (error instanceof CoachStreamError) {
            status = error.status;
            reason = status ? "http" : "network";
          }
          if (error?._tag === "TimeoutError")
            reason = "timeout";
          record({ stage: "failed", reason });
          if (reason === "network" || reason === "timeout" ||
              (reason === "http" && retryableStatus(status))) {
            const next = backoff({ ...attempt, photoDescription: description }, Date.now(), retryAfter);
            if (next) {
              changeDelivery(id, next);
              return;
            }
          }
          if (reason === "http" && status === 401) {
            changeDelivery(id, { ...attempt, state: "queued", photoDescription: description });
            return;
          }
          const errorText =
            reason === "storage"
              ? "Could not save the reply. Check phone storage."
              : reason === "timeout"
                ? "Coach took too long to reply."
                : reason === "network"
                  ? "Connection lost. Check your network."
                  : coachErrorMessage(error);
          changeDelivery(id, { ...attempt, state: "failed", error: errorText, photoDescription: description });
          if (viewingChat.current && pinned.current)
            requestAnimationFrame(() => scroll.current?.scrollToEnd());
        })
        .finally(() => {
          running.current = null;
          progress.commit(undefined);
          wait(false);
        });
    });
  }, [
    inChat,
    review,
    queued,
    signedIn,
    offline,
    busy,
    messages,
    profile,
    memories,
    autoNotes,
    storageBlocked,
    progress,
    lookup,
    link,
  ]);
  return (
    <>
      <Sheet
        visible={!!ending}
        close={() => setEnding(undefined)}
        title={`End ${ending?.plan?.title}?`}
      >
        <Text style={s.text}>
          Review completed work before saving, or discard progress without
          logging it. Deleting also removes the plan from chat.
        </Text>
        <Button label="Stop and review" onPress={() => confirmEnd("review")} />
        <Button
          label="Discard progress, keep plan"
          tone="danger"
          onPress={() => confirmEnd("discard")}
        />
        <Button
          label="Delete workout and plan"
          tone="danger"
          onPress={() => confirmEnd("delete")}
        />
        <Button label="Keep workout" onPress={() => setEnding(undefined)} />
      </Sheet>
      <Sheet
        visible={confirmClear}
        close={dismissClear}
        title="Clear Coach diagnostics?"
      >
        <Text style={s.sub}>Your chat and workouts will stay.</Text>
        <View style={s.row}>
          <Button fill label="Cancel" onPress={dismissClear} />
          <Button
            fill
            label="Clear"
            tone="danger"
            onPress={() => {
              dismissClear();
              try {
                write("coachEvents", []);
              } catch {
                Alert.alert("Could not clear diagnostics");
              }
            }}
          />
        </View>
      </Sheet>
      <Screen>
        {note !== undefined && (
          <PageModal keyboard close={() => setNote(undefined)}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.page}
            >
              <View style={s.toolbar}>
                <Text accessibilityRole="header" style={s.title}>
                  Memory
                </Text>
                <Button
                  tone="plain"
                  label="Close"
                  onPress={() => setNote(undefined)}
                />
              </View>
              <Text style={s.sub}>
                Coach updates goals and preferences across chats. Notes stay on
                this phone and are sent with Coach messages. Workout history is
                looked up separately.
              </Text>
              {Object.entries(autoNotes).map(([topic, value]) => (
                <View key={topic} style={s.block}>
                  <Text accessibilityRole="header" style={s.h}>
                    {topic}
                  </Text>
                  <Text style={s.text}>{value}</Text>
                  <Button
                    label="Forget"
                    tone="danger"
                    onPress={() => {
                      const next = { ...autoNotes };
                      delete next[topic as keyof CoachNotes];
                      saveAutoNotes(next);
                    }}
                  />
                </View>
              ))}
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
              <Text accessibilityRole="header" style={s.h}>
                Saved notes · {memories.length}/20
              </Text>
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
          </PageModal>
        )}
        {addition && (
          <PageModal keyboard close={() => setAddition(undefined)}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[s.page, { paddingTop: space.page }]}
            >
              <Text style={s.sub}>
                {addition.plan.title} · Keep all existing exercises
              </Text>
              <ExerciseForm
                initialLabel={addition.label}
                completed={0}
                cancel={() => setAddition(undefined)}
                save={(step) => {
                  if (!canAppend || targetPlan !== addition.plan) {
                    setAddition(undefined);
                    Alert.alert(
                      "Workout changed",
                      "Open the exercise again to add it.",
                    );
                    return;
                  }
                  const plan = {
                    ...targetPlan,
                    steps: [...targetPlan.steps, step],
                  };
                  try {
                    history(
                      messages.map((m) =>
                        m.plan === targetPlan ? { ...m, plan } : m,
                      ),
                    );
                    setAddition(undefined);
                    Alert.alert("Added to " + plan.title, step.label);
                  } catch {
                    Alert.alert("Could not save exercise", "Please try again.");
                  }
                }}
              />
            </ScrollView>
          </PageModal>
        )}
        {identifiedPreview && (
          <PlanEditor
            plan={identifiedPreview}
            close={() => showPlan(undefined)}
            save={startWorkout}
          />
        )}
        <StatusBar barStyle="dark-content" />
        <Sheet
          visible={pickingModel}
          close={() => showModels(false)}
          title="Coach model"
        >
          <Text style={[s.sub, { marginBottom: space.md }]}>
            Saved on this device. Changes apply to new messages only.
          </Text>
          {coachModels.map((option) => {
            const selected = model.id === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityLabel={option.version + " " + option.name}
                accessibilityState={{ checked: selected }}
                onPress={() => chooseModel(option.id)}
                style={{
                  backgroundColor: selected ? ice : "transparent",
                  borderRadius: radius.medium,
                }}
              >
                <View style={[s.row, { padding: 14 }]}>
                  <Text style={[s.h, { flex: 1 }]}>{option.name}</Text>
                  <Text style={s.sub}>{option.version}</Text>
                  <Ionicons
                    name={selected ? "checkmark-circle" : "ellipse-outline"}
                    size={24}
                    color={selected ? blue : muted}
                  />
                </View>
              </Pressable>
            );
          })}
          <View style={[s.row, { paddingHorizontal: space.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.text}>Fast mode for {model.name}</Text>
              <Text style={s.sub}>Faster replies cost more.</Text>
            </View>
            <Switch
              accessibilityLabel={"Fast mode for " + model.name}
              value={fast}
              onValueChange={toggleFast}
              trackColor={{ true: blue }}
            />
          </View>
          <Button label="Done" onPress={() => showModels(false)} />
        </Sheet>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {inChat ? (
            <CoachHeader
              model={model.name}
              pickModel={() => showModels(true)}
              plan={active?.plan}
              session={active?.session}
              busy={busy}
              memory={() => setNote("")}
              newChat={newChat}
              resume={() => {
                go("Train");
                top();
              }}
            />
          ) : null}
          {showingLog ? (
            <Log
              ref={log}
              rows={rows}
              edit={edit}
              add={(data) => edit({ data })}
              remove={(id) => {
                remove(id);
                refresh();
              }}
            />
          ) : !draft && tab === "Train" ? (
            active ? (
              <Workout
                scroll={scroll}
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
                banner={permissionBanner}
                recording={motionTelemetry.recording}
              />
            ) : (
              <Tracker
                scroll={scroll}
                build={() =>
                  showPlan({
                    title: "My workout",
                    date: today(),
                    steps: [],
                  })
                }
                proposal={proposal}
                preview={() => proposal && showPlan(proposal)}
                startProposal={() => proposal && startWorkout(identify(proposal))}
                edit={(data, active) => edit({ data, active })}
                banner={permissionBanner}
              />
            )
          ) : (
            <ScrollView
              ref={scroll}
              onScroll={
                inChat
                  ? ({ nativeEvent: e }) => {
                      pinned.current =
                        e.contentOffset.y + e.layoutMeasurement.height >=
                        e.contentSize.height - 48;
                    }
                  : undefined
              }
              scrollEventThrottle={100}
              onContentSizeChange={() => {
                if (!openingChat.current && !(inChat && busy && pinned.current))
                  return;
                openingChat.current = false;
                scroll.current?.scrollToEnd({ animated: false });
              }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={
                inChat
                  ? {
                      paddingHorizontal: space.md,
                      paddingBottom: space.sm,
                      gap: space.sm,
                    }
                  : s.page
              }
            >
              {draft ? (
                <Editor
                  initial={draft.data}
                  cancel={() => close(false)}
                  done={(data) => {
                    save(data, draft.id);
                    if (draft.active) clearTracker();
                    close(true);
                    go("Log");
                  }}
                />
              ) : tab === "Coach" ? (
                <>
                  <ChatIntro
                    empty={!messages.length && !hasQuestion}
                    choose={(text) => {
                      ask(text);
                      input.current?.focus();
                    }}
                  />
                  {messages.map((m, i) =>
                    m.plan ? (
                      <PlanCard
                        key={i}
                        plan={m.plan}
                        manual={() => showPlan(m.plan)}
                        archived={m.archived}
                        loads={m.session?.loads}
                        reply={m.content}
                        at={m.at}
                        showTime={selectedMessage === i}
                        onToggleTime={() =>
                          setSelectedMessage((prev) =>
                            prev === i ? undefined : i,
                          )
                        }
                        disabled={busy}
                        canBreakDown={!hasQuestion}
                        edit={(item) => {
                          setEditIndex(i);
                          if (item)
                            ask(
                              `Break down ${item} into timed intervals. Keep the same total duration.`,
                            );
                          input.current?.focus();
                        }}
                        historyOnly={live >= 0 && live !== i}
                        live={live === i}
                        track={(index = 0) => {
                          if (!m.session)
                            return startWorkout(identify(m.plan!), index, i);
                          const v = m.session;
                          const current = m.plan!.steps[index].id!;
                          if (v.done.includes(current))
                            return Alert.alert(
                              "This exercise is already finished.",
                            );
                          if (current !== v.current) {
                            const pace = v.pace?.[v.current];
                            if (
                              v.timer ||
                              (v.rest && timerLeft(v.rest)) ||
                              pace?.started != null ||
                              pace?.parts?.length
                            )
                              return Alert.alert(
                                "Finish the current set, rest or timer before switching.",
                              );
                            change({
                              ...sessionEvent(v, { type: "leave" }),
                              current,
                              review: false,
                            });
                          } else if (v.review) change({ ...v, review: false });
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
                      <React.Fragment key={i}>
                        <View
                          style={{
                            backgroundColor:
                              m.role === "user" ? ice : "transparent",
                            borderRadius: radius.medium,
                            borderBottomRightRadius: 4,
                            paddingHorizontal: m.role === "user" ? 13 : 4,
                            paddingVertical: m.role === "user" ? 9 : 5,
                            alignSelf:
                              m.role === "user" ? "flex-end" : "flex-start",
                            width:
                              m.role === "assistant"
                                ? "100%"
                                : m.audio?.length
                                  ? "92%"
                                  : undefined,
                            maxWidth: m.role === "user" ? "92%" : "100%",
                          }}
                        >
                          {m.role === "user" ? (
                            <Attachments
                              media={m}
                              content={m.content}
                              onToggleTime={() =>
                                setSelectedMessage(
                                  selectedMessage === i ? undefined : i,
                                )
                              }
                            />
                          ) : (
                            <>
                              <Text
                                selectable
                                onPress={() =>
                                  setSelectedMessage(
                                    selectedMessage === i ? undefined : i,
                                  )
                                }
                                style={[
                                  s.text,
                                  { fontSize: size.secondary, lineHeight: 21 },
                                ]}
                              >
                                {m.content}
                              </Text>
                              <MachinePreviews
                                text={m.content}
                                browse={m.cardUnavailable}
                                choose={(name) => {
                                  const draft = question.get().trimEnd();
                                  ask(
                                    draft
                                      ? draft + " " + name
                                      : "I mean " + name + ".",
                                  );
                                  input.current?.focus();
                                }}
                                add={
                                  canAppend
                                    ? (label) =>
                                        setAddition({ plan: targetPlan, label })
                                    : undefined
                                }
                              />
                            </>
                          )}
                          {selectedMessage === i && m.at !== undefined && (
                            <Text style={s.sub}>{formatMessageTime(m.at)}</Text>
                          )}
                          {m.cardUnavailable && (
                            <Text style={[s.sub, { marginTop: 6 }]}>
                              Coach couldn’t load the card. No changes were
                              applied.
                            </Text>
                          )}
                        </View>
                        {m.pending && (
                          <DeliveryStatus
                            delivery={m.pending}
                            progress={progress}
                            offline={offline}
                            signedIn={signedIn}
                            blocked={storageBlocked === m.pending.id}
                            edit={editUnsent}
                            remove={removeUnsent}
                          />
                        )}
                      </React.Fragment>
                    ),
                  )}
                </>
              ) : (
                <>
                  <PageTitle>Settings</PageTitle>
                  <Group title="Coach settings">
                    <Button
                      row
                      icon="chatbubble-ellipses-outline"
                      label={
                        "Coach model · " +
                        model.version +
                        " " +
                        model.name +
                        (fast ? " · Fast" : "")
                      }
                      onPress={() => showModels(true)}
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
                    <Text style={s.meta}>
                      {signedIn
                        ? "Signed in to Kestrel until you sign out or revoke access."
                        : "Sign in to Kestrel to use Coach. Training works offline."}
                    </Text>
                    <View style={s.row}>
                      <Button
                        fill
                        compact
                        tone={signedIn ? "soft" : "primary"}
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
                        fill
                        compact
                        label="Clear conversation"
                        tone="danger"
                        disabled={busy}
                        onPress={newChat}
                      />
                    </View>
                  </Group>
                  <Group title="Permissions & alerts">
                    <PermissionSettings permissions={permissions} />
                    {floatingTimer && <View style={s.divider} />}
                    {floatingTimer}
                  </Group>
                  {motionTelemetry.settingsNode}
                  <Group title="Workout history">
                    <Text style={s.meta}>
                      Imports merge by ID and keep existing entries. Exports
                      include your profile.
                    </Text>
                    <View style={s.row}>
                      <Button
                        fill
                        compact
                        icon="download-outline"
                        label="Import JSON"
                        onPress={async () => {
                          try {
                            const n = await restore();
                            if (n != null) {
                              refresh();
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
                        fill
                        compact
                        icon="share-outline"
                        label="Export JSON"
                        onPress={() =>
                          share().catch(() => Alert.alert("Export failed"))
                        }
                      />
                    </View>
                  </Group>
                  <Group title="Coach diagnostics">
                    <Text style={s.meta}>
                      Last 300 delivery events on this phone. Messages, workouts
                      and credentials are excluded.
                    </Text>
                    <View style={s.row}>
                      <Button
                        fill
                        compact
                        icon="share-outline"
                        label="Export diagnostics"
                        onPress={() => {
                          if (!coachEvents().length)
                            return Alert.alert("No delivery events yet");
                          shareCoachEvents().catch(() =>
                            Alert.alert("Could not export diagnostics"),
                          );
                        }}
                      />
                      <Button
                        fill
                        compact
                        tone="danger"
                        icon="trash-outline"
                        label="Clear diagnostics"
                        onPress={() => setConfirmClear(true)}
                      />
                    </View>
                  </Group>
                </>
              )}
            </ScrollView>
          )}
          {!draft && tab === "Coach" && (
            <Composer
              key={composerKey}
              input={input}
              draft={question}
              draftMedia={draftMedia}
              send={send}
              shortcuts={shortcuts}
              offline={offline}
              editing={
                editIndex === undefined
                  ? undefined
                  : messages[editIndex]?.plan?.title
              }
              cancelEdit={() => setEditIndex(undefined)}
            />
          )}
          {!draft && !(inChat && typing) && (
            <TabBar
              tabs={tabs}
              current={tab}
              badges={{ Settings: permissions.missingCount > 0 }}
              icons={{
                Train: ["barbell-outline", "barbell"],
                Log: ["journal-outline", "journal"],
                Coach: ["chatbubbles-outline", "chatbubbles"],
                Settings: ["settings-outline", "settings"],
              }}
              select={(t) => {
                openingChat.current = t === "Coach" && tab !== t;
                go(t);
                if (t !== "Coach") top();
                else if (tab === t)
                  scroll.current?.scrollToEnd({ animated: false });
              }}
            />
          )}
        </KeyboardAvoidingView>
      </Screen>
    </>
  );
}
