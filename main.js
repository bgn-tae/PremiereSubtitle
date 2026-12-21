
/* ========================================
   PremiereSubtitle
   v1.0.0
   ======================================== */

var bdIP = "192.168.1.100";

var BD_URL =
    "http://" + bdIP + "/WAN/dvdr/dvdr_ctrl.cgi";

var ipMenuOpen = false;
var ipParts = [192, 168, 1, 100];
var ipIndex = 0;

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
var loadStatus = "";
var moviePairs = Object.create(null);
var movieNames = [];
var movieIndex = 0;
var menuOpen = false;
var settingsOpen = false;
var settingsIndex = 0;
var fontSizeEN = 44;
var fontSizeKO = 42;
var subtitleBottom = 6;
var subtitleGap = 12;
var subtitleColors = [
    { name: "White", value: "#FFFFFF" },
    { name: "Light Yellow", value: "#FFFFAA" },
    { name: "Yellow", value: "#FFFF00" },
    { name: "Cyan", value: "#00FFFF" },
    { name: "Green", value: "#90EE90" },
    { name: "Orange", value: "#FFB347" }
];

var colorIndexEN = 0;
var colorIndexKO = 1;
var outlineThickness = 2;
var backgroundOpacity = 0;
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
    loadSettings();
    applySubtitleStyle();
    updateStatus();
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

function pollBluRay() {
    var xhr = new XMLHttpRequest();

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
        setTimeout(pollBluRay, bdPollInterval);
    };

    xhr.send("cCMD_PST.x=0");
}

