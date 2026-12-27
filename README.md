# Premiere Subtitle

**English** | [한국어](README.ko.md)

A Tizen app for Samsung projectors and TVs that shows **Korean and English subtitles together** over Blu-ray movies played on a Panasonic UB420.
It reads the playback time from the player, so subtitles stay in sync when you pause or skip chapters.

![Subtitles over a video](docs/en/overlay.png)

| Main menu | Playback menu |
|---|---|
| ![Main menu](docs/en/home.png) | ![Playback menu](docs/en/play.png) |

<sub>Sample screens. The background and dialogue are placeholders.</sub>

<details>
<summary>See a photo of the real projector screen</summary>

![Main menu on a projector, in Korean](docs/photo-menu.jpg)

<sub>Version 1.10 with Korean menus. Taken in a dark room, so colors may look different.</sub>

</details>

## Features

- Korean, English, or both subtitles at once
- Menus in Korean or English
- Adjustable subtitle size, position, background color and opacity
- Sync offset and subtitle language remembered for each movie
- Copy SRT files from USB to the device, and back them up to USB
- (Optional) Search and download subtitles online
- (Optional) Translate English subtitles into Korean

## Why I Built This

I enjoy collecting and watching physical Blu-ray and 4K UHD Blu-ray discs. However, many titles do not provide Korean subtitles, and most Blu-ray players do not support displaying two subtitle languages simultaneously.

I wanted to enjoy movies with both English and Korean subtitles for language learning without sacrificing the original 4K HDR video and lossless audio.

Instead of ripping discs, re-encoding movies, or purchasing additional media playback hardware, I developed a native Tizen web application for my Samsung The Premiere 9 ultra-short-throw projector.

PremiereSubtitle displays external subtitles directly over the HDMI video and automatically synchronizes them with the Panasonic Blu-ray player's playback time.

Once installed, everything is controlled with the projector's remote. No PC or media server is needed during playback. Online search and translation are optional and use your own Cloudflare Worker.

I hope this project helps other Blu-ray collectors, home theater enthusiasts, and language learners who have similar needs.

## How it works

```mermaid
flowchart LR
  P["UB420 player"] -- "HDMI video" --> T["App on projector/TV"]
  P -- "Playback time (LAN)" --> T
  U["USB subtitles"] --> T
  T -. "Optional" .-> W["Your Cloudflare Worker"]
  W -.-> O["OpenSubtitles"]
  W -.-> A["OpenAI translation"]
```

Online search and translation go through **a Cloudflare Worker that you create yourself**, so API keys are never stored on the TV.
If you don't need these features, skip step 3 completely.

## What you need

