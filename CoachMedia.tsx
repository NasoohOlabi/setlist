import React, { memo, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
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
import { blue, ice, s } from "./ui";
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

export async function readPhoto(name: string) {
  try {
    const file = cached(name);
    if (file) return "data:image/jpeg;base64," + (await file.base64());
  } catch {
    /* Android may evict the file while reading. */
  }
  throw Error("Photo unavailable. Cancel and attach it again.");
}

function Playback({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={async () => {
        if (status.playing) return player.pause();
        if (status.didJustFinish || status.currentTime >= status.duration)
          await player.seekTo(0);
        player.play();
      }}
      style={{ padding: 10, backgroundColor: ice, borderRadius: 16 }}
    >
      <Text style={{ color: blue }}>
        {status.playing ? "Pause" : "Play voice"} · {Math.ceil(status.duration)}
        s
      </Text>
    </Pressable>
  );
}

export const Attachments = memo(function Attachments({
  media,
  remove,
}: {
  media: Media;
  remove?: (key: keyof Media) => void;
}) {
  const photo = cached(media.photo);
  const audio = media.audio ?? [];
  if (!media.photo && !media.audio) return null;
  return (
    <View style={[s.row, { flexWrap: "wrap", paddingVertical: 6 }]}>
      {media.photo && !photo && <Text>Photo unavailable</Text>}
      {photo && (
        <Image
          accessibilityLabel="Attached photo"
          source={{ uri: photo.uri }}
          style={{
            width: remove ? 64 : 180,
            height: remove ? 64 : 130,
            borderRadius: 10,
          }}
          resizeMode="contain"
        />
      )}
      {remove && media.photo && (
        <Pressable onPress={() => remove("photo")}>
          <Text style={{ color: blue }}>Remove photo</Text>
        </Pressable>
      )}
      {audio.length > 0 && (
        <ScrollView
          horizontal
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 6 }}
        >
          {audio.map((name) => {
            const file = cached(name);
            return file ? (
              <Playback key={name} uri={file.uri} />
            ) : (
              <Text key={name}>Audio unavailable</Text>
            );
          })}
        </ScrollView>
      )}
      {remove && media.audio && (
        <Pressable onPress={() => remove("audio")}>
          <Text style={{ color: blue }}>
            {audio.length > 1 ? "Remove all audio" : "Remove audio"}
          </Text>
        </Pressable>
      )}
    </View>
  );
});

export function useCapture(
  append: (words: string) => void,
  error: (message: string) => void,
) {
  const [media, setMedia] = useState<Media>({});
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [picking, setPicking] = useState(false);
  const session = useRef<{
    words: string;
    audio?: string;
    failure?: string;
  } | null>(null);
  const mounted = useRef(true);
  const pending = useRef(media);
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
      forgetMedia(pending.current);
    };
  }, []);
  useSpeechRecognitionEvent("result", (event) => {
    const current = session.current;
    if (!current) return;
    const words = event.results[0]?.transcript.trim() ?? "";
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
    setListening(true);
    error("");
    try {
      if (!speech.isRecognitionAvailable()) throw new Error();
      const permission = await speech.requestPermissionsAsync();
      if (!mounted.current) return;
      if (!permission.granted) {
        setListening(false);
        return error("Allow microphone access in Android settings to dictate.");
      }
      session.current = { words: "" };
      speech.start({
        lang,
        interimResults: true,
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
  return {
    media,
    listening,
    partial,
    picking,
    sent: () => update({}),
    remove(key: keyof Media) {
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
    voice: () =>
      listening
        ? speech.stop()
        : Alert.alert(
            "Speak a message",
            "Android speech recognition may process audio online. Tap stop when finished, then check the transcript before sending.",
            [
              { text: "English", onPress: () => void start("en-US") },
              { text: "العربية", onPress: () => void start("ar-SY") },
              { text: "Cancel" },
            ],
          ),
  };
}
