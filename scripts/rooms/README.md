# Booth rooms

Each booth is a real room at true size, path traced in Blender 5.2 LTS (Cycles).
Run one step at a time with `blender -b --factory-startup --disable-autoexec -P STEP -- ...`:

1. `render.py ROOM booth|sphere WIDTH SAMPLES OUT [guest]`: the booth camera's picture, or 360 degrees from the visitor's eyes. `guest` lets an unseen visitor throw shadow and reflection, only to judge the room; the site uses the empty one. `ROOM sphere 1024 256 OUT meter` shows lamps at full strength, for step 3. `ROOM booth 1280 32 OUT depth` writes distance.
2. `develop.py`: light to picture. Elevator `exposure=0.45`; sky `exposure=0.9 colour=1.1 balance=1.05,1,0.95`; navy `exposure=1.15`; red `exposure=0.55 colour=0.92`. Add `wrap` for a sphere.
3. `light.py`: the light that reaches the visitor's head, from the `meter` render.
4. `export.py`: depth picture and `room.json`.
5. `mock.py`: a cut-out stood in the room using only the exported light. `render.py ... with01` is the true answer to compare it with.
6. `web.sh`: the files in `public/rooms/ROOM` and `src/lib/rooms/ROOM.json`. Needs `cwebp` and `ffmpeg`.

The camera station of the Shoot step (`station.py`) has its own path. SHAPE is `desktop`, `portrait` or `landscape`. The elevator uses these settings:

1. `render.py ROOM station:SHAPE WIDTH 256 DIR/SHAPE-PASS PASS guest` for the passes `room`, `lit` and `press` at 2880, 1500 or 2240 pixels wide, and `dim`, `flash` and `glow` at half that. `... 640 8 DIR/SHAPE-depth room depth` writes distance. The `room` pass also writes where the monitor, the lens and every button are.
2. `pack.py DIR SHAPE OUT WIDTH` develops and packs them.
3. `render.py ROOM remote 520 256 DIR/remote-PASS PASS` for `room`, `lit` and `press`, and `render.py ROOM cloth 600 256 DIR/cloth dim`; then `develop.py ... exposure=0.9 cut`.
4. `station.sh` writes `public/rooms/ROOM/station` and `src/lib/rooms/ROOM-station.json`.

Sky, navy, red and own use the same geometry at 2160, 1120 and 1680 pixels respectively for desktop, portrait and landscape. Render `room` at 64 samples, `depth` at 640 pixels and 4 samples, all other passes at half width and 24 samples. Pack with `ambient=0.42` to isolate the monitor glow from the studio lights. Run `station.sh ROOM PACKED_DIR`; these four share `src/lib/rooms/station.json` and the elevator's remote and curtain. `own.py` supplies only the surroundings of the monitor. The live view in My room stays unprocessed.

The four panoramas use the desktop station with the remote hanging from its cord (`station.parked`). When the station changes, rebuild the spheres, initial views and the elevator's `booth` picture: its steel doors see the station too. Keep these renders empty. The side mirrors look past the panorama origin, and the live and print compositor adds the visitor's diffuse reflection to the lift from the cutout's alpha. The light meter retains the original setup.

Final sizes: booth 2560 at 512 samples, sphere 6144 at 48. `web.sh` and the viewer share `src/lib/rooms/openings.json`: field of view and each layout's [yaw, pitch] in degrees, positive right and up.

`ROOM_ASSETS` holds the downloads (`acg/NAME`, `ph/NAME`), `ROOM_PEOPLE` the avatars. None of them are in this repository.

Save [Gothic A1 Regular v18](https://fonts.gstatic.com/s/gothica1/v18/CSR94z5ZnPydRjlCCwl6bM0oQNM.ttf) as `$ROOM_ASSETS/GothicA1-Regular.ttf` for the signs, display and buttons (SIL OFL 1.1, see `public/licenses.txt`).

## Sources

- ambientCG, CC0: Fingerprints007, Smear002, Scratches005, SurfaceImperfections003, Concrete036, WoodFloor051, PaintedPlaster017, Paper001, Fabric030, Fabric066
- Poly Haven, CC0: korean_fire_extinguisher_01, fishermans_hat, potted_plant_04, round_spectacles
- Microsoft Rocketbox avatars, MIT: only an unseen shadow and reflection in the rooms, and the person in mock-ups
- Everything else is modelled in these scripts
