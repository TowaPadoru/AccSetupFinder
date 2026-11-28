(() => {
  "use strict";

  const allEntries = Array.isArray(window.ACC_SETUP_ENTRIES) ? window.ACC_SETUP_ENTRIES : [];
  const entries = allEntries.filter((entry) => entry.carClass === "GT3");
  const mediaData = window.ACC_SETUP_MEDIA || {};
  const gt3Cars = Array.isArray(window.ACC_GT3_CARS) ? window.ACC_GT3_CARS : [];
  const carFilter = document.querySelector("#car-filter");
  const trackFilter = document.querySelector("#track-filter");
  const typeFilter = document.querySelector("#type-filter");
  const form = document.querySelector("#search-form");
  const resultList = document.querySelector("#setup-results");
  const resultCount = document.querySelector("#result-count");
  const emptyState = document.querySelector("#empty-state");
  const emptyStateTitle = document.querySelector("#empty-state-title");
  const emptyStateCopy = document.querySelector("#empty-state-copy");
  const copySearchLinkButton = document.querySelector("#copy-search-link");
  const favoritesToggle = document.querySelector("#toggle-favorites");
  const favoritesCount = document.querySelector("#favorites-count");
  const sortFilter = document.querySelector("#sort-filter");
  const catalogCount = document.querySelector("#catalog-count");
  const gt3CarCount = document.querySelector("#gt3-car-count");
  const favoritesStorageKey = "acc-setup-finder-favorites-v1";
  const favoriteIds = (() => {
    try {
      const storedIds = JSON.parse(window.localStorage.getItem(favoritesStorageKey) || "[]");
      return new Set(Array.isArray(storedIds) ? storedIds.filter((id) => typeof id === "string") : []);
    } catch {
      return new Set();
    }
  })();
  let favoritesOnly = false;
  let revealObserver = null;

  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.classList.add("has-motion");
    revealObserver = new IntersectionObserver((items) => {
      items.forEach((item) => {
        if (!item.isIntersecting) return;
        item.target.classList.add("is-visible");
        revealObserver.unobserve(item.target);
      });
    }, { threshold: 0, rootMargin: "0px" });

    // Keep the tall results container visible; reveal only its heading and cards.
    document.querySelectorAll(".search-panel, .results-heading, .site-footer").forEach((element) => {
      element.classList.add("motion-reveal");
      revealObserver.observe(element);
    });
  }

  const uniqueSorted = (items) => [...new Set(items.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

  function addOptions(select, values) {
    const fragment = document.createDocumentFragment();
    uniqueSorted(values).forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      fragment.append(option);
    });
    select.append(fragment);
  }

  function makeTag(label) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = label;
    return tag;
  }

  function formatPublishedDate(value) {
    const date = new Date(`${value}T12:00:00Z`);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
  }

  function makeCard(entry) {
    const article = document.createElement("article");
    article.className = "setup-card";
    const detailUrl = `./setup.html?id=${encodeURIComponent(entry.id)}`;
    const sourceId = entry.id.split("-").pop();
    const media = mediaData[sourceId] || {};

    const top = document.createElement("div");
    top.className = "card-top";

    const classLabel = document.createElement("span");
    classLabel.className = "class-label";
    classLabel.textContent = entry.carClass || "ACC setup";
    top.append(classLabel);

    if (entry.hotlap) {
      const time = document.createElement("span");
      time.className = "time-label";
      time.textContent = `Listed hotlap ${entry.hotlap}`;
      top.append(time);
    }

    const visual = document.createElement("div");
    visual.className = "setup-card-visual";
    const poster = document.createElement("div");
    poster.className = "setup-card-poster";
    if (media.videoId) {
      const thumbnail = document.createElement("img");
      thumbnail.alt = `${entry.car} at ${entry.track} hotlap preview`;
      thumbnail.loading = "lazy";
      thumbnail.decoding = "async";
      const thumbnailSizes = ["maxresdefault", "sddefault", "hqdefault"];
      let thumbnailSize = 0;
      const loadThumbnail = () => {
        thumbnail.src = `https://i.ytimg.com/vi/${encodeURIComponent(media.videoId)}/${thumbnailSizes[thumbnailSize]}.jpg`;
      };
      const useSmallerThumbnail = () => {
        if (thumbnailSize >= thumbnailSizes.length - 1) return;
        thumbnailSize += 1;
        loadThumbnail();
      };
      thumbnail.addEventListener("error", useSmallerThumbnail);
      thumbnail.addEventListener("load", () => {
        // YouTube sometimes serves a tiny placeholder for missing max-res images.
        if (thumbnail.naturalWidth < 640) useSmallerThumbnail();
      });
      loadThumbnail();
      poster.append(thumbnail);
      visual.append(poster);
    } else {
      const fallback = document.createElement("div");
      fallback.className = "setup-card-placeholder";
      fallback.textContent = "GT3 SETUP";
      visual.append(fallback);
    }

    if (media.videoId) {
      const playButton = document.createElement("button");
      playButton.className = "video-play-button";
      playButton.type = "button";
      playButton.setAttribute("aria-label", `Play ${entry.car} at ${entry.track} hotlap`);
      playButton.innerHTML = '<span aria-hidden="true">▶</span><span>Watch hotlap</span>';
      playButton.addEventListener("click", () => {
        const player = document.createElement("iframe");
        player.className = "setup-card-video";
        player.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(media.videoId)}?autoplay=1&rel=0`;
        player.title = `${entry.car} at ${entry.track} hotlap video`;
        player.loading = "lazy";
        player.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        player.referrerPolicy = "strict-origin-when-cross-origin";
        player.allowFullscreen = true;

        const closeButton = document.createElement("button");
        closeButton.className = "video-close-button";
        closeButton.type = "button";
        closeButton.textContent = "Close video";
        closeButton.addEventListener("click", () => visual.replaceChildren(poster, playButton));
        visual.replaceChildren(player, closeButton);
      });
      visual.append(playButton);
    }

    const favoriteButton = document.createElement("button");
    favoriteButton.className = "favorite-button";
    favoriteButton.type = "button";
    favoriteButton.addEventListener("click", () => {
      if (favoriteIds.has(entry.id)) favoriteIds.delete(entry.id);
      else favoriteIds.add(entry.id);
      try {
        window.localStorage.setItem(favoritesStorageKey, JSON.stringify([...favoriteIds]));
      } catch {
        // Keep the current page usable if browser storage is unavailable.
      }
      render();
    });
    visual.append(favoriteButton);
    updateFavoriteButton(favoriteButton, entry);

    const content = document.createElement("div");
    content.className = "setup-card-content";

    const car = document.createElement("h3");
    car.textContent = entry.car;

    const track = document.createElement("p");
    track.className = "track-name";
    track.textContent = entry.track;

    const meta = document.createElement("p");
    meta.className = "card-meta";
    meta.textContent = "Click card to see the full setup";

    const tags = document.createElement("div");
    tags.className = "tag-list";
    entry.setupKinds.forEach((kind) => tags.append(makeTag(kind)));
    if (entry.setupKinds.length === 0) tags.append(makeTag("type not listed"));

    const credit = document.createElement("p");
    credit.className = "card-video-credit";
    credit.textContent = media.videoId ? `Hotlap video · ${entry.author}` : entry.author;

    const setupStats = document.createElement("p");
    setupStats.className = "card-source-stats";
    const stats = [];
    if (media.videoId) {
      stats.push(media.publishedAt ? `YouTube · ${formatPublishedDate(media.publishedAt)}` : "YouTube date unavailable");
      stats.push(Number.isFinite(media.viewCount) ? `${new Intl.NumberFormat("en").format(media.viewCount)} views` : "Views unavailable");
    } else {
      stats.push("YouTube date and views unavailable");
    }
    setupStats.textContent = stats.join(" · ");
    content.append(top, car, track, meta, tags, setupStats);
    content.append(credit);
    const cardLink = document.createElement("a");
    cardLink.className = "setup-card-stretched-link";
    cardLink.href = detailUrl;
    cardLink.setAttribute("aria-label", `Open ${entry.car} setup details at ${entry.track}`);
    article.append(visual, content, cardLink);
    return article;
  }

  function updateFavoriteButton(button, entry) {
    const isFavorite = favoriteIds.has(entry.id);
    button.textContent = isFavorite ? "★" : "☆";
    button.setAttribute("aria-pressed", String(isFavorite));
    button.setAttribute("aria-label", `${isFavorite ? "Remove" : "Add"} ${entry.car} at ${entry.track} ${isFavorite ? "from" : "to"} favorites`);
    button.title = isFavorite ? "Remove from favorites" : "Add to favorites";
  }

  function filteredEntries() {
    const selectedCar = carFilter.value;
    const selectedTrack = trackFilter.value;
    const selectedType = typeFilter.value;
    const matches = entries.filter((entry) =>
      (!selectedCar || entry.car === selectedCar)
      && (!selectedTrack || entry.track === selectedTrack)
      && (!selectedType || entry.setupKinds.includes(selectedType))
      && (!favoritesOnly || favoriteIds.has(entry.id))
    );
    const mediaFor = (entry) => mediaData[entry.id.split("-").pop()] || {};
    const compare = (first, second, key, direction) => {
      const firstValue = mediaFor(first)[key];
      const secondValue = mediaFor(second)[key];
      const firstMissing = firstValue === undefined || firstValue === null;
      const secondMissing = secondValue === undefined || secondValue === null;
      if (firstMissing || secondMissing) return firstMissing === secondMissing ? 0 : firstMissing ? 1 : -1;
      if (direction === "descending") return firstValue < secondValue ? 1 : firstValue > secondValue ? -1 : 0;
      return firstValue < secondValue ? -1 : firstValue > secondValue ? 1 : 0;
    };
    const sortModes = {
      newest: (first, second) => compare(first, second, "publishedAt", "descending"),
      oldest: (first, second) => compare(first, second, "publishedAt", "ascending"),
      "most-viewed": (first, second) => compare(first, second, "viewCount", "descending"),
      "fewest-viewed": (first, second) => compare(first, second, "viewCount", "ascending")
    };
    return matches.sort(sortModes[sortFilter.value] || sortModes.newest);
  }

  function syncSearchUrl() {
    try {
      const url = new URL(window.location.href);
      [["car", carFilter.value], ["track", trackFilter.value], ["type", typeFilter.value], ["sort", sortFilter.value]].forEach(([key, value]) => {
        if (value && !(key === "sort" && value === "newest")) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      });
      window.history.replaceState(window.history.state, "", url.href);
    } catch {
      // The filters still work if the page is opened in a context that blocks URL updates.
    }
  }

  function render() {
    syncSearchUrl();
    const matches = filteredEntries();
    const fragment = document.createDocumentFragment();
    matches.forEach((entry, index) => {
      const card = makeCard(entry);
      if (revealObserver) {
        card.classList.add("motion-reveal");
        card.style.setProperty("--motion-delay", `${Math.min(index, 9) * 45}ms`);
      }
      fragment.append(card);
    });
    resultList.replaceChildren(fragment);
    if (revealObserver) resultList.querySelectorAll(".motion-reveal").forEach((card) => revealObserver.observe(card));

    const label = matches.length === 1 ? "setup" : "setups";
    resultCount.textContent = `${matches.length} ${label}`;
    favoritesCount.textContent = String(favoriteIds.size);
    favoritesToggle.setAttribute("aria-pressed", String(favoritesOnly));
    favoritesToggle.classList.toggle("is-active", favoritesOnly);
    if (favoritesOnly) {
      emptyStateTitle.textContent = "No favorites match these filters yet.";
      emptyStateCopy.textContent = favoriteIds.size ? "Try changing your car, track, or setup type filters." : "Save a setup with the star button and it will appear here.";
    } else {
      emptyStateTitle.textContent = "No setup listed for this car and track yet.";
      emptyStateCopy.textContent = "Choose another car or track to see the saved setup values available here.";
    }
    emptyState.hidden = matches.length > 0;
    resultList.hidden = matches.length === 0;
  }

  addOptions(carFilter, [...gt3Cars, ...entries.map((entry) => entry.car)]);
  addOptions(trackFilter, entries.map((entry) => entry.track));
  const searchParams = new URLSearchParams(window.location.search);
  [[carFilter, "car"], [trackFilter, "track"], [typeFilter, "type"], [sortFilter, "sort"]].forEach(([select, key]) => {
    const value = searchParams.get(key);
    if (value && [...select.options].some((option) => option.value === value)) select.value = value;
  });
  catalogCount.textContent = String(entries.length);
  gt3CarCount.textContent = String(gt3Cars.length);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    render();
    document.querySelector("#results").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.querySelector("#clear-filters").addEventListener("click", () => {
    form.reset();
    favoritesOnly = false;
    render();
    carFilter.focus();
  });

  document.querySelector("#show-all").addEventListener("click", () => {
    form.reset();
    favoritesOnly = false;
    render();
    document.querySelector("#results").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  favoritesToggle.addEventListener("click", () => {
    favoritesOnly = !favoritesOnly;
    render();
  });

  copySearchLinkButton.addEventListener("click", async () => {
    const originalLabel = "Copy link";
    try {
      await navigator.clipboard.writeText(window.location.href);
      copySearchLinkButton.textContent = "Link copied";
    } catch {
      copySearchLinkButton.textContent = "Copy from address bar";
    }
    window.setTimeout(() => { copySearchLinkButton.textContent = originalLabel; }, 1800);
  });

  [carFilter, trackFilter, typeFilter, sortFilter].forEach((select) => select.addEventListener("change", render));
  render();
})();
