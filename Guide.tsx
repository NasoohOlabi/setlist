import React, { useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, blue, ice, s } from "./ui";
import {
  cableIds,
  selectionModels,
  stackDiagrams,
  guideIds,
  guides,
  identifyGuide,
  type GuideId,
} from "./guides.ts";
import { photos } from "./photos.ts";
import { Motion, modeled } from "./Motion";

function open(url: string) {
  Linking.openURL(url).catch(() =>
    Alert.alert("Could not open link", "Check your connection or browser."),
  );
}
export function ExerciseGuide({
  label,
  guideId,
  assisted,
  browse = false,
}: {
  label: string;
  guideId?: GuideId;
  assisted?: boolean;
  browse?: boolean;
}) {
  const match = identifyGuide(label, assisted, guideId);
  const [selected, select] = useState<GuideId | "library" | null>(null);
  if (!match && !browse) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          match ? "How to: " + guides[match][0] : "Browse exercise guides"
        }
        onPress={() => select(match ?? "library")}
        style={({ pressed }) => [
          s.row,
          {
            backgroundColor: pressed ? ice : "white",
            minHeight: 46,
            borderRadius: 12,
            paddingHorizontal: 8,
            marginVertical: 3,
          },
        ]}
      >
        {match && (
          <Image
            source={photos[match][0]}
            style={{ width: 68, height: 48 }}
            resizeMode="contain"
          />
        )}
        <Text
          numberOfLines={2}
          style={{ flex: 1, fontSize: 14, fontWeight: "600", color: blue }}
        >
          {match ? guides[match][1] : "Browse exercise guides"}
        </Text>
        <Text style={{ color: blue, fontWeight: "700" }}>
          {match ? "How to" : "View"} {"\u203a"}
        </Text>
      </Pressable>
      {selected && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => select(null)}
        >
          <SafeAreaView
            style={{ flex: 1, backgroundColor: "white", paddingHorizontal: 16 }}
          >
            <View
              style={[
                s.row,
                { justifyContent: "space-between", paddingVertical: 6 },
              ]}
            >
              <Button
                label="All guides"
                disabled={selected === "library"}
                onPress={() => select("library")}
              />
              <Button label="Close" onPress={() => select(null)} />
            </View>
            {selected === "library" ? (
              <ScrollView>
                <Text style={s.h}>Exercise guides</Text>
                {guideIds.map((k) => (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    onPress={() => select(k)}
                    style={[s.row, { paddingVertical: 6 }]}
                  >
                    <Image
                      source={photos[k][0]}
                      resizeMode="contain"
                      style={{ width: 74, height: 50 }}
                    />
                    <Text style={[s.text, { flex: 1 }]}>{guides[k][0]}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Detail id={selected} />
            )}
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
function Detail({ id }: { id: GuideId }) {
  const [motion, toggle] = useState(false),
    [failed, hide] = useState(false);
  const [title, setup, cue, video] = guides[id];
  const model = selectionModels[id];
  const station = cableIds.includes(id);
  const technogym = [
    "row",
    "lat",
    "legPress",
    "chest",
    "extension",
    "legCurl",
    "shoulder",
    "pullup",
    "abs",
    "pec",
    "walk",
    "calf",
    "machineCurl",
    "triceps",
  ].includes(id);
  const watch = () => open("https://www.youtube.com/watch?v=" + video);
  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
      <Text style={s.title}>{title}</Text>
      <Text style={{ fontWeight: "700", color: blue }}>{setup}</Text>
      {model && (
        <Text style={s.sub}>
          Your gym {"\u00b7"} {model}
        </Text>
      )}
      <Text style={s.text}>{cue}</Text>
      {motion ? (
        <Motion id={id} />
      ) : (
        <View style={s.row}>
          {photos[id].map((src, i) => (
            <View key={i} style={{ flex: 1 }}>
              <Image
                source={src}
                style={{ width: "100%", height: 128 }}
                resizeMode="contain"
              />
              <Text style={[s.sub, { textAlign: "center" }]}>
                {i ? "Finish" : "Start"}
              </Text>
            </View>
          ))}
        </View>
      )}
      <Text style={s.sub}>
        {stackDiagrams.includes(id)
          ? "Set the load with the pin. Log the kg marked on the stack."
          : id === "pullup"
            ? "Movement only. See the video for the assistance pad."
            : "Example equipment. Your machine may differ."}
      </Text>
      {modeled.includes(id) && (
        <Button
          label={motion ? "Show photos" : "View in 3D"}
          onPress={() => toggle(!motion)}
        />
      )}
      {technogym && !failed && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Watch Technogym demo"
          onPress={watch}
        >
          <Image
            source={{
              uri: "https://i.ytimg.com/vi/" + video + "/mqdefault.jpg",
            }}
            onError={() => hide(true)}
            resizeMode="contain"
            style={{ width: "100%", height: 156 }}
          />
        </Pressable>
      )}
      <Button
        tone="primary"
        label={technogym ? "Technogym demo on YouTube" : "Watch on YouTube"}
        onPress={watch}
      />
      {model && (
        <Button
          label="Compare Selection models (PDF, p. 14)"
          onPress={() =>
            open(
              "https://www.innovativefit.com/pdfs/900/Brochure%20-%20Technogym%20Selection.pdf#page=14",
            )
          }
        />
      )}
      {station && (
        <>
          <Text style={s.h}>Technogym Dual Adjustable Pulley</Text>
          {!failed && (
            <Image
              source={{
                uri: "https://www.gymvault.co/uploads/products/89/567693e37e22d746-480.webp",
              }}
              onError={() => hide(true)}
              resizeMode="contain"
              style={{ width: "100%", height: 175 }}
            />
          )}
          <Button
            label="See station on Technogym"
            onPress={() =>
              open(
                "https://www.technogym.com/en-US/product/dual-adjustable-pulley-fitness_MB44.html",
              )
            }
          />
        </>
      )}
    </ScrollView>
  );
}
