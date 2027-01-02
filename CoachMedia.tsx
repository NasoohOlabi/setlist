import React, { memo, useEffect, useRef, useState } from "react";
import { Alert, AppState, Image, Text, View } from "react-native";
import { File, Paths } from "expo-file-system";
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import {
  ExpoSpeechRecognitionModule as speech,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { randomUUID } from "expo-crypto";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import Ionicons from "@expo/vector-icons/Ionicons";
import { IconButton, Progress, Pressable, s, blue, muted, color, size, radius, space } from "./ui";
import { openAlertSettings } from "./alerts";
import { clock } from "./pace.ts";
import { read, write } from "./store";
import type { Message } from "./training";

export type Media = Pick<Message, "photo" | "audio">;

async function copyImage(uri: string) {
  const size = await Image.getSize(uri);
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(size.width, size.height) > 1800)
    context.resize(
      size.width > size.height ? { width: 1800 } : { height: 1800 },
    );
  const image = await context.renderAsync();
  const jpg = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.88,
  });
  const photo = "chat-" + randomUUID() + ".jpg";
  new File(jpg.uri).move(new File(Paths.cache, photo));
  return photo;
}

function cached(name?: string) {
  if (!name || !/^chat-[a-f0-9-]+\.(jpg|wav)$/.test(name)) return;
  const file = new File(Paths.cache, name);
  return file.exists ? file : undefined;
}

export function forgetMedia({ photo, audio }: Media) {
  for (const name of [photo, ...(audio ?? [])]) {
    try {
      cached(name)?.delete();
    } catch {
      /* Android can evict cache files at any time. */
    }
  }
}

// At 500 B/s the gateway's two-minute upload window holds about 58 KiB,
// including headers and JSON. Keep the original in cache. Large, detailed
// photos may need several passes. Always resample from the original and
// cap the trade-off so the user can still check machine labels.
async function uploadPhoto(file: File) {
  const budget = 48 * 1024;
  if (file.size <= budget) return file.base64();
  let best = file;
  const copies: File[] = [];
  try {
    const { width, height } = await Image.getSize(file.uri);
    let edge = Math.min(1440, Math.round(1600 * Math.sqrt(budget / file.size)));
    for (const [minimum, quality] of [[1024, 0.72], [720, 0.6], [576, 0.46], [576, 0.24]]) {
      edge = Math.min(Math.max(width, height), Math.max(minimum, edge));
      const context = ImageManipulator.manipulate(file.uri);
      if (Math.max(width, height) > edge)
        context.resize(width > height ? { width: edge } : { height: edge });
      const image = await context.renderAsync();
      const jpg = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
      const copy = new File(jpg.uri);
      copies.push(copy);
      if (copy.size && copy.size < best.size) best = copy;
      if (best.size <= budget) break;
      edge = Math.round(edge * Math.sqrt(budget / best.size));
    }
  } catch {
    // Retain the smallest successful copy if a later conversion fails.
  }
  try {
    return await best.base64();
  } catch {
    if (best === file) throw Error("Photo unavailable.");
    return await file.base64();
  } finally {
    for (const copy of copies) {
      try { copy.delete(); } catch { /* Android may evict temporary files. */ }
    }
  }
}

export async function readPhoto(name: string) {
  try {
    const file = cached(name);
    if (file) return "data:image/jpeg;base64," + (await uploadPhoto(file));
  } catch {
    /* Android may evict the file while reading. */
  }
  throw Error("Photo unavailable. Attach it again.");
}

// Mount a native player only for the selected clip, even in a long chat.
const Playback = React.createContext<[string, (uri: string) => void]>(["", () => {}]);

export function VoiceProvider({ children }: React.PropsWithChildren) {
  const selection = useState("");
  return <Playback.Provider value={selection}>{children}</Playback.Provider>;
}

function PlayerRow({
  playing = false,
  elapsed = 0,
  duration,
  press,
}: {
  playing?: boolean;
  elapsed?: number;
  duration: number;
  press: () => void;
}) {
  const time = clock(Math.ceil(duration));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        playing ? "Pause voice message" : "Play voice message"
      }
      accessibilityValue={{ text: clock(Math.floor(elapsed)) + " of " + time }}
      onPress={press}
      style={[s.row, { minHeight: 48, flex: 1, gap: space.sm }]}
    >
      <View
        style={{
          backgroundColor: blue,
          padding: space.sm,
          borderRadius: radius.medium,
        }}
      >
        <Ionicons
          name={playing ? "pause" : "play"}
          color={color.surface}
          size={18}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Progress value={duration ? elapsed / duration : 0} />
      </View>
      <Text
        style={{
          color: muted,
          fontSize: size.caption,
          fontVariant: ["tabular-nums"],
        }}
      >
        {elapsed > 0 ? clock(Math.floor(elapsed)) + " / " : ""}
        {time}
      </Text>
    </Pressable>
  );
}

