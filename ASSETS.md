# Pixel Pet Sprite Assets

## 1. Original Mochi Assets (Preserved)

Mochi's original `32x32` sprite sheets in `assets/character/`, `assets/animations/`, and `assets/expressions/` are preserved untouched:
- `assets/character/base.png` (`32x32`, 1 frame)
- `assets/animations/idle.png` (`192x32`, 6 frames)
- `assets/animations/walk.png` (`256x32`, 8 frames)
- `assets/animations/jump.png` (`192x32`, 6 frames)
- `assets/animations/sleep.png` (`128x32`, 4 frames)
- `assets/animations/eat.png` (`192x32`, 6 frames)
- `assets/expressions/happy.png` (`128x32`, 4 frames)
- `assets/expressions/sad.png` (`128x32`, 4 frames)
- `assets/expressions/surprised.png` (`128x32`, 4 frames)

Extra Mochi activity clips added under `assets/pets/mochi/`:
- `run.png`, `sit.png`, `groom.png`, `stretch.png`, `look.png` (`128x32`, 4 frames each)

## 2. Multi-Pet Collection Assets (`assets/pets/<species>/`)

Generated via [`scripts/generate_collection_assets.py`](scripts/generate_collection_assets.py) in consistent `32x32` pixel art:

| Pet ID | Name | Description | Sheets Generated |
| --- | --- | --- | --- |
| `mochi` | Mochi | Orange & cream cat | Original `assets/*` + `pets/mochi/{run,sit,groom,stretch,look}.png` |
| `coco` | Coco | Cute brown puppy | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `happy`, `surprised`, `play`, `look` |
| `luna` | Luna | White & grey cat | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `groom`, `stretch`, `happy`, `surprised`, `look` |
| `mochi-bunny` | Mochi Bunny | Small white rabbit | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `groom`, `happy`, `surprised`, `look` |
| `piko` | Piko | Yellow baby duck | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `flap`, `happy`, `surprised`, `look` |
| `chippy` | Chippy | Small brown hamster | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `explore`, `happy`, `surprised`, `look` |
| `kiwi` | Kiwi | Green little dinosaur | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `stomp`, `happy`, `surprised`, `look` |
| `snowy` | Snowy | White fluffy dog | `base`, `idle`, `walk`, `run`, `jump`, `sleep`, `sit`, `play`, `happy`, `surprised`, `look` |

## 3. Documented Activity Asset Fallbacks

Where a specialized micro-activity shares the same visual posture, the animation controller maps cleanly to an existing sprite sheet:
- `BLINKING` → `idle` (frame 3 contains the blink frame)
- `FOLLOW_CURSOR` → `run` (or `walk` at slower speeds)
- `PLAYFUL_PAW` (cats) → `happy` / `stretch`
- `TAIL_WAGGING`, `SNIFFING` (dogs) → `play` / `look`
- `HOPPING`, `EAR_TWITCHING` (rabbit) → `jump` / `idle`
- `WADDLING` (duck) → `walk`
- `STANDING_HIND` (hamster) → `explore`
- `TAIL_SWINGING` (dino) → `stomp` / `idle`
- `REST_TOGETHER` / `APPROACH_PET` / `PLAY_TOGETHER` → `sit` or `sleep` / `walk` / `happy`
