# Zoltad / GLITCH RUN

A neon top-down pursuit survival game built with Canvas and vanilla JavaScript.

[Play Zoltad](https://aksharghatole.github.io/Zoltad/)

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Accelerate | W or ↑ | ▲ |
| Brake / reverse | S or ↓ | ▼ |
| Steer | A / D or ← / → | ◀ / ▶ |
| Handbrake drift | Space | DRIFT |
| Nitro | Hold Shift while accelerating | NITRO |
| Restart after a crash | R (after the crash animation) | RUN AGAIN button |
| Reduce visual effects | FX button | FX button |

The FX setting follows the operating system preference on first load. Arrow keys and Space are captured by the game while the page is active. Touchscreens have on-screen driving, drift and nitro controls; keyboard controls remain available. Screen readers can identify the game canvas and driving instructions, hear district changes, and read labeled speed, time, heat and nitro values; HUD meters expose their current levels without announcing every animation frame.

Rain and wet-road lighting are procedural; reduced FX disables moving rain and strong impact effects. Close passes and drifts have visual feedback. The adaptive camera widens at speed and punches in on capture; brief hit-stop and slow-motion debris precede the restart screen. Reduced FX keeps a stable, unzoomed view.

Your best survival time is saved in this browser and shown after each run; it stays on this device and does not require an account. Nitro starts at 65%, drains while boosting and slowly recharges. Drifting and close calls recharge it faster. Release Shift after depletion to re-arm. Top boost speed is 600 world units/s; excess speed fades gradually after release.

Speed increases heat and attracts pursuers. Running a red signal also adds a small heat penalty; each intersection only counts once per crossing. Solid neon-roofed buildings now block cars; wide roads and occasional open plazas remain traversable. Wall impacts cause ricochet and sparks without instantly ending the run. Street signs and barricades shatter at driving speed, with spinning fragments and minor speed loss. Police use local obstacle-aware waypoints and slow for turns.

## Living city

Explore four repeating procedural districts: Neon Core, Iron Yards, Night Market and Glass Heights. Building widths vary, making some streets narrower. Civilian traffic follows continuous lanes; collisions slow the player and add heat after a short starting grace period. Vehicles do not currently stop at intersections or collide with police. Intersections display deterministic red, amber and green phases that vary by district, with a one-time HUD warning as the player approaches a red light; X, ! and > shapes reinforce the signal state without relying on color alone. Civilian cars do not yet stop or queue for these lights. Road paint, shop signs and lamps add district character. Collect N2 supply cells in open plazas to restore up to 35 nitro points. Supplies reset on restart; distant older collections may respawn after the bounded history fills.

Open index.html or serve the directory with a static HTTP server. No dependencies.
Run `node --test tests/game.test.cjs` for simulation and rendering smoke tests.

Original procedural artwork inspired by [Pinterest neon city design](https://guide.pinterest.com/design/neon-japan-city/) and [2D game art](https://guide.pinterest.com/design/space-game-2d/). No external artwork used.