function startBluRaySync() {
    try {
        tizen.websetting.setUserAgentString(
            "MEI-LAN-REMOTE-CALL",
            function () {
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
    updateBDConnectionNotice();
    applySubtitleStyle();

    if (settingsOpen &&
        settingsIndex >= 3 &&
        settingsIndex <= 10) {

        renderSubtitlePreview();
        updateStatus();
        return;
    }
    var en = "";
    var ko = "";

    var canRender = loaded && !menuOpen && !settingsOpen &&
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
        "PremiereSubtitle v1.0.0\n" +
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

function startSubtitleEngine() {
    loadStatus = "Scanning USB...";
    setInterval(renderSubtitles, subtitleInterval);
    loadUSBSubtitles();
}

// ========================================
// Remote Control
// ========================================

document.addEventListener("keydown", function (event) {
    if (ipMenuOpen) {
        handleIPKey(event);
        return;
    }

    if (settingsOpen) {
        handleSettingsKey(event);
        return;
    }

    if (settingsOpen) {
        handleSettingsKey(event);
        return;
    }
    if (event.keyCode === 10009 || event.keyCode === 27) {
        event.preventDefault();
        if (usbBusy) return;
        if (menuOpen && loaded) { menuOpen = false; drawMovieMenu(); }
        else if (!menuOpen || !loaded) { loadUSBSubtitles(); }
        renderSubtitles();
        return;
    }
    if (menuOpen) {
        event.preventDefault();
        if (usbBusy) return;
        if (event.keyCode === 38 && movieNames.length) movieIndex = (movieIndex + movieNames.length - 1) % movieNames.length;
        else if (event.keyCode === 40 && movieNames.length) movieIndex = (movieIndex + 1) % movieNames.length;
        else if (event.keyCode === 13) {
            if (movieNames.length) selectMovie(movieNames[movieIndex]);
            else loadUSBSubtitles();
            return;
        }
        drawMovieMenu();
        return;
    }
    if (!loaded) return;

    switch (event.keyCode) {

        // OK: Open settings menu
        case 13:
            settingsOpen = true;
            settingsIndex = 0;
            drawSettingsMenu();
            break;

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

        // RED: Subtitle mode
        case 403:
            if (subtitleMode === "DUAL") {
                subtitleMode = "KO";
            } else if (subtitleMode === "KO") {
                subtitleMode = "EN";
            } else {
                subtitleMode = "DUAL";
            }
            break;

        // GREEN: Reset offset
        case 404:
            offset = 0;
            break;

        // YELLOW: Show / Hide status
        case 405:
            showStatus = !showStatus;
            break;

        default:
            return;
    }

    offset = Math.round(offset * 10) / 10;

    saveSettings();
    saveMovieOffset();

    event.preventDefault();
    renderSubtitles();
});

// ========================================
// Register Additional Remote Keys
// ========================================

try {
    var keys = [
        "ColorF0Red",
        "ColorF1Green",
        "ColorF2Yellow",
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
// Test09-4 - USB Subtitle Loader
// ========================================

function drawMovieMenu() {
    var panel = document.getElementById("movie-menu");

    panel.style.cssText =
        "position:fixed;" +
        "top:10%;left:18%;width:64%;" +
        "box-sizing:border-box;" +
        "padding:30px;" +
        "background:rgba(15,20,29,0.96);" +
        "border:1px solid #394657;" +
        "border-radius:16px;" +
        "font-family:Arial,sans-serif;" +
        "color:white;" +
        "z-index:10;";

    panel.style.display =
        menuOpen ? "block" : "none";

    if (!menuOpen) return;

    panel.innerHTML = "";

    function addText(text, style) {
        var element = document.createElement("div");
        element.textContent = text;
        element.style.cssText = style;
        panel.appendChild(element);
        return element;
    }

    addText(
        "PremiereSubtitle",
        "font-size:38px;font-weight:bold;"
    );

    addText(
        "SELECT MOVIE · USB LIBRARY",
        "font-size:18px;color:#9CA3AF;" +
        "letter-spacing:2px;margin:8px 0 20px;"
    );

    addText(
        menuMessage,
        "font-size:22px;color:#A9C8ED;" +
        "margin-bottom:16px;"
    );

    var visibleCount = 7;

    var first = Math.max(
        0,
        Math.min(
            movieIndex - 3,
            movieNames.length - visibleCount
        )
    );

    movieNames.slice(first, first + visibleCount)
        .forEach(function (name, i) {

        var index = first + i;
        var selected = index === movieIndex;

        var row = document.createElement("div");

        row.style.cssText =
            "padding:12px 18px;" +
            "margin:5px 0;" +
            "border-radius:8px;" +
            "background:" +
            (selected ? "#28558A" : "#202733") +
            ";";

        var title = document.createElement("div");

        title.style.cssText =
            "font-size:28px;font-weight:bold;" +
            "overflow:hidden;text-overflow:ellipsis;" +
            "white-space:nowrap;";

        title.textContent =
            (selected ? "▶  " : "") + name;

        row.appendChild(title);

        var detail = document.createElement("div");

        var savedOffset = loadMovieOffset(name);

        detail.style.cssText =
            "font-size:18px;color:#B8C1CE;" +
            "margin-top:5px;";

        detail.textContent =
            "EN + KO  |  Offset " +
            (savedOffset > 0 ? "+" : "") +
            savedOffset.toFixed(1) + "s" +
            (name === currentMovie ?
                "  |  Current Movie" : "");

        row.appendChild(detail);
        panel.appendChild(row);
    });

    addText(
        movieNames.length ?
            (movieIndex + 1) + " / " +
            movieNames.length + " Movies" :
            "No movies found",

        "font-size:20px;color:#9CA3AF;" +
        "text-align:center;margin-top:18px;"
    );

    addText(
        "▲ ▼ Navigate    OK Select    RETURN Back",
        "font-size:20px;color:#B8C1CE;" +
        "text-align:center;margin-top:15px;" +
        "border-top:1px solid #394657;" +
        "padding-top:15px;"
    );
}

function usbError(message) {
    usbBusy = false;
    menuMessage = "USB ERROR: " + message + " | OK: retry";
    loadStatus = "USB ERROR: " + message;
    menuOpen = true;
    drawMovieMenu();
    updateStatus();
}

function loadUSBSubtitles() {
    if (usbBusy) return;
    usbBusy = true;
    menuOpen = true;
    movieNames = [];
    movieIndex = 0;
    menuMessage = "Scanning USB...";
    drawMovieMenu();
    tizen.filesystem.listStorages(function (storages) {
        for (var i = 0; i < storages.length; i++) {
            if (storages[i].type === "EXTERNAL" && storages[i].state === "MOUNTED") {
                scanUSB(storages[i].label);
                return;
            }
        }
        usbError("No mounted USB storage");
    }, function(error) { usbError(error.message); });
}

function scanUSB(label) {
    tizen.filesystem.resolve(label + "/Subtitles", function(directory) {
        directory.listFiles(function(files) {
            moviePairs = Object.create(null);
            files.forEach(function(file) {
                if (!file.isFile) return;
                var match = file.name.match(/^(.+)\.(en|ko)\.srt$/i);
                if (!match) return;
                var name = match[1];
                if (!moviePairs[name]) moviePairs[name] = {};
                moviePairs[name][match[2].toLowerCase()] = file;
            });
            movieNames = Object.keys(moviePairs).filter(function(name) {
                return moviePairs[name].en && moviePairs[name].ko;
            }).sort();
            if (!movieNames.length) { usbError("No matching subtitle pair"); return; }
            movieIndex = Math.max(0, movieNames.indexOf(currentMovie));
            usbBusy = false;
            menuMessage = "Select a movie";
            drawMovieMenu();
        }, function(error) { usbError(error.message); });
    }, function(error) { usbError(error.message); }, "r");
}

function selectMovie(name) {
    usbBusy = true;
    menuMessage = "Loading: " + name;
    drawMovieMenu();
    readUSBSubtitle(moviePairs[name].en, function(enData) {
        readUSBSubtitle(moviePairs[name].ko, function(koData) {
            var enCues = parseSRT(enData);
            var koCues = parseSRT(koData);
            if (!enCues.length || !koCues.length) { usbError("Empty or invalid SRT"); return; }
            subtitlesEN = enCues;
            subtitlesKO = koCues;
            currentMovie = name;
            offset = loadMovieOffset(name);
            syncMode = "AUTO";
            loaded = true;
            usbBusy = false;
            menuOpen = false;
            loadStatus = "USB SRT READY\nMovie: " + name + "\nPairs found: " + movieNames.length;
            drawMovieMenu();
            renderSubtitles();
        });
    });
}

function readUSBSubtitle(file, callback) {
    file.readAsText(callback, function(error) {
        usbError(file.name + ": " + error.message);
    }, "UTF-8");
}

var okPressStart = 0;

document.addEventListener("keydown", function (event) {
    if (event.keyCode !== 13 || menuOpen || !loaded) {
        return;
    }

    if (okPressStart === 0) {
        okPressStart = Date.now();
    }
});

document.addEventListener("keyup", function (event) {
    if (event.keyCode !== 13 || okPressStart === 0) {
        return;
    }

    var duration = Date.now() - okPressStart;
    okPressStart = 0;

});

// ========================================
// Test11-2 - Settings Menu
// ========================================

function drawSettingsMenu() {
    var panel = document.getElementById("settings-menu");

    if (!panel) {
        panel = document.createElement("div");
        panel.id = "settings-menu";
        document.body.appendChild(panel);
    }

    panel.style.cssText =
        "position:fixed;" +
        "top:5%;left:3%;width:38%;" +
        "box-sizing:border-box;" +
        "padding:24px;" +
        "background:rgba(15,20,29,0.96);" +
        "border:1px solid #394657;" +
        "border-radius:16px;" +
        "font-family:Arial,sans-serif;" +
        "font-size:24px;" +
        "color:white;" +
        "z-index:9999;";

    panel.style.display =
        settingsOpen ? "block" : "none";

    if (!settingsOpen) return;

    var items = [
        ["Subtitle Language", subtitleMode],
        ["Sync Mode", syncMode],
        ["Sync Offset",
            (offset > 0 ? "+" : "") +
            offset.toFixed(1) + " s"],
        ["English Font Size", fontSizeEN + " px"],
        ["Korean Font Size", fontSizeKO + " px"],
        ["Subtitle Position", subtitleBottom + "%"],
        ["Subtitle Gap", subtitleGap + " px"],
        ["English Color",
            subtitleColors[colorIndexEN].name],
        ["Korean Color",
            subtitleColors[colorIndexKO].name],
        ["Outline Thickness", outlineThickness + " px"],
        ["Background Opacity", backgroundOpacity + "%"],
        ["Debug Status", showStatus ? "ON" : "OFF"],
        ["Blu-ray IP", bdIP],
        ["Select Movie", ""],
        ["Resume Movie", ""],
        ["Reset Subtitle Settings", ""],
        ["Exit PremiereSubtitle", ""]
    ];

    var html =
        '<div style="font-size:34px;font-weight:bold;">' +
        'PremiereSubtitle</div>' +

        '<div style="font-size:16px;color:#9CA3AF;' +
        'letter-spacing:2px;margin-top:5px;">' +
        'SUBTITLE SETTINGS</div>' +

        '<div style="height:1px;background:#394657;' +
        'margin:16px 0;"></div>';

    var visibleCount = 9;

    var first = Math.max(
        0,
        Math.min(
            settingsIndex - 4,
            items.length - visibleCount
        )
    );

    items.slice(first, first + visibleCount)
        .forEach(function (item, i) {

        var index = first + i;
        var selected = index === settingsIndex;

        var value = item[1];

        if (selected && value && index < 12) {
            value = "◀ " + value + " ▶";
        }

        html +=
            '<div style="' +
            'display:flex;' +
            'justify-content:space-between;' +
            'align-items:center;' +
            'padding:10px 12px;' +
            'margin:3px 0;' +
            'border-radius:7px;' +
            'background:' +
            (selected ? "#28558A" : "transparent") +
            ';">' +

            '<span>' + item[0] + '</span>' +

            '<span style="color:' +
            (selected ? "#FFFFFF" : "#A9C8ED") +
            ';font-weight:bold;font-size:22px;">' +
            value +
            '</span></div>';
    });

    html +=
        '<div style="text-align:center;' +
        'color:#9CA3AF;font-size:18px;' +
        'margin-top:12px;">' +

        (first > 0 ? "▲ " : "") +
        (settingsIndex + 1) + " / " + items.length +
        (first + visibleCount < items.length ?
            " ▼" : "") +

        '</div>' +

        '<div style="height:1px;background:#394657;' +
        'margin:16px 0;"></div>' +

        '<div style="text-align:center;' +
        'font-size:18px;color:#B8C1CE;' +
        'line-height:1.6;">' +

        '▲ ▼ Navigate &nbsp; ◀ ▶ Adjust<br>' +
        'OK Select &nbsp; RETURN Close' +

        '</div>';

    panel.innerHTML = html;
}

function handleSettingsKey(event) {
    var key = event.keyCode;
    var count = 17;

    event.preventDefault();

    if (key === 10009 || key === 27) {
        settingsOpen = false;

    } else if (key === 38) {
        settingsIndex =
            (settingsIndex + count - 1) % count;

    } else if (key === 40) {
        settingsIndex =
            (settingsIndex + 1) % count;

    } else if (key === 37 ||
               key === 39 ||
               key === 13) {

        var direction = key === 37 ? -1 : 1;
        var colorCount = subtitleColors.length;

        switch (settingsIndex) {
            case 0:
                var modes = ["DUAL", "KO", "EN", "OFF"];
                var index = modes.indexOf(subtitleMode);

                subtitleMode = modes[
                    (index + direction + modes.length)
                    % modes.length
                ];
                break;

            case 1:
                toggleSyncMode();
                break;

            case 2:
                offset += direction * 0.1;
                offset = Math.round(offset * 10) / 10;
                saveMovieOffset();
                break;

            case 3:
                fontSizeEN = Math.max(20,
                    Math.min(80,
                        fontSizeEN + direction * 2));
                break;

            case 4:
                fontSizeKO = Math.max(20,
                    Math.min(80,
                        fontSizeKO + direction * 2));
                break;

            case 5:
                subtitleBottom = Math.max(0,
                    Math.min(40,
                        subtitleBottom + direction));
                break;

            case 6:
                subtitleGap = Math.max(0,
                    Math.min(40,
                        subtitleGap + direction * 2));
                break;

            case 7:
                colorIndexEN =
                    (colorIndexEN + direction + colorCount)
                    % colorCount;
                break;

            case 8:
                colorIndexKO =
                    (colorIndexKO + direction + colorCount)
                    % colorCount;
                break;

            case 9:
                outlineThickness = Math.max(0,
                    Math.min(6,
                        outlineThickness + direction));
                break;

            case 10:
                backgroundOpacity = Math.max(0,
                    Math.min(100,
                        backgroundOpacity + direction * 10));
                break;

            case 11:
                showStatus = !showStatus;
                break;

            case 12:
                if (key === 13) {
                    openIPMenu();
                }
                break;

            case 13:
                if (key === 13) {
                    settingsOpen = false;
                    loadUSBSubtitles();
                }
                break;

            case 14:
                if (key === 13) {
                    settingsOpen = false;
                }
                break;

            case 15:
                if (key === 13) {
                    resetSubtitleSettings();
                }
                break;

            case 16:
                if (key === 13) {
                    tizen.application
                        .getCurrentApplication().exit();
                    return;
                }
                break;
        }
    }

    saveSettings();
    applySubtitleStyle();
    drawSettingsMenu();
    renderSubtitles();
}

function applySubtitleStyle() {
    var en = document.getElementById("subtitle-en");
    var ko = document.getElementById("subtitle-ko");
    var container =
        document.getElementById("subtitle-container");

    en.style.fontSize = fontSizeEN + "px";
    ko.style.fontSize = fontSizeKO + "px";

    container.style.bottom = subtitleBottom + "%";
    en.style.marginBottom = subtitleGap + "px";

    en.style.color =
        subtitleColors[colorIndexEN].value;

    ko.style.color =
        subtitleColors[colorIndexKO].value;

    var t = outlineThickness;

    var shadow = t === 0 ? "none" : [
        -t + "px " + -t + "px 2px black",
         t + "px " + -t + "px 2px black",
        -t + "px " +  t + "px 2px black",
         t + "px " +  t + "px 2px black"
    ].join(",");

    en.style.textShadow = shadow;
    ko.style.textShadow = shadow;

    var background =
        "rgba(0,0,0," +
        backgroundOpacity / 100 + ")";

    en.style.backgroundColor = background;
    ko.style.backgroundColor = background;
}

function renderSubtitlePreview() {
    var en = document.getElementById("subtitle-en");
    var ko = document.getElementById("subtitle-ko");

    en.textContent = "This is an English subtitle.";
    ko.textContent = "한글 자막 미리보기입니다.";

    en.style.display =
        (subtitleMode === "DUAL" ||
         subtitleMode === "EN") ? "block" : "none";

    ko.style.display =
        (subtitleMode === "DUAL" ||
         subtitleMode === "KO") ? "block" : "none";
}

// ========================================
// Test11-5 - Persistent Settings
// ========================================

var SETTINGS_KEY = "PremiereSubtitle.Settings.v1";

function saveSettings() {
    var settings = {
        subtitleMode: subtitleMode,
        fontSizeEN: fontSizeEN,
        fontSizeKO: fontSizeKO,
        subtitleBottom: subtitleBottom,
        subtitleGap: subtitleGap,
        colorIndexEN: colorIndexEN,
        colorIndexKO: colorIndexKO,
        outlineThickness: outlineThickness,
        backgroundOpacity: backgroundOpacity,
        showStatus: showStatus,
        bdIP: bdIP
    };

    try {
        localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify(settings)
        );
    } catch (e) {
        console.log("Settings save failed: " + e.message);
    }
}

function loadSettings() {
    try {
        var data = localStorage.getItem(SETTINGS_KEY);

        if (!data) return;

        var s = JSON.parse(data);

        if (typeof s.bdIP === "string") {
            var parts = s.bdIP.split(".");

            var validIP = parts.length === 4 &&
                parts.every(function (part) {
                    return /^\d{1,3}$/.test(part) &&
                        Number(part) <= 255;
                });

            if (validIP) {
                bdIP = parts.map(Number).join(".");

                BD_URL =
                    "http://" + bdIP +
                    "/WAN/dvdr/dvdr_ctrl.cgi";
            }
        }

        function validNumber(value, min, max, fallback) {
            if (typeof value !== "number" ||
                !isFinite(value)) {
                return fallback;
            }

            return Math.round(
                Math.max(min, Math.min(max, value))
            );
        }

        if (["DUAL", "KO", "EN", "OFF"]
            .indexOf(s.subtitleMode) !== -1) {
            subtitleMode = s.subtitleMode;
        }

        fontSizeEN = validNumber(
            s.fontSizeEN, 20, 80, 44);

        fontSizeKO = validNumber(
            s.fontSizeKO, 20, 80, 42);

        subtitleBottom = validNumber(
            s.subtitleBottom, 0, 40, 6);

        subtitleGap = validNumber(
            s.subtitleGap, 0, 40, 12);

        colorIndexEN = validNumber(
            s.colorIndexEN, 0,
            subtitleColors.length - 1, 0);

        colorIndexKO = validNumber(
            s.colorIndexKO, 0,
            subtitleColors.length - 1, 1);

        outlineThickness = validNumber(
            s.outlineThickness, 0, 6, 2);

        backgroundOpacity = validNumber(
            s.backgroundOpacity, 0, 100, 0);

        if (typeof s.showStatus === "boolean") {
            showStatus = s.showStatus;
        }

    } catch (e) {
        console.log("Settings load failed: " + e.message);
    }
}

// ========================================
// Test11-6 - Movie Offset Storage
// ========================================

var OFFSET_KEY = "PremiereSubtitle.MovieOffsets.v1";

function getMovieOffsets() {
    try {
        var data = localStorage.getItem(OFFSET_KEY);

        return data ? JSON.parse(data) : {};
    } catch (e) {
        return {};
    }
}

function saveMovieOffset() {
    if (!currentMovie || !loaded) return;

    try {
        var offsets = getMovieOffsets();

        offsets[currentMovie] =
            Math.round(offset * 10) / 10;

        localStorage.setItem(
            OFFSET_KEY,
            JSON.stringify(offsets)
        );

    } catch (e) {
        console.log("Offset save failed: " + e.message);
    }
}

function loadMovieOffset(name) {
    try {
        var offsets = getMovieOffsets();

        var value = offsets[name];

        if (typeof value === "number" &&
            isFinite(value)) {
            return Math.round(value * 10) / 10;
        }

    } catch (e) {
        console.log("Offset load failed: " + e.message);
    }

    return 0;
}

// ========================================
// Test11-7 - Blu-ray IP Settings
// ========================================

function openIPMenu() {
    ipParts = bdIP.split(".").map(Number);
    ipIndex = 3;
    ipMenuOpen = true;

    drawIPMenu();
}

function drawIPMenu() {
    var panel = document.getElementById("ip-menu");

    if (!panel) {
        panel = document.createElement("div");
        panel.id = "ip-menu";

        panel.style.cssText =
            "position:fixed;" +
            "top:25%;left:20%;width:60%;" +
            "box-sizing:border-box;" +
            "background:rgba(15,18,25,0.98);" +
            "color:white;padding:40px;" +
            "text-align:center;" +
            "border-radius:15px;" +
            "font-size:30px;" +
            "z-index:10000;";

        document.body.appendChild(panel);
    }

    panel.style.display =
        ipMenuOpen ? "block" : "none";

    if (!ipMenuOpen) return;

    var html = "<h2>Blu-ray IP Address</h2>";

    for (var i = 0; i < 4; i++) {
        if (i > 0) html += " . ";

        html +=
            '<span style="' +
            'display:inline-block;' +
            'min-width:90px;padding:15px;' +
            'font-size:42px;' +
            'background:' +
            (i === ipIndex ? "#305b90" : "#292d35") +
            ';">' +
            ipParts[i] +
            '</span>';
    }

    html +=
        '<p style="font-size:22px;color:#aaaaaa;">' +
        'LEFT/RIGHT: Select | UP/DOWN: Adjust' +
        '<br>OK: Save | RETURN: Cancel</p>';

    panel.innerHTML = html;
}

function handleIPKey(event) {
    var key = event.keyCode;

    event.preventDefault();

    switch (key) {
        case 37:
            ipIndex = (ipIndex + 3) % 4;
            break;

        case 39:
            ipIndex = (ipIndex + 1) % 4;
            break;

        case 38:
            ipParts[ipIndex] =
                (ipParts[ipIndex] + 1) % 256;
            break;

        case 40:
            ipParts[ipIndex] =
                (ipParts[ipIndex] + 255) % 256;
            break;

        case 13:
            bdIP = ipParts.join(".");

            BD_URL =
                "http://" + bdIP +
                "/WAN/dvdr/dvdr_ctrl.cgi";

            bdConnected = false;
            bdError = "";

            saveSettings();

            ipMenuOpen = false;
            break;

        case 10009:
        case 27:
            ipMenuOpen = false;
            break;
    }

    drawIPMenu();
    drawSettingsMenu();
    renderSubtitles();
}

var lastBDConnection = null;
var bdNoticeTimer = null;

function updateBDConnectionNotice() {
    if (lastBDConnection === bdConnected) return;

    lastBDConnection = bdConnected;

    var panel = document.getElementById("bd-notice");

    if (!panel) {
        panel = document.createElement("div");
        panel.id = "bd-notice";

        panel.style.cssText =
            "position:fixed;" +
            "top:25px;right:25px;" +
            "padding:12px 20px;" +
            "background:rgba(0,0,0,0.85);" +
            "border-radius:8px;" +
            "font-size:24px;" +
            "z-index:10001;";

        document.body.appendChild(panel);
    }

    clearTimeout(bdNoticeTimer);

    panel.style.display = "block";

    if (bdConnected) {
        panel.style.color = "#90EE90";
        panel.textContent = "Blu-ray connected";

        bdNoticeTimer = setTimeout(function () {
            panel.style.display = "none";
        }, 3000);

    } else {
        panel.style.color = "#FFB347";
        panel.textContent = "Blu-ray disconnected";
    }
}

function resetSubtitleSettings() {
    subtitleMode = "DUAL";

    fontSizeEN = 44;
    fontSizeKO = 42;

    subtitleBottom = 6;
    subtitleGap = 12;

    colorIndexEN = 0;
    colorIndexKO = 1;

    outlineThickness = 2;
    backgroundOpacity = 0;

    saveSettings();
    applySubtitleStyle();
}