| Item | Notes |
|---|---|
| Samsung projector or TV | Tizen 5.5 or later. Tested only on the Samsung The Premiere 9 (SP-LSTP9AFX, Tizen 5.5). |
| Panasonic DP-UB420 | Connected by HDMI and on the same router as the projector/TV. Other models are untested. |
| PC | Only for building and installing the app. |
| [VS Code](https://code.visualstudio.com/) | Install Samsung's **Tizen** extension from the Extensions view. |
| Samsung account | Needed to create a signing certificate. |
| Cloudflare and OpenSubtitles accounts | Only for online search. |
| OpenAI API key | Only for translation. **You pay for what you use.** |

---

## Step 1. Download and add your settings

1. Click **Code → Download ZIP** at the top of this page and unzip it.
2. In the `TV` folder, copy `local.example.js` and name the copy **`local.js`**.
3. Open `local.js` and change the values.

```js
window.PL_LOCAL={relay:'https://your-worker.your-account.workers.dev',playerIp:'192.168.0.10'};
```

| Setting | Value |
|---|---|
| `playerIp` | The UB420's IP address. Look in the player's network settings or your router's device list. |
| `relay` | The Worker address from step 3. Use `''` if you don't want online features. Do not end it with `/`. |

> [!TIP]
> Reserve the UB420's IP address in your router (DHCP reservation) so the connection doesn't break later.

> [!WARNING]
> Never put API keys or your connection code in `local.js`.

## Step 2. Build and install

### Turn on developer mode

1. On the projector/TV, open **Apps** and enter `12345` with the remote. If it has no number buttons, use the on-screen number pad.
2. Turn on **Developer mode** and enter **your PC's IP address**.
3. Turn the device fully off and on again.

### Create a certificate

1. In VS Code, open the **`TV` folder**, not the whole repository. It is the folder that contains `config.xml`.
2. In the Tizen extension's device manager, add the projector/TV by its IP address and connect.
3. In the certificate manager, create a **Samsung** certificate. It must include your device's unique ID (DUID).

> [!NOTE]
> This app was developed with a **Partner** level certificate. Public level has not been tested.
> **Keep the certificate files and password.** You may need the same certificate to update the app later.

### Install

Press `Ctrl+Shift+P` and run the Tizen extension's **Build Project**, then **Run Project**. Names may differ slightly between versions.

> [!WARNING]
> **Run Project deletes the existing app and installs it again.** Stored subtitles, sync offsets, subtitle style and connection settings can be lost.
> Use it for the first installation only. To update, follow [Update without losing your data](#update-without-losing-your-data).

If the **Main menu** appears, it worked. USB subtitles are ready to use at this point.

### Update without losing your data

1. Use **Back up to USB** in the app, just in case.
2. In VS Code, open the `TV` folder and choose **Terminal → New Terminal** (PowerShell on Windows).
3. Replace `DEVICE_IP` with your projector/TV's IP address and run:

```powershell
$tools = "$env:USERPROFILE\.tizen-extension-platform\server\sdktools\data\tools"
$device = "DEVICE_IP:26101"

& "$tools\tizen-core\tz.exe" build -w "$PWD" -b Debug
& "$tools\tizen-core\tz.exe" pack -w "$PWD"
& "$tools\sdb.exe" connect $device
& "$tools\sdb.exe" -s $device push "Debug\TV.wgt" /home/owner/share/tmp/sdk_tools/
& "$tools\sdb.exe" -s $device shell 0 vd_appinstall PrSubLib55.TV /home/owner/share/tmp/sdk_tools/TV.wgt
```

If you see `install completed`, exit the app and open it again. This kept stored subtitles on the tested projector. Sign with the same certificate as before.

## Step 3. Connect online features (optional)

### Create the Worker

Use the [Cloudflare dashboard](https://dash.cloudflare.com/). Menu names may change over time.

1. Under **Workers & Pages**, create a Worker.
2. Open **Edit code**, delete the default code, paste all of [`worker.mjs`](worker.mjs), and click **Deploy**.
3. Under **Storage & databases → Workers KV**, create a namespace with any name.
4. In your Worker, go to **Bindings → Add binding → KV namespace** and select that namespace. The variable name must be **`PAIR`**.
5. In your Worker, go to **Settings → Variables and Secrets**, add the values below as **Secrets**, and deploy.

| Name | Needed for | Value |
|---|---|---|
| `TV_TOKEN` | Always | A connection code you make up: 32 or more letters and digits |
| `OS_KEY` | Subtitle search | An API key from [OpenSubtitles](https://www.opensubtitles.com/en/consumers) |
| `OS_AGENT` | Optional | The app name and version registered with OpenSubtitles, e.g. `MyApp v1.0` |
| `OPENAI_API_KEY` | Translation | An [OpenAI](https://platform.openai.com/api-keys) API key |

You can generate a `TV_TOKEN` in PowerShell with the command below. Cloudflare will not show it again, so keep it in a password manager.

```powershell
[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
```

**Check:** open `https://your-worker-address/pair` in a browser. If you see "Connect Premiere Subtitle", the code is deployed.

6. Put the Worker address in `relay` in `TV/local.js` and install again as described in [Update without losing your data](#update-without-losing-your-data).

### Connect with your phone

You don't have to type the long connection code with the remote.

1. In the app, choose **Connection settings → Connect with your phone** to show a QR code.
2. Scan it with your phone, paste your `TV_TOKEN` into the page and approve.
3. When your phone says "Approved", press **OK** on the remote within 5 minutes.

> [!WARNING]
> Approving gives your connection code to the device showing the QR code. **Only approve a QR code on your own screen.**

---

## Using the app

To change the menu language, choose **언어 / Language** in the main menu.

### Add subtitles

**From USB:** create a `Subtitles` folder at the top of the drive, put your SRT files in it, and choose **Copy from USB**. You can remove the drive afterwards.

```text
USB
└─ Subtitles
   ├─ Movie.ko.srt   ← Korean
   └─ Movie.en.srt   ← English (same name = one movie)
```

- Files must be UTF-8 and 5 MB or less. Subfolders are not searched.
- If the name has no `.ko` or `.en`, the app asks for the language.

**Online:** choose **Search subtitles online** and enter the original English title and release year. Downloads are stored on the device and work offline from then on.

### Watch a movie

1. Start the movie on the UB420.
2. In **Choose subtitles**, select the movie, then **Show subtitles in sync with the movie**.

| Remote | While watching |
|---|---|
| ◀ ▶ | Subtitles 0.1 s later / earlier |
| ▲ ▼ | Subtitles 1 s earlier / later |
| OK or RETURN | Playback menu (sync offset, language, style, main menu) |

### Change the subtitle style

Choose **Subtitle style** in the main or playback menu. Adjust with ◀ ▶ while watching the sample. Changes are saved right away and apply to all movies.

![Subtitle style menu](docs/en/look.png)

### Translate

Open a movie that only has English subtitles and choose **Translate English → Korean**. You can stop and resume. The subtitle text is sent through your Worker to OpenAI, and you are charged for it.

### Back up and restore

- **Back up:** **Back up to USB** saves your subtitles (SRT) and settings to a `PremiereBackup` folder. Existing subtitles are never overwritten.
- **Restore:** choose the `PremiereBackup` folder in **Copy from USB**.
- **Settings included:** sync offset, subtitle language and last position for each movie, plus the subtitle style. Restoring does not replace a style you have already changed.
- **Not included:** the Worker connection and the UB420's IP address, so your connection code never ends up on the USB drive.

## Troubleshooting

| Problem | What to check |
|---|---|
| Stays on "Waiting for UB420" | Is the player on, on the same router, and is the IP address right? You can also change it in **Connection settings → Enter manually**. If the player has a setting that allows remote control over the network, turn it on. |
| No picture | The app opens the first HDMI source it finds. Unplug other HDMI devices and restart the app. |
| Installation fails | Check the PC address entered in developer mode and the DUID in your certificate. |
| Subtitles are off by a constant amount | Adjust with the arrow keys. The offset is saved for that movie. |
| Subtitles drift more and more | They were made for a different edition or frame rate. Try another file. |
| "Convert this file to UTF-8" | Open the SRT in Notepad and use **Save as → Encoding: UTF-8**. |
| "Wrong connection code" | The code does not match the Worker's `TV_TOKEN`. |
| "Bind a KV namespace named PAIR" | The KV binding is missing or has another name. Also check that you deployed after changing it. |
| "opensubtitles.com HTTP 401 / 403" | `OS_KEY` is wrong or not allowed. |
| "opensubtitles.com HTTP 429" | Too many requests. Wait and try again. |
| "No match" | Check the original English title and year, and leave the edition empty. |

## Good to know

- The UB420 does not report movie titles, so you choose the subtitles yourself.
- Deleting the app can also delete stored subtitles. Back up to USB first.
- The connection code is stored unencrypted on the device. If it may have leaked, change `TV_TOKEN` and connect again.
- Only use subtitles you have the right to use.
- This is an unofficial personal project, not affiliated with Samsung, Panasonic, OpenSubtitles or OpenAI.

## Coming from v1.0.0

This version is a rewrite with a different app ID, so it installs next to v1.0.0 instead of replacing it. Your `Subtitles` folder on USB works as is: use **Copy from USB**. Offsets and settings are not carried over, and text color, line spacing and outline settings are not available. You can delete the old app from the device when you no longer need it.

## For developers

| File | Purpose |
|---|---|
| `TV/player.js` | HDMI, UB420 connection, sync and subtitle display |
| `TV/library.js` | Menus, storage, USB, online search and QR pairing |
| `TV/lang.js` | Menu text in Korean and English |
| `TV/local.example.js` | Example personal settings. `local.js` is ignored by Git. |
| `worker.mjs` | Cloudflare Worker |
| `test-tv.cjs`, `test-worker.mjs` | Mock tests that need no device or internet |

Run with Node.js 22 or later. There is nothing to install.

```sh
node test-tv.cjs
node test-worker.mjs
```

## Feedback and Contributions

This project was developed and tested on my personal home theater setup.

If you successfully run PremiereSubtitle on another Samsung TV, projector, or Panasonic Blu-ray player, please share your device model and firmware version through GitHub Issues.

Bug reports, compatibility reports, feature suggestions, and contributions are welcome.

If you find this project useful, consider giving it a star!

## License

[MIT](LICENSE). Third-party tools and trademarks remain subject to their own terms.
