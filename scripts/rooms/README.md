# Booth rooms

Each booth is a real room at true size, path traced in Blender 5.2 LTS (Cycles).
Run one step at a time with `blender -b --factory-startup --disable-autoexec -P STEP -- ...`:

1. `render.py ROOM booth|sphere WIDTH SAMPLES OUT [guest]`: the booth camera's picture, or 360 degrees from the visitor's eyes. `guest` lets an unseen visitor throw shadow and reflection. `ROOM sphere 1024 256 OUT meter` shows lamps at full strength, for step 3. `ROOM booth 1280 32 OUT depth` writes distance.
2. `develop.py`: light to picture. Elevator `exposure=0.45`; sky `exposure=0.9 colour=1.1 balance=1.05,1,0.95`. Add `wrap` for a sphere.
3. `light.py`: the light that reaches the visitor's head, from the `meter` render.
4. `export.py`: depth picture and `room.json`.
5. `mock.py`: a cut-out stood in the room using only the exported light. `render.py ... with01` is the true answer to compare it with.

Final sizes: booth 2560 at 512 samples, sphere 6144 at 288. `proof/` is the small viewer.

`ROOM_ASSETS` holds the downloads (`acg/NAME`, `ph/NAME`), `ROOM_PEOPLE` the avatars. None of them are in this repository.

## Sources

- ambientCG, CC0: Fingerprints007, Smear002, Scratches005, SurfaceImperfections003, Concrete036, WoodFloor051, PaintedPlaster017, Paper001, Fabric030, Fabric066
- Poly Haven, CC0: korean_fire_extinguisher_01, fishermans_hat, potted_plant_04, round_spectacles
- Microsoft Rocketbox avatars, MIT: only an unseen shadow and reflection in the rooms, and the person in mock-ups
- Everything else is modelled in these scripts