function ActiveClip({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const [, select] = React.useContext(Playback);
  useEffect(() => {
    player.play();
  }, [player]);
  useEffect(() => {
    if (
      status.didJustFinish ||
      status.playbackState === "ended" ||
      status.error
    )
      select("");
    if (status.error)
      Alert.alert("Audio unavailable", "You can still read the transcript.");
  }, [status.didJustFinish, status.playbackState, status.error, select]);
  return (
    <PlayerRow
      playing={status.playing}
      elapsed={status.currentTime}
      duration={status.duration}
      press={() => (status.playing ? player.pause() : player.play())}
    />
  );
}

function Clip({ file }: { file: File }) {
  const [active, select] = React.useContext(Playback);
  // Android speech recognition writes mono PCM16 WAV at 16 kHz.
  return active === file.uri ? (
    <ActiveClip uri={file.uri} />
  ) : (
    <PlayerRow
      duration={Math.max(0, file.size - 44) / 32000}
      press={() => select(file.uri)}
    />
  );
}

export const Attachments = memo(function Attachments({
  media,
  remove,
  content,
  onToggleTime,
}: {
  media: Media;
  content?: string;
  onToggleTime?: () => void;
  remove?: (key: keyof Media) => void;
}) {
  const [expanded, toggle] = useState(false);
  const photo = cached(media.photo);
  const clips = (media.audio ?? [])
    .map(cached)
    .filter((file): file is File => !!file);
  const fold = !!content && clips.length > 0 && content.length > 100;
  const removeButton = (key: keyof Media) =>
    remove && (
      <IconButton
        icon="close-circle"
        tone="muted"
        accessibilityLabel={"Remove " + key}
        onPress={() => remove(key)}
      />
    );
  return (
    <>
      {media.photo && (
        <View style={s.row}>
          {photo ? (
            <Image
              accessibilityLabel="Attached photo"
              source={{ uri: photo.uri }}
              style={{
                width: remove ? 64 : 180,
                height: remove ? 64 : 130,
                borderRadius: radius.small,
              }}
              resizeMode="contain"
            />
          ) : (
            <Text style={s.sub}>Photo unavailable</Text>
          )}
          {removeButton("photo")}
        </View>
      )}
      {clips.map((file, i) => (
        <View key={file.uri} style={[s.row, { gap: space.xs }]}>
          <Clip file={file} />
          {i === 0 && removeButton("audio")}
          {i === 0 && fold && (
            <IconButton
              icon={expanded ? "chevron-up" : "chevron-down"}
              accessibilityState={{ expanded }}
              accessibilityLabel={
                expanded ? "Collapse transcript" : "Show transcript"
              }
              onPress={() => toggle(!expanded)}
            />
          )}
        </View>
      ))}
      {!!content && (
        <Text
          selectable={!fold || expanded}
          numberOfLines={fold && !expanded ? 2 : undefined}
          ellipsizeMode="tail"
          onPress={fold && !expanded ? () => toggle(true) : onToggleTime}
          style={[s.text, { fontSize: size.secondary, lineHeight: 21 }]}
        >
          {content}
        </Text>
      )}
    </>
  );
});

export function useCapture(
  pending: React.RefObject<Media>,
  append: (words: string) => void,
  error: (message: string) => void,
) {
  const [, select] = React.useContext(Playback);
  const [lang, setLang] = useState(() => read("speechLanguage", ""));
  const [media, setMedia] = useState<Media>(() => pending.current);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [picking, setPicking] = useState(false);
  const session = useRef<{
    words: string;
    interim?: string;
    audio?: string;
    failure?: string;
  } | null>(null);
  const mounted = useRef(true);
  function update(next: Media) {
    pending.current = next;
    setMedia(next);
  }
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" && session.current) speech.stop();
    });
    return () => {
      mounted.current = false;
      sub.remove();
      if (session.current) speech.abort();
      select("");
    };
  }, [select]);
  useSpeechRecognitionEvent("result", (event) => {
    const current = session.current;
    if (!current) return;
    const words = event.results[0]?.transcript.trim() ?? "";
    current.interim = event.isFinal ? "" : words;
    if (event.isFinal)
      current.words = [current.words, words].filter(Boolean).join(" ");
    setPartial(
      event.isFinal
        ? current.words
        : [current.words, words].filter(Boolean).join(" "),
    );
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (!session.current) return;
    if (event.error === "language-not-supported")
      session.current.failure =
        "This speech language is unavailable on your phone.";
    if (event.error === "network")
      session.current.failure =
        "Speech recognition needs a connection. Try again online.";
    if (event.error === "audio-capture")
      session.current.failure =
        "Microphone unavailable. Close other recording apps and try again.";
  });
  useSpeechRecognitionEvent("audioend", ({ uri }) => {
    if (session.current && uri) session.current.audio = uri.split("/").pop();
  });
  useSpeechRecognitionEvent("end", () => {
    const current = session.current;
    session.current = null;
    setListening(false);
    setPartial("");
    if (!current) return;
    current.words = [current.words, current.interim].filter(Boolean).join(" ");
    if (current.audio && current.words)
      update({
        ...pending.current,
        audio: [...(pending.current.audio ?? []), current.audio],
      });
    if (current.words) append(current.words);
    else {
      if (current.audio) forgetMedia({ audio: [current.audio] });
      error(
        current.failure ??
          "No speech recognized. Check the language or type your message.",
      );
    }
  });

  async function start(lang: string) {
    select("");
    setListening(true);
    error("");
    try {
      if (!speech.isRecognitionAvailable()) throw new Error();
      const permission = await speech.requestPermissionsAsync();
      if (!mounted.current) return;
      if (!permission.granted) {
        setListening(false);
        Alert.alert(
          "Microphone permission needed",
          "Allow microphone access for Setlist in Android settings to dictate to Coach.",
          [
            { text: "Not now" },
            { text: "Open settings", onPress: () => void openAlertSettings() },
          ],
        );
        return error("Allow microphone access in Android settings to dictate.");
      }
      setLang(lang);
      try { write("speechLanguage", lang); } catch { /* Continue with this language in memory. */ }
      session.current = { words: "" };
      speech.start({
        lang,
        interimResults: true,
        addsPunctuation: true,
        continuous: true,
        recordingOptions: {
          persist: speech.supportsRecording(),
          outputFileName: "chat-" + randomUUID() + ".wav",
        },
      });
    } catch {
      session.current = null;
      setListening(false);
      error("Check that Android speech recognition is enabled.");
    }
  }

  async function pick(camera: boolean) {
    setPicking(true);
    error("");
    try {
      if (camera && !(await requestCameraPermissionsAsync()).granted) {
        Alert.alert(
          "Camera permission needed",
          "Allow camera access for Setlist in Android settings, or choose a photo from your gallery.",
          [
            { text: "Gallery", onPress: () => void pick(false) },
            { text: "Open settings", onPress: () => void openAlertSettings() },
            { text: "Cancel" },
          ],
        );
        return error(
          "Allow camera access in Android settings or choose a photo from the gallery.",
        );
      }
      const result = await (
        camera ? launchCameraAsync : launchImageLibraryAsync
      )({ mediaTypes: ["images"] });
      if (result.canceled) return;
      const source = new File(result.assets[0].uri);
      const photo = await copyImage(source.uri);
      try {
        if (source.uri.startsWith(Paths.cache.uri + "/") && source.exists)
          source.delete();
      } catch {
        /* The picker may have removed its temporary copy. */
      }
      if (mounted.current) {
        forgetMedia({ photo: pending.current.photo });
        update({ ...pending.current, photo });
      } else forgetMedia({ photo });
    } catch {
      error(
        "Couldn't attach photo. Check camera access or choose another image.",
      );
    } finally {
      setPicking(false);
    }
  }
  function language() {
    Alert.alert(
      "Dictation language",
      "Android may process audio online. Check the text before sending. Hold the microphone to switch languages.",
      [
        { text: "English", onPress: () => void start("en-US") },
        { text: "العربية", onPress: () => void start("ar-SY") },
        { text: "Cancel" },
      ],
    );
  }
  return {
    media,
    listening,
    partial,
    picking,
    sent: () => { select(""); update({}); },
    remove(key: keyof Media) {
      if (key === "audio") select("");
      forgetMedia({ [key]: media[key] });
      update({ ...media, [key]: undefined });
    },
    photo: () =>
      Alert.alert(
        "Attach a photo",
        "Sending shares this photo with OpenAI via Kestrel. Reading it uses an extra API request.",
        [
          { text: "Camera", onPress: () => void pick(true) },
          { text: "Gallery", onPress: () => void pick(false) },
          { text: "Cancel" },
        ],
      ),
    language,
    voice: () => listening ? speech.stop() : lang ? void start(lang) : language(),
  };
}
