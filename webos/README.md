# Taranga Radio for LG webOS TV

Version 1.1.0 · app ID `com.taranga.radio`

This TV app is separate from the existing GitHub Pages website. It lives entirely under `webos/`; the root website and its workflow are not part of the TV app.

## Features in this test build

- Full remote-control navigation using the LG directional keys and OK.
- Back key handling that closes the search field / returns to Discover without stopping live audio.
- Four colour-key shortcuts where available: Red = favourite current station, Green = favourites, Yellow = play/pause, Blue = play a random station.
- Local catalogue of 10,384 radio station entries, with search and sorting.
- Country browsing, genre browsing, India and Indian-language filters.
- Favourites and recently played stations persisted locally on the TV.
- Direct HTML5 audio playback, including HLS streams supported by the TV platform.
- Live Radio Browser search as an optional online fallback.

The app indexes station metadata and connects to each broadcaster's supplied stream URL. It does not host, record, cache, or relay audio.

## Build the IPK

The branch has a GitHub Actions workflow at `.github/workflows/package-webos.yml`. Every push that changes `webos/` on `feature/lg-webos-tv` runs LG's webOS CLI packaging process and uploads an IPK as a 30-day workflow artifact.

To build on a computer instead:

1. Install Node.js 16.20.2 and npm.
2. Run `npm install -g @webos-tools/cli`.
3. Run `ares-package --check webos`.
4. Run `ares-package --no-minify --outdir dist webos`.

## Install and test on the SM8600PTA

The SM8600PTA product family is specified as webOS 4.5. Its 05.50.00 software number is a firmware version, not the webOS platform version. The app uses a 1920x1080 logical UI canvas, which is the supported graphics resolution on UHD webOS TVs.

1. Connect the TV and your Windows PC to the same home network.
2. On the TV, open LG Content Store, install **Developer Mode**, then sign in using your LG Developer account.
3. Open Developer Mode on the TV and enable **Dev Mode Status**. Enable **Key Server** as well if shown.
4. Note the TV IP address displayed by Developer Mode.
5. On the PC, install the webOS CLI. Register the TV using `ares-setup-device` (choose add; profile `tv`; device IP from the TV; port `9922`; username `prisoner`). Follow the CLI's prompts for key registration.
6. Download the `taranga-radio-webos-1.1.0` artifact from the successful **Build Taranga Radio webOS package** workflow run in GitHub Actions and extract the `.ipk`.
7. Install and launch:

```bash
ares-install --device sm8600 ./com.taranga.radio_1.1.0_all.ipk
ares-launch --device sm8600 com.taranga.radio
```

Replace `sm8600` with the device name you registered and use the exact IPK filename from the artifact.

For logs:

```bash
ares-log --device sm8600
```

## Remote-control test checklist

- Open Discover, then move through the rail, search field, genre chips, station cards and player controls with the arrow keys.
- Press OK on a station to start playback.
- Press Red to save/remove the current station from favourites.
- Press Green to open favourites; press Yellow to pause/resume; press Blue to play a random station.
- Open India & Languages and select Malayalam, Tamil, Hindi, or another language.
- Open Countries, select a country, then play a station.
- Open Genres and select a genre.
- Reopen the app and confirm favourites/recent stations remain.
- Test multiple streams, including an HLS station; some third-party stations may be offline or block particular regions/devices.

## Compatibility note

LG documents 1920x1080 as the graphics resolution for UHD TV apps and documents the Magic Remote keys as Left 37, Up 38, Right 39, Down 40, OK 13, Back 461, and colour keys Red 403, Green 404, Yellow 405, Blue 406. This build listens for those key codes.

This is a developer-mode test package, not an LG Apps Store submission. It has not yet been launched on your physical TV, so please report any remote keys, audio streams, or visual layout issues you observe during testing.
