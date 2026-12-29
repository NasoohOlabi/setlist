# Exercise athlete

The shared athlete is derived from the MakeHuman hm08 [base mesh, male shape targets, rig and weights](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data) and [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The original creators include Manuel Bastioni, Data Collection AB, Joel Palmius and Jonas Hauquier.

The model uses the young male targets, short01 hair, eyebrow001, young_lightskinned_male_diffuse2 skin, male_casualsuit06 and shoes05. Clothing colors and fit were adjusted. The fingers are baked in a closed grip. The spine, pelvis, head and limbs are skinned and posed in Three.js. The eyes are separate meshes.

`press-athlete.ts` stores a single indexed mesh as base64 raw DEFLATE so Metro and the standalone viewer can load it offline without a filesystem or GLTF loader. For N vertices the decoded little-endian arrays appear in this order.

| Attribute | Format |
| --- | --- |
| Position | N × 3 signed 16-bit integers at 16,000 units per metre |
| sRGB color | N × 3 unsigned bytes |
| Bone indices | N × 4 unsigned bytes |
| Bone weights | N × 4 normalized unsigned bytes |
| UV | N × 2 normalized unsigned 16-bit integers |
| Surface | N records of five bytes each. The first three are the smooth normal scaled by 127 and offset by 128, followed by the material ID and ambient occlusion. |
| Triangle indices | Remaining data as unsigned 16-bit integers |

Bone 0 controls the torso. Bones 1–3 control the athlete's left arm, forearm and hand. Bones 4–6 control the right. The runtime weights the head and neck to bone 7. Bones 8?10 and 11?13 control the left and right thighs, shins and shoes. Bone 14 anchors the pelvis and waistband. Bind coordinates are in metres with Y up and +Z forward. The pivots and hand axes in `PressAthlete.ts` refer to this pose.

The clothing geometry has one subdivision pass. The surface IDs are shirt (1), trousers (2), shoes (3), hair (4), eyebrows (5) and skin (6). The 512 × 1280 RGB atlas in `press-fabric.ts` contains a 512 × 512 face tile, two 256 × 256 shoe and hair tiles, and a 512 × 512 clothing occlusion tile. Like the mesh, the two RGB textures are base64 raw DEFLATE streams.

The empty gym is a generated background plate. `press-gym.png` is the original and `press-gym.ts` is its 960 × 400 offline texture. The Blender clips and the interactive view use the same poses, including the original sculpted jaw, brow and swept hair in `PressAthlete.ts`. Cycles uses the four MakeHuman source textures in `scripts/blender/textures`. In the Three.js view the camera follows the rep until the user drags. Reset view resumes the camera move.

## Background prompt

Generated with the built-in image generation tool.

> Create a photoreal panoramic landscape 2.4:1 empty gym background plate for a cinematic sportswear commercial. A real, dark and atmospheric industrial warehouse gym at blue hour. The lens is just above waist height, looking straight ahead, no tilt. The lower 38 percent of the picture is empty, flat, dark charcoal rubber training floor with very subtle sheen. All objects are far in the background. Wide open vacant space in the middle and foreground for compositing an athlete. No people whatsoever, no prominent objects. Back wall with dark metal columns and rack silhouettes, distant dumbbell racks, weight plates and benches, gently out of focus with photographic bokeh. Big grid factory windows on left and upper right with moody cool blue-gray daylight streaming diagonally through soft volumetric haze, dark smoky negative space at center. A few tasteful narrow vertical amber filament tubes or tungsten practical lights glowing among the racks and overhead. Realistic contrast, low-key lighting, subtle anamorphic halation. Premium live action film still, shallow focus on empty air in front of camera; background remains softly blurred. No text, graphics, brands, display panels, no borders or letterboxing.

The M970 is modeled separately using the [Selection brochure, page 6](https://www.innovativefit.com/pdfs/900/Brochure%20-%20Technogym%20Selection.pdf#page=6) and [M970 reference photos](https://www.fitnessclub24.co.uk/products/bestsellers/technogym-selection-m970-chest-press/). The mechanism is an illustration. The gold sleeves identify the pair being demonstrated.
