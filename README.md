# Moto Run

A mobile-first 3D motorbike game that runs in any web browser. You ride a motorbike down a desert highway, blasting traffic and roadblocks out of the way, collecting coins and picking up new weapons. The game speeds up the further you go.

It's built with plain HTML, CSS and JavaScript plus [Three.js](https://threejs.org/), which loads from a CDN. There's nothing to install and no build step.

## Play it locally

Browsers block JavaScript modules opened straight from disk, so serve the folder with any static web server:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

To try it on your phone, open `http://<your-computer's-IP>:8000` while the phone is on the same Wi-Fi network.

## Controls

| Action | Phone | Keyboard |
| --- | --- | --- |
| Steer | Hold the ◀ / ▶ buttons | ← / → or A / D |
| Shoot | Hold **Fire** | Space, ↑ or W |
| Brake | Hold **Brake** | ↓ or S |
| Pause | Tap **❚❚** (top right) | P or Esc |
| Start / restart | Tap **Ride** | Enter |

## Scoring and pickups

- Distance ridden counts 1 point per metre, and each coin is worth 25.
- Shooting things scores points: cars 100 (3 hits), roadblocks 75 (2 hits) and barrels 50. Barrels explode and can set off chain reactions. Wrecked cars drop coins.
- Boulders can't be destroyed, and they often land in your lane, so you have to keep switching lanes. A shield still saves you from one, but it won't break the rock.
- Destroy things in quick succession to build a combo multiplier, up to x5.
- Slip past something closely for a 25-point close-call bonus.
- Crates on the road change your weapon until its ammo runs out: **S** spread shot, **R** rapid fire, **M** rockets with splash damage. A **+** crate gives a shield that absorbs one crash.

## Share it

Because it's a static site, GitHub Pages can host it for free: in the repository's **Settings → Pages**, deploy from the `main` branch, root folder. Anyone can then play it from the link.

## Files

- `index.html`: the page, HUD, touch buttons and menu
- `style.css`: layout and mobile styling
- `game.js`: the scene, the bike and rider models, traffic, coins, controls and the game loop

## Debugging

In the browser console, `motoRun.lookFrom(4, 1.5, 0)` moves the camera to look at the bike from the side, and `motoRun.followCam()` puts it back behind the bike. `motoRun.give('rocket')` (or `spread`, `rapid`, `shield`) hands you a pickup, and `motoRun.stats` shows the current score. `motoRun.spawnRocks()` drops boulders ahead of you. The game also pauses by itself when you switch apps or tabs.
