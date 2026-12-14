# Moto Run

A mobile-first 3D motorbike game that runs in any web browser. You ride a motorbike down a desert highway, weave through traffic and collect coins. The game speeds up the further you go.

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
| Brake | Hold **Brake** | ↓, S or Space |
| Start / restart | Tap **Ride** | Enter |

## Share it

Because it's a static site, GitHub Pages can host it for free: in the repository's **Settings → Pages**, deploy from the `main` branch, root folder. Anyone can then play it from the link.

## Files

- `index.html`: the page, HUD, touch buttons and menu
- `style.css`: layout and mobile styling
- `game.js`: the scene, the bike and rider models, traffic, coins, controls and the game loop

## Debugging

In the browser console, `motoRun.lookFrom(4, 1.5, 0)` moves the camera to look at the bike from the side, and `motoRun.followCam()` puts it back behind the bike.
