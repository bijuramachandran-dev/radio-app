# Taranga Radio — LG webOS TV starter

This is a separate TV-oriented web app scaffold. It is intentionally placed under `webos/`; the existing website at the repository root is not changed.

## Target
- 1920 × 1080 logical app canvas (for a 4K TV panel)
- Remote-friendly, large focus targets and keyboard navigation
- HTML5 audio plays station stream URLs directly; no audio is hosted or relayed by this app
- Radio Browser directory API for station discovery

## Package and test
Install the current LG webOS CLI on a computer, open this folder, register your TV as a device, then package and install the app using the CLI commands documented by LG for your installed CLI version. Typical commands are:

```bash
ares-package .
ares-install --device <device-name> <generated-ipk>
ares-launch --device <device-name> com.taranga.radio
ares-log --device <device-name>
```

On the TV, enable Developer Mode and Key Server in the Developer Mode app (availability can vary by region), then register the device IP and key with the CLI.

## Current status and limitations
This is a first TV UI scaffold, not yet a complete migration of every feature from the browser version. Favourites/recent playback storage is wired locally, but this starter does not yet include the full genre/country browse experience, HLS playback fallback, station artwork, or a merged offline station catalogue. Test streams and focus behaviour on the actual SM8600PTA before release. The TV's firmware version is not the same as its webOS platform version; confirm the latter in TV Information.

Review station-directory and broadcaster terms before commercial distribution. The app indexes station metadata and connects directly to the stream URL; it does not guarantee rights to stream, logos, or use of station content in every territory.
