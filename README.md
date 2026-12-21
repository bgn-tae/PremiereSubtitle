# PremiereSubtitle

Dual-language SRT subtitle overlay for HDMI Blu-ray playback on Samsung Tizen devices, with automatic synchronization for Panasonic Blu-ray players.

Watch physical discs without ripping or re-encoding the movie. The app displays external English and Korean subtitles over the HDMI video using the Tizen TV window API.

## Tested hardware

- Samsung The Premiere 9 (SP-LSTP9AFX)
- Panasonic DP-UB420 Blu-ray player
- Developer-mode installation using Samsung TV signing certificates

During testing, the player reported 4K/24p HDR (PQ), BT.2020 and DTS-HD Master Audio output with the app running. This is not an independent measurement of display quality or a guarantee for other devices or audio formats.

## Why I Built This

I enjoy collecting and watching physical Blu-ray and 4K UHD Blu-ray discs. However, many titles do not provide Korean subtitles, and most Blu-ray players do not support displaying two subtitle languages simultaneously.

I wanted to enjoy movies with both English and Korean subtitles for language learning without sacrificing the original 4K HDR video and lossless audio.

Instead of ripping discs, re-encoding movies, or purchasing additional media playback hardware, I developed a native Tizen web application for my Samsung The Premiere 9 ultra-short-throw projector.

PremiereSubtitle displays external subtitles directly over the HDMI video and automatically synchronizes them with the Panasonic Blu-ray player's playback time.

Once installed, the application can be operated entirely with the projector's remote control. No PC or external media server is required during playback.

I hope this project helps other Blu-ray collectors, home theater enthusiasts, and language learners who have similar needs.

## Screenshots

### Dual-language subtitles during Blu-ray playback

![Dual-language subtitles](screenshots/dual-subtitles.jpg)

### Customizable subtitle settings

![Subtitle settings](screenshots/settings-menu.jpg)

### USB movie library

![Movie library](screenshots/movie-library.jpg)

## Features

- English, Korean, dual-language or hidden subtitles
- Automatic playback-time synchronization and manual clock mode
- USB movie library with per-movie timing offsets
- Adjustable font sizes, colors, vertical position, spacing, outline and background opacity
- Persistent settings, player IP configuration and connection notices
- Remote-control navigation

## Installation

1. Install the Tizen development tools with the Samsung TV web app SDK and Samsung certificate support. The development project used TV SDK 10.0.
2. Enable developer mode on your Samsung device and configure the development PC's IP address. Connect the PC and device to the same trusted local network.
3. Create your own Samsung TV signing profile, including the target device's DUID where required. No signing credentials are distributed here.
4. Clone or download this repository. Open the project in your Tizen development environment, build, sign and install it on your device. Keep the existing application/package IDs for updates to the same installation, or use your own matching IDs for a separate installation.

Example using the Tizen VS Code extension CLI (`tz` and `sdb` must be available; otherwise use their full paths):

```powershell
sdb connect <TV_IP>:26101
tz build . --sign-profile=<YOUR_PROFILE> --build-type=Debug
tz pack .
tz install . --package-path="Debug\PremiereSubtitle.wgt" --serial="<TV_IP>:26101"
tz run . --serial="<TV_IP>:26101"
```

Replace placeholders with your own values. Tool versions and device requirements may differ.

## Prepare subtitles

Create a `Subtitles` directory at the root of a USB drive. Use matching base names and UTF-8 SRT files for both languages:

```text
Subtitles/
  Example Movie.en.srt
  Example Movie.ko.srt
```

Both files are required even if only one language is displayed. Supply your own lawfully obtained subtitles; none are bundled.

## Usage

1. Connect the Blu-ray player via HDMI and enable its network remote-control functionality if necessary.
2. Connect the USB drive to the Samsung device and launch PremiereSubtitle.
3. Select a movie with matching subtitle files.
4. Press OK to open settings, select **Blu-ray IP**, and enter the player's actual local IPv4 address. The bundled `192.168.1.100` is only an example.
5. Play the disc. Adjust the offset if the subtitles are early or late. A positive offset advances subtitles.

| Remote key | During playback |
| --- | --- |
| OK | Open settings |
| Left / Right | Offset -0.1 / +0.1 seconds |
| Up / Down | Offset +1 / -1 seconds |
| RETURN | Movie selection |
| Play/Pause | Toggle manual clock in manual mode |
| Red / Green / Yellow (if supported) | Cycle languages / reset offset / debug status |

In settings, use Up/Down to navigate, Left/Right to adjust, OK to select and RETURN to close. Use Exit PremiereSubtitle to exit the app.

## How synchronization works

The app queries the Panasonic local HTTP remote endpoint using `cCMD_PST.x=0` and the `MEI-LAN-REMOTE-CALL` user agent. It polls approximately once per second after each response and interpolates playback time between responses. It does not issue disc seek or repeat commands.

## Limitations and security

- Other Samsung and Panasonic models are untested. HDMI overlay and signing privileges may vary by device and firmware.
- Long-duration stability, all HDR/audio formats, and all playback states have not been exhaustively tested.
- SRT only; subtitles must match the disc edition. No automatic subtitle download or translation.
- The app uses local HTTP and a broad Tizen network access declaration to support configurable player IPs. Use only on a trusted local network; do not expose the player endpoint to the internet.
- A lost HDMI signal may hide connection notices until video returns.
- This is an independent project, not affiliated with Samsung or Panasonic.

## License

See the license selected by the repository owner. Third-party tools and trademarks remain subject to their respective terms.

## Feedback and Contributions

This project was developed and tested on my personal home theater setup.

If you successfully run PremiereSubtitle on another Samsung TV, projector, or Panasonic Blu-ray player, please share your device model and firmware version through GitHub Issues.

Bug reports, compatibility reports, feature suggestions, and contributions are welcome.

If you find this project useful, consider giving it a star!
