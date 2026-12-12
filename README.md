# Ovum Rush

A pixel-art arcade race game. Guide your racer through the canal, manage your ATP boost, and reach the egg before the other racers.

## Run locally

This is a static, single-file browser game. From the project directory, start a local HTTP server:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` in a modern browser. The game loads PeerJS and the pixel font from third-party CDNs, so an internet connection is needed. Microphone access requires HTTPS or localhost.

## Controls

- **Steer:** move your mouse or drag on the playfield, or choose **MOVE: JOYSTICK** from OPTIONS / the in-game controller switch and drag the virtual stick. The stick springs back with a glow when released.
- **Boost:** hold Space, hold the mouse button on the playfield, hold the on-screen BOOST pad, or double-tap the playfield on mobile for a short burst.
- **Mute/unmute:** use the MIC button (or press **M**).
- **Multiplayer:** host a room and share its code, or enter a host's code to join. WebRTC connectivity depends on the players' networks and browser permissions.

## Multiplayer smoke test

For a quick manual check, open the game in separate browser tabs (or devices) on the same served page. In the first tab, choose **HOST** and wait for a room code; in the others, choose **JOIN** and enter that code. Rooms support up to 12 racers total (host and bots included). Confirm the roster updates on each page, start the race from the host tab, then verify the racers move and the winner/result banner appears on every page. Multiplayer requires the PeerJS signaling service and working WebRTC connectivity; some restrictive networks may prevent peers from connecting.

## Progression

Races award experience, wins build a streak, and winning with a faster time updates your personal best. Progress is stored in the current browser using local storage; clearing site data resets it.
