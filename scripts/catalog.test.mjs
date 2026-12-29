import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { catalog, models, groups, gymModels, modelFor } from "../catalog.ts";
import { createExerciseScene, defaultAngle } from "../ExerciseScene.ts";
import { guideIds } from "../guides.ts";
import { machines, mentionedMachines } from "../equipment.ts";
import { alternatives, machineLabel, modelFromLabel, replacementOptions } from "../catalog.ts";

test("Coach pictures follow the order of local models and avoid ambiguous equipment", () => {
  const ids = text => mentionedMachines(text).map(item => item.id);
  for (const item of machines)
    assert.deepEqual(ids(item.code ?? item.name), [item.id]);
  assert.deepEqual(ids("جهاز M914 أو M946؟ M914"), ["M914", "M946"]);
  assert.deepEqual(ids("M980, M946, M914 and M950"), ["M980", "M946", "M914"]);
  assert.deepEqual(ids("Pure Strength chest press or MG5000?"), ["PureChest", "rotaryPress"]);
  assert.deepEqual(ids("Reverse pec deck, dumbbell chest press, pulley, row, M9147"), []);
});

test("bench swaps prioritize guided machines and keep the original catalog intact", () => {
  for (const label of ["P914", "Flat bench", "Dumbbell bench press", "Horizontal Bench (P924)"]) {
    const source = modelFromLabel(label);
    assert.deepEqual(replacementOptions(source).slice(0, 2), ["M970", "M965"]);
  }
  assert.equal(modelFromLabel("Flat bench dumbbell fly"), undefined);
  assert.equal(modelFromLabel("Flat bench row"), undefined);
  assert.equal(modelFromLabel(machineLabel("M970")), "M970");
  assert.equal(alternatives[modelFromLabel("Incline dumbbell press")][0], "M965");
  for (const id of models) {
    const options = replacementOptions(id);
    assert.ok(!options.includes(id));
    assert.ok(options.every(code => catalog[code] && !["M983","M950","Radiant"].includes(code)));
  }
});

test("Selection brochure equipment, benches and functional trainer are all present", () => {
  const pages = {
    6: "M969 M993 M970",
    7: "M965 M913 M971",
    8: "M949 M914 M992",
    9: "M945 M912 M957",
    12: "M983 M958 M950",
    13: "M946 M980 M951",
    14: "M991 M990 M979",
    15: "M917 M918 M915",
    18: "M967 M982 M928",
    19: "M959 M924 M987",
    20: "M953 P919 P922",
    21: "P924 P914 P920",
    22: "P917 P915 P925",
    24: "Radiant",
  };
  assert.equal(models.length, 48);
  for (const [page, list] of Object.entries(pages))
    for (const id of list.split(" ")) {
      assert.equal(catalog[id].page, Number(page));
      assert.ok(groups.includes(catalog[id].group));
    }
  assert.deepEqual(
    Object.keys(gymModels).sort(),
    guideIds.filter((id) => id !== "walk" && id !== "pureCalf" && id !== "rotaryPress").sort(),
  );
  assert.equal(modelFor("lat"), "M912");
  assert.equal(modelFor("walk"), undefined);
});

for (const id of models)
  test(id + " cycles, rotates, hides the figure and releases the scene", () => {
    let frame = [],
      disposed = 0,
      frames = 0;
    const demo = createExerciseScene(
      id,
      1.12,
      {
        render(scene, camera) {
          scene.updateMatrixWorld();
          camera.updateMatrixWorld();
          frame = [];
          scene.traverseVisible((mesh) => {
            if (!mesh.isMesh) return;
            const position = new Vector3()
              .setFromMatrixPosition(mesh.matrixWorld)
              .project(camera);
            assert.ok(
              Math.max(Math.abs(position.x), Math.abs(position.y)) <= 1.001,
              id + " clipped at " + position.toArray(),
            );
            assert.ok(mesh.matrixWorld.elements.every(Number.isFinite));
            frame.push(mesh.matrixWorld.elements.slice());
          });
        },
        dispose() {
          disposed++;
        },
      },
      () => frames++,
    );
    const draw = (t, figure = true, angle = defaultAngle(id)) => {
      demo.draw(t, angle, 0.135, figure);
      return frame;
    };
    const start = draw(0),
      mid = draw(0.25),
      end = draw(0.5);
    assert.notDeepEqual(start, mid);
    assert.notDeepEqual(mid, end);
    assert.deepEqual(draw(1), start);
    const hidden = draw(0, false);
    assert.ok(hidden.length > 0 && hidden.length < start.length);
    if (!["P915", "P925"].includes(id))
      assert.notDeepEqual(draw(0.5, false), hidden);
    draw(0.4, true, 2.4);
    assert.ok(frames >= 6);
    demo.dispose();
    assert.equal(disposed, 1);
  });
test("rotation covers every usable machine once and keeps unavailable machines for reference", async () => {
  const {rotation, workoutModels, availability, workoutModel, machineLabel} = await import("../catalog.ts");
  assert.equal(workoutModels.length,45);
  assert.equal(workoutModels.filter(id=>availability(id)==="Not sure").length,17);
  assert.deepEqual(rotation.flatMap(row=>row.machines).sort(), [...workoutModels].sort());
  for(const id of workoutModels) assert.equal(workoutModel(machineLabel(id)),id);
});

test("Coach model codes must agree with the exercise name in either order", async () => {
  const { workoutModel } = await import("../catalog.ts");
  assert.equal(workoutModel("M970 Chest Press"), "M970");
  assert.equal(workoutModel("M992 Arm Curl"), "M992");
  assert.equal(workoutModel("Pec Deck (M913)"), "M913");
  assert.equal(workoutModel("M992 Chest Press"), undefined);
  assert.equal(workoutModel("Dumbbell curl (M992)"), undefined);
});
