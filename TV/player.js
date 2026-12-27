
/* ========================================
   PremiereSubtitle
   Test10 - Movie Selection
   ======================================== */

// Personal defaults come from local.js, which is not in the repository.
var LOCAL = window.PL_LOCAL || {};
var BD_URL = "http://" + (LOCAL.playerIp || "192.168.0.10") +
    "/WAN/dvdr/dvdr_ctrl.cgi";

var bdPollInterval = 1000;
var subtitleInterval = 100;

// ========================================
// Global Variables
// ========================================

var subtitlesKO = [];
var subtitlesEN = [];

var syncMode = "AUTO";
var subtitleMode = "DUAL";

var offset = 0;
var loaded = false;

var startTime = 0;
var paused = true;
var pausedTime = 0;

var bdState = 0;
var bdTime = 0;
var bdConnected = false;
var bdLastUpdate = 0;
var bdAnchorTime = 0;
var bdError = "";

var showStatus = false;
var previewSubtitles = false;
var loadStatus = "";
var moviePairs = Object.create(null);
var movieNames = [];
var movieIndex = 0;
var menuOpen = false;
var usbBusy = false;
var currentMovie = "";
var menuMessage = "";

// ========================================
// HDMI Overlay
// ========================================

function log(msg) {
    document.getElementById("status").textContent +=
        "\n" + msg;
}

function fail(error) {
    log("ERROR: " + error.name + " - " + error.message);
}

window.onload = function () {
    try {
        tizen.tvwindow.show(
            function () {
                tizen.systeminfo.getPropertyValue(
                    "VIDEOSOURCE",
                    function (info) {
                        var sources = info.connected;

                        for (var i = 0; i < sources.length; i++) {
                            if (sources[i].type === "HDMI") {
                                tizen.tvwindow.setSource(
                                    sources[i],
                                    function () {
                                        log("SOURCE SUCCESS");
                                    },
                                    fail,
                                    "MAIN"
                                );
                                return;
                            }
                        }

                        log("No HDMI found");
                    },
                    fail
                );
            },
            fail,
            ["0px", "0px", "100%", "100%"],
            "MAIN",
            "BEHIND"
        );

    } catch (error) {
        fail(error);
    }

    setTimeout(startSubtitleEngine, 3000);
    setTimeout(startBluRaySync, 5000);
};

// ========================================
// SRT Parser
// ========================================

