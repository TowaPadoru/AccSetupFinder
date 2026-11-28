(() => {
  "use strict";

  const entries = Array.isArray(window.ACC_SETUP_ENTRIES) ? window.ACC_SETUP_ENTRIES : [];
  const setupData = window.ACC_SETUP_DATA || {};
  const carData = window.ACC_SETUP_CAR_DATA || {};
  const carPhotos = window.ACC_SETUP_CAR_PHOTOS || {};
  const setupMedia = window.ACC_SETUP_MEDIA || {};
  const setupId = new URLSearchParams(window.location.search).get("id");
  const entry = entries.find((item) => item.id === setupId && item.carClass === "GT3");
  const detail = document.querySelector("#setup-detail");
  const notFound = document.querySelector("#setup-not-found");
  let selectedCategoryId = "tyres";
  let revealObserver = null;

  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.classList.add("has-motion");
    revealObserver = new IntersectionObserver((items) => {
      items.forEach((item) => {
        if (!item.isIntersecting) return;
        item.target.classList.add("is-visible");
        revealObserver.unobserve(item.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -4% 0px" });
    document.querySelectorAll(".setup-hero, .setup-files, .site-footer").forEach((element) => {
      element.classList.add("motion-reveal");
      revealObserver.observe(element);
    });
  }

  function fieldLabel(value) {
    const knownLabels = {
      tyrePressure: "Tyre pressure (psi)",
      toe: "Toe (°)",
      casterLF: "Caster LF (°)",
      casterRF: "Caster RF (°)",
      wheelRate: "Wheel rate (N/m)",
      bumpStopRateUp: "Bumpstop rate (N)",
      brakeTorque: "Brake power (%)",
      brakeBias: "Brake bias (%)",
      preload: "Diff preload (Nm)",
      steerRatio: "Steering ratio",
      rideHeight: "Ride height (mm)",
      splitter: "Splitter",
      camber: "Camber (clicks)",
      tC1: "TC",
      tC2: "TC2"
    };
    if (knownLabels[value]) return knownLabels[value];
    return value
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/^e CU/i, "ECU")
      .replace(/^a RB/i, "ARB")
      .replace(/t C([12])/gi, "TC $1")
      .replace(/^./, (letter) => letter.toUpperCase());
  }

  function formatNumber(value) {
    if (typeof value !== "number" || Number.isInteger(value)) return String(value);
    const decimals = Math.abs(value) < 0.01 ? 6 : 2;
    return Number(value.toFixed(decimals)).toString();
  }

  function setupValue(value, key) {
    if (!Array.isArray(value)) return formatNumber(value);
    if (value.length === 2 && value.every((item) => typeof item !== "object")) {
      return key === "brakeDuct"
        ? `Front ${formatNumber(value[0])} · Rear ${formatNumber(value[1])}`
        : value.map(formatNumber).join(" · ");
    }
    return value.map(formatNumber).join(" · ");
  }

  // ACC stores several controls as slider indices. Convert those values for
  // display while keeping the original setup object intact for downloads.
  function getDisplaySetup(source) {
    const data = structuredClone(source);
    const car = carData[data.carName];
    if (!car) return data;

    const alignment = data.basicSetup?.alignment;
    const tyres = data.basicSetup?.tyres;
    const mechanical = data.advancedSetup?.mechanicalBalance;
    const aero = data.advancedSetup?.aeroBalance;

    if (tyres?.tyrePressure) {
      tyres.tyrePressure = tyres.tyrePressure.map((step) => Number((car.tirePressureMin + step / 10).toFixed(1)));
    }
    if (alignment?.toe) {
      alignment.toe = alignment.toe.map((step, index) => Number((step / 100 + car.toeMins[index >> 1]).toFixed(2)));
    }
    if (alignment?.casterLF !== undefined) alignment.casterLF = Number(car.casterFunc(alignment.casterLF).toFixed(1));
    if (alignment?.casterRF !== undefined) alignment.casterRF = Number(car.casterFunc(alignment.casterRF).toFixed(1));
    if (alignment?.steerRatio !== undefined) alignment.steerRatio += car.steeringRatioMin;
    if (data.basicSetup?.electronics?.eCUMap !== undefined) data.basicSetup.electronics.eCUMap += 1;

    if (mechanical?.wheelRate) {
      mechanical.wheelRate = mechanical.wheelRate.map((step, index) => {
        const rate = car.wheelRates[index >> 1]?.[step];
        return rate === undefined ? `Step ${step}` : rate * 1000;
      });
    }
    if (mechanical?.bumpStopRateUp) {
      mechanical.bumpStopRateUp = mechanical.bumpStopRateUp.map((step) => step * 100 + 300);
    }
    if (mechanical?.brakeTorque !== undefined) mechanical.brakeTorque += 80;
    if (mechanical?.brakeBias !== undefined) mechanical.brakeBias = Number((mechanical.brakeBias / 5 + car.brakeBiasMin).toFixed(1));
    if (aero?.rideHeight) {
      aero.rideHeight = [
        aero.rideHeight[0] + car.rideHeightMinFront,
        aero.rideHeight[2] + car.rideHeightMinRear
      ];
    }
    if (aero?.splitter !== undefined) aero.splitter += 1;
    return data;
  }

  function comparisonValues(source) {
    const data = getDisplaySetup(source);
    const groups = [
      ["Tyres", data.basicSetup?.tyres],
      ["Alignment", data.basicSetup?.alignment],
      ["Electronics", data.basicSetup?.electronics],
      ["Fuel & Strategy", data.basicSetup?.strategy],
      ["Mechanical Grip", data.advancedSetup?.mechanicalBalance],
      ["Dampers", data.advancedSetup?.dampers],
      ["Aero", data.advancedSetup?.aeroBalance]
    ];
    const values = new Map();
    const corners = ["FL", "FR", "RL", "RR"];

    function visit(value, group, path) {
      if (value === undefined) return;
      if (Array.isArray(value)) {
        const isPrimitiveArray = value.every((item) => item === null || typeof item !== "object");
        if (isPrimitiveArray) {
          const suffixes = value.length === 4
            ? corners
            : path.at(-1) === "brakeDuct" && value.length === 2
              ? ["Front", "Rear"]
              : value.map((_, index) => String(index + 1));
          value.forEach((item, index) => {
            const label = [...path.map(fieldLabel), suffixes[index]].filter(Boolean).join(" · ");
            values.set(`${group} · ${label}`, formatNumber(item));
          });
          return;
        }
        value.forEach((item, index) => visit(item, group, [...path, `Pit stop ${index + 1}`]));
        return;
      }
      if (value && typeof value === "object") {
        Object.entries(value).forEach(([key, child]) => {
          if (key !== "rodLength") visit(child, group, [...path, key]);
        });
        return;
      }
      const label = [...path.map(fieldLabel)].join(" · ");
      values.set(`${group} · ${label}`, formatNumber(value));
    }

    groups.forEach(([group, fields]) => {
      if (fields) visit(fields, group, []);
    });
    return values;
  }

  function meterFillPercent(key, value) {
    const meterRanges = {
      tC1: 11, tC2: 11, abs: 11, eCUMap: 12, fuelMix: 11, telemetryLaps: 50,
      tyrePressure: 40, tyreCompound: 4, toe: 0.01, camber: 20,
      casterLF: 40, casterRF: 40, steerRatio: 10, wheelRate: 300000,
      bumpStopRateUp: 1000, bumpStopRateDn: 1000, bumpStopWindow: 100,
      bumpSlow: 100, bumpFast: 100, reboundSlow: 100, reboundFast: 100,
      aRBFront: 14, aRBRear: 14, brakeTorque: 100, brakeBias: 100,
      preload: 500, splitter: 10, rearWing: 14, fuel: 120, nPitStops: 5,
      frontBrakePadCompound: 4, rearBrakePadCompound: 4
    };
    const numeric = Number(value);
    const range = meterRanges[key] || Math.max(12, Math.abs(numeric) * 2);
    return Math.max(0, Math.min(100, Math.abs(numeric) / range * 100));
  }

  function makeSetupRow(label, value, key) {
    const row = document.createElement("div");
    row.className = "setup-row";
    const term = document.createElement("div");
    term.className = "setup-row-label";
    term.textContent = label;
    const content = document.createElement("div");
    content.className = "setup-row-value";

    if (typeof value === "number") {
      row.classList.add("setup-control-row");
      const previous = document.createElement("span");
      previous.className = "setup-control-arrow";
      previous.textContent = "‹";
      previous.setAttribute("aria-hidden", "true");
      const meter = document.createElement("span");
      meter.className = "setup-control-meter";
      meter.setAttribute("aria-hidden", "true");
      const fill = document.createElement("span");
      fill.className = "setup-control-meter-fill";
      fill.style.width = `${meterFillPercent(key, value)}%`;
      meter.append(fill);
      content.classList.add("setup-control-value");
      content.textContent = formatNumber(value);
      const next = previous.cloneNode(true);
      next.textContent = "›";
      row.append(term, previous, meter, content, next);
      return row;
    }

    if (Array.isArray(value) && value.length === 4 && value.every((item) => typeof item !== "object")) {
      content.classList.add("corner-values");
      ["FL", "FR", "RL", "RR"].forEach((corner, index) => {
        const cell = document.createElement("div");
        cell.className = "corner-value";
        const header = document.createElement("div");
        header.className = "corner-value-header";
        const cornerLabel = document.createElement("span");
        cornerLabel.className = "corner-position";
        cornerLabel.textContent = corner;
        const number = document.createElement("strong");
        number.textContent = formatNumber(value[index]);
        header.append(cornerLabel, number);
        const control = document.createElement("div");
        control.className = "corner-control";
        control.setAttribute("aria-hidden", "true");
        const previous = document.createElement("span");
        previous.className = "corner-control-arrow";
        previous.textContent = "‹";
        const meter = document.createElement("span");
        meter.className = "corner-control-meter";
        const fill = document.createElement("span");
        fill.className = "corner-control-meter-fill";
        fill.style.width = `${meterFillPercent(key, value[index])}%`;
        meter.append(fill);
        const next = previous.cloneNode(true);
        next.textContent = "›";
        control.append(previous, meter, next);
        cell.append(header, control);
        content.append(cell);
      });
    } else {
      content.textContent = setupValue(value, key);
    }

    row.append(term, content);
    return row;
  }

  function makeSetupGroup(title, values, depth = 0) {
    const section = document.createElement("section");
    section.className = depth === 0 ? "setup-group" : "setup-subgroup";
    const heading = document.createElement(depth === 0 ? "h3" : "h4");
    heading.textContent = fieldLabel(title);
    section.append(heading);

    let list = document.createElement("div");
    list.className = "setup-rows";
    const flushRows = () => {
      if (!list.childElementCount) return;
      section.append(list);
      list = document.createElement("div");
      list.className = "setup-rows";
    };
    const setupEntries = Object.entries(values);
    if (selectedCategoryId === "electronics" && depth === 0) {
      const electronicOrder = ["tC1", "abs", "eCUMap", "telemetryLaps", "tC2", "fuelMix"];
      setupEntries.sort(([first], [second]) => electronicOrder.indexOf(first) - electronicOrder.indexOf(second));
    }
    setupEntries.forEach(([key, value]) => {
      // Rod length is stored in the setup JSON but is not a player-facing
      // setup control in ACC; its raw value is an internal suspension value.
      if (key === "rodLength") return;
      if (Array.isArray(value) && value.length && value.every((item) => item && typeof item === "object")) {
        flushRows();
        value.forEach((item, index) => section.append(makeSetupGroup(`${fieldLabel(key)} ${index + 1}`, item, depth + 1)));
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        flushRows();
        section.append(makeSetupGroup(key, value, depth + 1));
      } else {
        list.append(makeSetupRow(fieldLabel(key), value, key));
      }
    });
    flushRows();
    return section;
  }

  function setActiveCategory(id) {
    document.querySelectorAll(".setup-category-link").forEach((button) => {
      const selected = button.dataset.category === id;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function renderSetupValues(data) {
    const nav = document.querySelector("#setup-category-nav");
    const sections = document.querySelector("#setup-sections");
    nav.replaceChildren();
    sections.replaceChildren();

    const categoryData = [
      { id: "tyres", title: "Tyres", groups: [["Tyre settings", data.basicSetup?.tyres], ["Alignment", data.basicSetup?.alignment]] },
      { id: "electronics", title: "Electronics", groups: [["Electronic Elements", data.basicSetup?.electronics]] },
      { id: "fuel-strategy", title: "Fuel & Strategy", groups: [["Fuel and pit strategy", data.basicSetup?.strategy]] },
      { id: "mechanical-grip", title: "Mechanical Grip", groups: [["Mechanical balance", data.advancedSetup?.mechanicalBalance]] },
      { id: "dampers", title: "Dampers", groups: [["Damper settings", data.advancedSetup?.dampers]] },
      { id: "aero", title: "Aero", groups: [["Aerodynamic settings", data.advancedSetup?.aeroBalance]] }
    ].filter((category) => category.groups.some(([, values]) => values && typeof values === "object"));

    if (!categoryData.some((category) => category.id === selectedCategoryId)) {
      selectedCategoryId = categoryData[0]?.id || null;
    }

    categoryData.forEach((category) => {
      const button = document.createElement("button");
      button.className = "setup-category-link";
      button.type = "button";
      button.dataset.category = category.id;
      button.textContent = category.title;
      button.addEventListener("click", () => {
        selectedCategoryId = category.id;
        renderSetupValues(data);
      });
      nav.append(button);
    });

    const activeCategory = categoryData.find((category) => category.id === selectedCategoryId);
    if (!activeCategory) return;
    setActiveCategory(activeCategory.id);

    const section = document.createElement("section");
    section.className = "setup-category-section setup-control-panel";
    if (activeCategory.id === "electronics") section.classList.add("electronics-panel");
    if (revealObserver) section.classList.add("motion-reveal");
    const heading = document.createElement("h2");
    heading.textContent = activeCategory.title;
    section.append(heading);

    const grid = document.createElement("div");
    grid.className = "setup-category-grid";
    activeCategory.groups.forEach(([title, values]) => {
      if (values && typeof values === "object") grid.append(makeSetupGroup(title, values));
    });
    section.append(grid);
    sections.append(section);
    if (revealObserver) revealObserver.observe(section);
  }

  if (!entry || !setupData[setupId]) {
    detail.hidden = true;
    notFound.hidden = false;
    document.title = "Setup not found · ACC Setup Finder";
    return;
  }

  document.querySelector("#setup-car").textContent = entry.car;
  document.querySelector("#setup-track").textContent = entry.track;
  document.querySelector("#setup-hotlap").textContent = entry.hotlap ? `Listed hotlap ${entry.hotlap}` : "";
  const mediaId = setupId.replace(/^accsetups-/, "");
  const videoId = setupMedia[mediaId]?.videoId;
  const carPhoto = carPhotos[entry.car];
  if (videoId || carPhoto) {
    const art = document.querySelector("#setup-hero-art");
    const image = document.querySelector("#setup-car-image");
    const caption = document.querySelector("#setup-image-caption");
    if (videoId) {
      const player = document.createElement("iframe");
      const playerParams = new URLSearchParams({ enablejsapi: "1" });
      if (window.location.origin !== "null") playerParams.set("origin", window.location.origin);
      player.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${playerParams}`;
      player.title = `${entry.car} setup video at ${entry.track}`;
      player.loading = "lazy";
      player.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      player.allowFullscreen = true;
      player.referrerPolicy = "strict-origin-when-cross-origin";
      image.replaceWith(player);
      caption.textContent = `${entry.car.toUpperCase()} · SETUP VIDEO`;
      art.hidden = false;
      document.querySelector(".setup-hero").classList.add("has-car-image");
      document.querySelector(".setup-hero").classList.add("has-video");

      const showVideoFallback = () => {
        if (!player.isConnected) return;
        const link = document.createElement("a");
        link.className = "setup-video-fallback";
        link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", `Watch ${entry.car} setup video at ${entry.track} on YouTube`);
        const thumbnail = document.createElement("img");
        thumbnail.src = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
        thumbnail.alt = "";
        thumbnail.onerror = () => { thumbnail.src = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`; };
        const action = document.createElement("span");
        action.textContent = "▶  Watch on YouTube";
        link.append(thumbnail, action);
        player.replaceWith(link);
      };
      const fallbackTimer = window.setTimeout(showVideoFallback, 12000);
      const initializePlayer = () => {
        new window.YT.Player(player, {
          events: {
            onReady: () => window.clearTimeout(fallbackTimer),
            onError: showVideoFallback
          }
        });
      };

      const existingApi = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (window.YT?.Player) {
        initializePlayer();
      } else {
        const previousApiReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          if (typeof previousApiReady === "function") previousApiReady();
          initializePlayer();
        };
        if (!existingApi) {
          const apiScript = document.createElement("script");
          apiScript.src = "https://www.youtube.com/iframe_api";
          apiScript.async = true;
          document.head.append(apiScript);
        }
      }
    } else {
      image.alt = `Photo of the ${entry.car} GT3 race car`;
      image.addEventListener("error", () => { art.hidden = true; }, { once: true });
      image.addEventListener("load", () => {
        art.hidden = false;
        document.querySelector(".setup-hero").classList.add("has-car-image");
      }, { once: true });
      caption.textContent = `${entry.car.toUpperCase()} · CAR PHOTO`;
      image.src = carPhoto;
    }
  }
  document.title = `${entry.car} at ${entry.track} · ACC Setup Finder`;

  const variants = setupData[setupId];
  const controls = document.querySelector("#setup-mode-controls");
  const downloadList = document.querySelector("#setup-download-list");
  const modeNames = { race: "Race", quali: "Qualifying", wet: "Wet" };
  const availableModes = ["race", "quali", "wet"].filter((mode) => variants[mode]);
  const detailFavoriteButton = document.querySelector("#detail-favorite");
  const setupNotesSection = document.querySelector("#setup-notes");
  const setupNoteInput = document.querySelector("#setup-note-input");
  const setupNoteMode = document.querySelector("#setup-note-mode");
  const setupNotesStatus = document.querySelector("#setup-notes-status");
  const favoritesStorageKey = "acc-setup-finder-favorites-v1";
  const notesStorageKey = "acc-setup-finder-notes-v1";
  let selectedMode = null;
  let favoriteIds = new Set();
  let notesBySetup = {};
  try {
    const storedFavorites = JSON.parse(window.localStorage.getItem(favoritesStorageKey) || "[]");
    if (Array.isArray(storedFavorites)) favoriteIds = new Set(storedFavorites.filter((id) => typeof id === "string"));
    const storedNotes = JSON.parse(window.localStorage.getItem(notesStorageKey) || "{}");
    if (storedNotes && typeof storedNotes === "object" && !Array.isArray(storedNotes)) notesBySetup = storedNotes;
  } catch {
    // Notes and favorites remain usable for this page if browser storage is unavailable.
  }

  function loadSetupNote(mode) {
    setupNoteMode.textContent = modeNames[mode];
    const notes = notesBySetup[setupId];
    setupNoteInput.value = notes && typeof notes[mode] === "string" ? notes[mode] : "";
    setupNotesStatus.textContent = "Saved only in this browser";
  }

  function updateDetailFavoriteButton() {
    const isFavorite = favoriteIds.has(setupId);
    detailFavoriteButton.textContent = isFavorite ? "★ Favorites" : "☆ Favorites";
    detailFavoriteButton.setAttribute("aria-pressed", String(isFavorite));
    detailFavoriteButton.setAttribute("aria-label", isFavorite ? "Remove this setup from favorites" : "Save this setup to favorites");
    setupNotesSection.hidden = !isFavorite;
  }

  detailFavoriteButton.addEventListener("click", () => {
    if (favoriteIds.has(setupId)) favoriteIds.delete(setupId);
    else favoriteIds.add(setupId);
    try {
      window.localStorage.setItem(favoritesStorageKey, JSON.stringify([...favoriteIds]));
    } catch {
      setupNotesStatus.textContent = "Could not save changes in this browser";
    }
    updateDetailFavoriteButton();
    if (favoriteIds.has(setupId) && selectedMode) loadSetupNote(selectedMode);
  });

  setupNoteInput.addEventListener("input", () => {
    if (!selectedMode) return;
    if (!notesBySetup[setupId] || typeof notesBySetup[setupId] !== "object") notesBySetup[setupId] = {};
    if (setupNoteInput.value) notesBySetup[setupId][selectedMode] = setupNoteInput.value;
    else delete notesBySetup[setupId][selectedMode];
    if (!Object.keys(notesBySetup[setupId]).length) delete notesBySetup[setupId];
    try {
      window.localStorage.setItem(notesStorageKey, JSON.stringify(notesBySetup));
      setupNotesStatus.textContent = "Saved in this browser";
    } catch {
      setupNotesStatus.textContent = "Could not save notes in this browser";
    }
  });

  updateDetailFavoriteButton();
  const comparison = document.querySelector("#setup-comparison");
  const comparisonFirst = document.querySelector("#comparison-first");
  const comparisonSecond = document.querySelector("#comparison-second");
  const comparisonSummary = document.querySelector("#comparison-summary");
  const comparisonRows = document.querySelector("#comparison-rows");
  const comparisonFirstHeading = document.querySelector("#comparison-first-heading");
  const comparisonSecondHeading = document.querySelector("#comparison-second-heading");

  function renderComparison() {
    const firstMode = comparisonFirst.value;
    const secondMode = comparisonSecond.value;
    comparisonFirstHeading.textContent = modeNames[firstMode];
    comparisonSecondHeading.textContent = modeNames[secondMode];

    const firstValues = comparisonValues(variants[firstMode]);
    const secondValues = comparisonValues(variants[secondMode]);
    const keys = [...new Set([...firstValues.keys(), ...secondValues.keys()])];
    const changedKeys = keys.filter((key) => firstValues.get(key) !== secondValues.get(key));
    const fragment = document.createDocumentFragment();

    changedKeys.forEach((key) => {
      const row = document.createElement("tr");
      const label = document.createElement("th");
      label.scope = "row";
      label.textContent = key;
      const firstValue = document.createElement("td");
      firstValue.textContent = firstValues.get(key) ?? "—";
      const secondValue = document.createElement("td");
      secondValue.textContent = secondValues.get(key) ?? "—";
      row.append(label, firstValue, secondValue);
      fragment.append(row);
    });

    comparisonRows.replaceChildren(fragment);
    comparisonSummary.textContent = changedKeys.length
      ? `${changedKeys.length} ${changedKeys.length === 1 ? "setting differs" : "settings differ"}.`
      : "These setup types have the same values.";
  }

  comparison.hidden = availableModes.length < 2;
  if (!comparison.hidden) {
    availableModes.forEach((mode) => {
      [comparisonFirst, comparisonSecond].forEach((select) => {
        const option = document.createElement("option");
        option.value = mode;
        option.textContent = modeNames[mode];
        select.append(option);
      });
    });
    comparisonFirst.value = availableModes[0];
    comparisonSecond.value = availableModes.find((mode) => mode !== comparisonFirst.value);
    comparisonFirst.addEventListener("change", () => {
      if (comparisonFirst.value === comparisonSecond.value) {
        comparisonSecond.value = availableModes.find((mode) => mode !== comparisonFirst.value);
      }
      renderComparison();
    });
    comparisonSecond.addEventListener("change", () => {
      if (comparisonSecond.value === comparisonFirst.value) {
        comparisonFirst.value = availableModes.find((mode) => mode !== comparisonSecond.value);
      }
      renderComparison();
    });
    renderComparison();
  }

  function selectMode(mode) {
    selectedMode = mode;
    [...controls.querySelectorAll("button")].forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    });
    setupNoteMode.textContent = modeNames[mode];
    if (favoriteIds.has(setupId)) loadSetupNote(mode);
    renderSetupValues(getDisplaySetup(variants[mode]));
  }

  availableModes.forEach((mode) => {
    const button = document.createElement("button");
    button.className = "setup-mode-button";
    button.type = "button";
    button.dataset.mode = mode;
    button.textContent = modeNames[mode];
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => selectMode(mode));
    controls.append(button);

    const downloadButton = document.createElement("button");
    downloadButton.className = "setup-download-button";
    downloadButton.type = "button";
    downloadButton.textContent = `Download ${modeNames[mode]} .json`;
    downloadButton.addEventListener("click", () => {
      const file = new Blob([JSON.stringify(variants[mode], null, 2)], { type: "application/json" });
      const fileUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      const fileName = `${entry.car}-${entry.track}-${modeNames[mode]}`
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.href = fileUrl;
      link.download = `${fileName}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    });
    downloadList.append(downloadButton);
  });

  selectMode(availableModes.includes("race") ? "race" : availableModes[0]);
})();
