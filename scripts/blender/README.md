# Rendering exercise videos

The app bundles H.264 clips from `assets/demos`. Playback uses no network, Blender installation or model download. The interactive view still uses the shared Three.js rigs. `resolveMotion` maps old guide IDs and Power House labels to their matching catalog motion.

For rendering, install the project's Node dependencies, FFmpeg with libx264 and Python 3.13 with `bpy==5.2.6` and NumPy. Cycles uses OptiX or CUDA when available. Run from the repository root in PowerShell. Use a scratch directory with several GB free.

```powershell
$root = (Get-Location).Path
$scratch = Join-Path $env:TEMP 'setlist-cycles'
node scripts/blender/export.mjs "$scratch/roster" M970
Push-Location $scratch
try {
    python "$root/scripts/blender/batch.py" draft M970
    python "$root/scripts/blender/batch.py" save M970
    python "$root/scripts/blender/batch.py" M970
} finally {
    Pop-Location
}
```

Omit the model ID on both commands for the full roster. The exporter samples the actual deformed vertices, mesh transforms, materials and camera. Each four-second rep has 96 frames at 24 fps. Walking uses 30 frames. M970 has separate horizontal and vertical videos, with a grip close-up on the return.

- `draft` renders representative frames in the scratch directory.
- `save` writes an editable Blender project with packed textures and animated shape keys in each model's scratch folder.
- The default render writes PNG frames in scratch and encodes the app's MP4s. Use `resume` only after interrupting an otherwise unchanged render. A fresh render replaces old frames.

The [athlete notes](../../assets/press-athlete.md) describe the source mesh, texture credits and gym background. Register new movies in `demoClips.ts` with literal paths so Metro can bundle them.