function parseSRT(data) {
    data = data.replace(/^\uFEFF/, "");
    data = data.replace(/\r\n/g, "\n");
    data = data.replace(/\r/g, "\n");

    var blocks = data.trim().split(/\n\s*\n/);
    var subtitles = [];

    function toSeconds(time) {
        var p = time.split(/[:,.]/);

        return Number(p[0]) * 3600 +
               Number(p[1]) * 60 +
               Number(p[2]) +
               Number(p[3]) / 1000;
    }

    blocks.forEach(function (block) {
        var lines = block.split("\n");

        var timeIndex = -1;

        for (var i = 0; i < lines.length; i++) {
            if (lines[i].indexOf("-->") !== -1) {
                timeIndex = i;
                break;
            }
        }

        if (timeIndex === -1) return;

        var match = lines[timeIndex].match(
            /(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/
        );

        if (!match) return;

        var start = toSeconds(match[1]);
        var end = toSeconds(match[2]);

        if (!isFinite(start) ||
            !isFinite(end) ||
            end <= start) return;

        subtitles.push({
            start: start,
            end: end,
            text: lines.slice(timeIndex + 1)
                .join("\n")
                .replace(/<\/?[^>]+>/g, "")
        });
    });

    subtitles.sort(function (a, b) {
        return a.start - b.start;
    });

    return subtitles;
}

// ========================================
// SRT File Loader
// ========================================

// ========================================
// Panasonic Network API
// ========================================

var videoOnly=false, pollTimer=null, playerRequest=null, syncReady=false;
function pollBluRay() {
    if (videoOnly || playerRequest || pollTimer!==null) return;
    var xhr = playerRequest = new XMLHttpRequest();

    var requestTime = Date.now();

    xhr.open("POST", BD_URL, true);
    xhr.timeout = 3000;

    xhr.setRequestHeader(
        "Content-Type",
        "application/x-www-form-urlencoded"
    );

    xhr.onload = function () {
        try {
            var lines = xhr.responseText
                .trim()
                .split(/\r?\n/);

            if (xhr.status !== 200 ||
                lines.length < 2 ||
                lines[0].split(",")[0] !== "00") {
                throw new Error("Invalid response");
            }

            var fields = lines[1].split(",");

            if (fields.length < 2 ||
                fields[0].trim() === "" ||
                fields[1].trim() === "") {
                throw new Error("Missing player data");
            }

            var state = Number(fields[0]);
            var time = Number(fields[1]);

            if (!isFinite(time) ||
                time < 0 ||
                [0, 1, 2].indexOf(state) === -1) {
                throw new Error("Invalid player data");
            }

            var now = Date.now();
            var latency = (now - requestTime) / 1000;

            bdState = state;
            bdTime = time;
            bdLastUpdate = now;

            // Approximate network latency compensation.
            bdAnchorTime = time;

            if (state === 1) {
                bdAnchorTime += Math.min(latency / 2, 0.5);
            }

            bdConnected = true;
            bdError = "";

        } catch (e) {
            bdConnected = false;
            bdError = e.message;
        }
    };

    xhr.onerror = function () {
        bdConnected = false;
        bdError = "Network error";
    };

    xhr.ontimeout = function () {
        bdConnected = false;
        bdError = "Timeout";
    };

    xhr.onloadend = function () {
        if (playerRequest !== xhr) return;
        playerRequest=null;
        if (!videoOnly) pollTimer=setTimeout(function(){pollTimer=null;pollBluRay()},bdPollInterval);
    };

    xhr.send("cCMD_PST.x=0");
}

function startBluRaySync() {
    try {
        tizen.websetting.setUserAgentString(
            "MEI-LAN-REMOTE-CALL",
            function () {
                syncReady=true;
                pollBluRay();
            },
            function (error) {
                bdError = error.message;
            }
        );

    } catch (e) {
        bdError = e.message;
    }
}

// ========================================
// Auto / Manual Clock
// ========================================

function getAutoTime() {
    if (!bdConnected) {
        return bdTime;
    }

    if (bdState === 1) {
        return bdAnchorTime +
            (Date.now() - bdLastUpdate) / 1000;
    }

    return bdTime;
}

function getManualTime() {
    if (paused) {
        return pausedTime;
    }

    return (Date.now() - startTime) / 1000;
}

function getSubtitleTime() {
    var time;

    if (syncMode === "AUTO") {
        time = getAutoTime();
    } else {
        time = getManualTime();
    }

    return Math.max(0, time + offset);
}

function toggleSyncMode() {
    if (syncMode === "AUTO") {
        pausedTime = getAutoTime();
        paused = bdState !== 1 || !bdConnected;

        startTime = Date.now() -
            pausedTime * 1000;

        syncMode = "MANUAL";

    } else {
        syncMode = "AUTO";
    }
}

function toggleManualPlay() {
    if (paused) {
        startTime = Date.now() -
            pausedTime * 1000;

        paused = false;

    } else {
        pausedTime = getManualTime();
        paused = true;
    }
}

// ========================================
// Subtitle Search
// ========================================

function findSubtitle(subtitles, time) {
    for (var i = 0; i < subtitles.length; i++) {
        if (subtitles[i].start > time) {
            break;
        }

        if (time >= subtitles[i].start &&
            time < subtitles[i].end) {
            return subtitles[i].text;
        }
    }

    return "";
}

// ========================================
// Subtitle Rendering
// ========================================

function renderSubtitles() {
    var en = "";
    var ko = "";

    var canRender = loaded && !menuOpen &&
        (syncMode === "MANUAL" ||
         (bdConnected && bdState !== 0));

    if (canRender) {
        var time = getSubtitleTime();

        if (subtitleMode === "EN" ||
            subtitleMode === "DUAL") {
            en = findSubtitle(subtitlesEN, time);
        }

        if (subtitleMode === "KO" ||
            subtitleMode === "DUAL") {
            ko = findSubtitle(subtitlesKO, time);
        }
    }

    if (previewSubtitles) {
        en = "This is a subtitle preview.";
        ko = "자막 미리보기입니다.";
    }

    var enElement = document.getElementById("subtitle-en");
    var koElement = document.getElementById("subtitle-ko");

    if (enElement.textContent !== en) {
        enElement.textContent = en;
    }

    if (koElement.textContent !== ko) {
        koElement.textContent = ko;
    }

    enElement.style.display = en ? "block" : "none";
    koElement.style.display = ko ? "block" : "none";

    updateStatus();
}

// ========================================
// Debug Status
// ========================================

function formatBDTime(seconds) {
    seconds = Math.max(0, Math.floor(seconds));

    var h = Math.floor(seconds / 3600);
    var m = Math.floor((seconds % 3600) / 60);
    var s = seconds % 60;

    return ("0" + h).slice(-2) + ":" +
           ("0" + m).slice(-2) + ":" +
           ("0" + s).slice(-2);
}

function updateStatus() {
    var stateText = "UNKNOWN";

    if (bdState === 0) stateText = "STOP";
    if (bdState === 1) stateText = "PLAY";
    if (bdState === 2) stateText = "PAUSE";

    var status = document.getElementById("status");

    status.style.display =
        showStatus ? "block" : "none";

    status.textContent =
        "Premiere Subtitle\n" +
        "Sync: " + syncMode + "\n" +
        "Subtitle: " + subtitleMode + "\n" +
        "BD: " + (bdConnected ?
            "CONNECTED" : "DISCONNECTED") + "\n" +
        "State: " + stateText + "\n" +
        "BD Time: " + formatBDTime(bdTime) + "\n" +
        "BD Seconds: " + bdTime + "\n" +
        "Auto Time: " + getAutoTime().toFixed(1) + "\n" +
        "Manual Time: " + getManualTime().toFixed(1) + "\n" +
        "Subtitle Time: " +
            getSubtitleTime().toFixed(1) + "\n" +
        "Offset: " + offset.toFixed(1) + "\n" +
        "KO Cues: " + subtitlesKO.length + "\n" +
        "EN Cues: " + subtitlesEN.length + "\n" +
        loadStatus +
        (bdError ? "\nError: " + bdError : "");
}

// ========================================
// Subtitle Engine Initialization
// ========================================


// "+ 0" turns -0 into 0.
function roundOffset(value) {
    return Math.round(value * 10) / 10 + 0;
}

function playerKey(event) {
    switch (event.keyCode) {

        // LEFT: Delay subtitle by 0.1 sec
        case 37:
            offset -= 0.1;
            break;

        // RIGHT: Advance subtitle by 0.1 sec
        case 39:
            offset += 0.1;
            break;

        // UP: Advance subtitle by 1 sec
        case 38:
            offset += 1.0;
            break;

        // DOWN: Delay subtitle by 1 sec
        case 40:
            offset -= 1.0;
            break;

        // PLAY / PAUSE: Manual clock
        case 10252:
        case 415:
        case 19:
            if (syncMode === "MANUAL") {
                toggleManualPlay();
            }
            break;

        default:
            return;
    }

    offset = roundOffset(offset);

    remember();

    event.preventDefault();
    renderSubtitles();
}

// ========================================
// Register Additional Remote Keys
// ========================================

try {
    var keys = [
        "MediaPlayPause",
        "MediaPlay",
        "MediaPause"
    ];

    keys.forEach(function (key) {
        try {
            tizen.tvinputdevice.registerKey(key);
        } catch (e) {
            // Unsupported key
        }
    });

} catch (e) {
    // Remote registration unavailable
}
// ========================================

