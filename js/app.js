// Clima Agora — previsão com Open-Meteo (sem chave de API)
// Fluxo: busca de cidade (geocoding) → previsão → render.
// Estado fica em memória + localStorage (unidade, favoritos, última cidade).

(() => {
  "use strict";

  /* ---------- Configuração ---------- */

  const API = {
    geocoding: "https://geocoding-api.open-meteo.com/v1/search",
    forecast: "https://api.open-meteo.com/v1/forecast",
    reverse: "https://api.bigdatacloud.net/data/reverse-geocode-client",
  };

  const STORAGE = {
    unit: "clima:unidade",
    favorites: "clima:favoritos",
    city: "clima:cidade",
  };

  const DEFAULT_CITY = {
    name: "São Paulo",
    latitude: -23.5475,
    longitude: -46.63611,
    country: "Brasil",
    admin1: "São Paulo",
  };

  const MAX_FAVORITES = 8;

  /* ---------- Códigos WMO → texto, ícone e tema ---------- */

  const CODES = {
    0: { label: "Céu limpo", icon: "sun", theme: "clear" },
    1: { label: "Predominantemente limpo", icon: "sun", theme: "clear" },
    2: { label: "Parcialmente nublado", icon: "cloud-sun", theme: "partly" },
    3: { label: "Nublado", icon: "cloud", theme: "cloudy" },
    45: { label: "Nevoeiro", icon: "fog", theme: "fog" },
    48: { label: "Nevoeiro com geada", icon: "fog", theme: "fog" },
    51: { label: "Garoa leve", icon: "drizzle", theme: "rain" },
    53: { label: "Garoa moderada", icon: "drizzle", theme: "rain" },
    55: { label: "Garoa intensa", icon: "drizzle", theme: "rain" },
    56: { label: "Garoa congelante", icon: "drizzle", theme: "rain" },
    57: { label: "Garoa congelante intensa", icon: "drizzle", theme: "rain" },
    61: { label: "Chuva leve", icon: "rain", theme: "rain" },
    63: { label: "Chuva moderada", icon: "rain", theme: "rain" },
    65: { label: "Chuva forte", icon: "rain", theme: "rain" },
    66: { label: "Chuva congelante", icon: "rain", theme: "rain" },
    67: { label: "Chuva congelante forte", icon: "rain", theme: "rain" },
    71: { label: "Neve leve", icon: "snow", theme: "snow" },
    73: { label: "Neve moderada", icon: "snow", theme: "snow" },
    75: { label: "Neve forte", icon: "snow", theme: "snow" },
    77: { label: "Grãos de neve", icon: "snow", theme: "snow" },
    80: { label: "Pancadas de chuva", icon: "rain", theme: "rain" },
    81: { label: "Pancadas moderadas", icon: "rain", theme: "rain" },
    82: { label: "Pancadas fortes", icon: "rain", theme: "rain" },
    85: { label: "Pancadas de neve", icon: "snow", theme: "snow" },
    86: { label: "Pancadas de neve fortes", icon: "snow", theme: "snow" },
    95: { label: "Trovoada", icon: "storm", theme: "storm" },
    96: { label: "Trovoada com granizo", icon: "storm", theme: "storm" },
    99: { label: "Trovoada com granizo forte", icon: "storm", theme: "storm" },
  };

  function weatherInfo(code, isDay = true) {
    const base = CODES[code] ?? { label: "Condição desconhecida", icon: "cloud", theme: "cloudy" };
    let icon = base.icon;
    let theme = base.theme;

    if (base.theme === "clear") {
      icon = isDay ? "sun" : "moon";
      theme = isDay ? "clear-day" : "clear-night";
    } else if (base.theme === "partly") {
      icon = isDay ? "cloud-sun" : "cloud-moon";
      theme = isDay ? "partly-day" : "partly-night";
    }

    return { label: base.label, icon, theme };
  }

  /* ---------- Utilidades ---------- */

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

  const round = (value) => Math.round(Number(value));

  const readJSON = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  };

  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* modo privado ou storage cheio: segue sem persistir */
    }
  };

  const cityKey = (city) =>
    `${Number(city.latitude).toFixed(3)},${Number(city.longitude).toFixed(3)}`;

  const weekday = (dateString, index) => {
    if (index === 0) return "Hoje";
    const date = new Date(`${dateString}T12:00:00`);
    return new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
      .format(date)
      .replace(".", "");
  };

  /* ---------- Elementos ---------- */

  const els = {
    form: $("#search-form"),
    input: $("#city-input"),
    suggestions: $("#suggestions"),
    geoBtn: $("#geo-btn"),
    favorites: $("#favorites"),
    status: $("#status"),
    errorBox: $("#error-box"),
    errorMessage: $("#error-message"),
    retry: $("#retry-btn"),
    weather: $("#weather"),
    now: $("#now"),
    city: $("#now-city"),
    meta: $("#now-meta"),
    temp: $("#now-temp"),
    unit: $("#now-unit"),
    desc: $("#now-desc"),
    feels: $("#now-feels"),
    iconUse: $("#now-icon-use"),
    humidity: $("#m-humidity"),
    wind: $("#m-wind"),
    rain: $("#m-rain"),
    feelsMetric: $("#m-feels"),
    range: $("#now-range"),
    sunrise: $("#sunrise"),
    sunset: $("#sunset"),
    updated: $("#updated"),
    favBtn: $("#fav-btn"),
    hourly: $("#hourly-list"),
    daily: $("#daily-list"),
    unitButtons: $$(".unit-toggle__btn"),
    header: $(".site-header"),
  };

  /* ---------- Estado ---------- */

  const state = {
    unit: localStorage.getItem(STORAGE.unit) === "f" ? "f" : "c",
    favorites: Array.isArray(readJSON(STORAGE.favorites)) ? readJSON(STORAGE.favorites) : [],
    city: null,
    data: null,
    loading: false,
    searchTimer: null,
    searchController: null,
    results: [],
    activeIndex: -1,
  };

  /* ---------- Conversão de unidade ---------- */

  const unitLabel = () => (state.unit === "f" ? "°F" : "°C");

  function formatTemp(celsius) {
    if (celsius === null || celsius === undefined || Number.isNaN(Number(celsius))) return "—";
    const value = state.unit === "f" ? (Number(celsius) * 9) / 5 + 32 : Number(celsius);
    return `${round(value)}°`;
  }

  /* ---------- Carregamento da previsão ---------- */

  async function loadCity(city) {
    state.city = city;
    state.activeIndex = -1;
    writeJSON(STORAGE.city, city);
    closeSuggestions();

    setLoading(true);
    clearError();

    try {
      const data = await fetchForecast(city.latitude, city.longitude);
      state.data = data;
      render();
    } catch (error) {
      showError(
        navigator.onLine
          ? "Não foi possível carregar a previsão agora. Tente de novo."
          : "Você parece estar sem internet. Verifique a conexão."
      );
    } finally {
      setLoading(false);
    }
  }

  async function fetchForecast(latitude, longitude) {
    const params = new URLSearchParams({
      latitude,
      longitude,
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m",
      hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
      timezone: "auto",
      forecast_days: "7",
      wind_speed_unit: "kmh",
    });

    const response = await fetch(`${API.forecast}?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  /* ---------- Render ---------- */

  function render() {
    outputCurrent();
    outputHourly();
    outputDaily();
    renderFavorites();
    syncStar();
  }

  function outputCurrent() {
    const { current, daily } = state.data;
    const info = weatherInfo(current.weather_code, current.is_day === 1);

    els.now.dataset.theme = info.theme;
    els.city.textContent = state.city.name;

    const place = [state.city.admin1, state.city.country]
      .filter((part) => part && part !== state.city.name)
      .join(" · ");
    els.meta.textContent = place || "Local selecionado";

    els.temp.textContent = formatTemp(current.temperature_2m).replace("°", "");
    els.unit.textContent = unitLabel();
    els.desc.textContent = info.label;
    els.iconUse.setAttribute("href", `#i-${info.icon}`);
    els.feels.textContent = `Sensação de ${formatTemp(current.apparent_temperature)}`;

    els.humidity.textContent = `${current.relative_humidity_2m}%`;
    els.wind.textContent = `${round(current.wind_speed_10m)} km/h`;
    els.rain.textContent = `${String(current.precipitation ?? 0).replace(".", ",")} mm`;
    els.feelsMetric.textContent = formatTemp(current.apparent_temperature);

    if (daily.temperature_2m_max?.[0] != null) {
      els.range.textContent = `Máx ${formatTemp(daily.temperature_2m_max[0])} · Mín ${formatTemp(
        daily.temperature_2m_min[0]
      )}`;
    }

    els.sunrise.textContent = daily.sunrise?.[0]?.slice(11, 16) ?? "—";
    els.sunset.textContent = daily.sunset?.[0]?.slice(11, 16) ?? "—";
    els.updated.textContent = `Atualizado às ${current.time.slice(11, 16)}`;

    document.title = `Clima em ${state.city.name} — Clima Agora`;
  }

  function outputHourly() {
    const { hourly, current } = state.data;
    const nowKey = `${current.time.slice(0, 13)}:00`;
    let start = hourly.time.indexOf(nowKey);
    if (start < 0) start = 0;

    const items = [];
    for (let i = start; i < Math.min(start + 24, hourly.time.length); i += 1) {
      const info = weatherInfo(hourly.weather_code[i], hourly.is_day?.[i] === 1);
      const rain = hourly.precipitation_probability?.[i];
      const time = i === start ? "Agora" : `${hourly.time[i].slice(11, 13)}h`;

      items.push(`
        <li class="hour${i === start ? " is-now" : ""}">
          <span class="hour__time">${time}</span>
          <svg class="hour__icon" aria-hidden="true"><use href="#i-${info.icon}"></use></svg>
          <span class="hour__temp">${formatTemp(hourly.temperature_2m[i])}</span>
          <span class="hour__rain">${rain == null ? "—" : `${rain}%`}</span>
        </li>
      `);
    }

    els.hourly.innerHTML = items.join("");
  }

  function outputDaily() {
    const { daily } = state.data;
    const mins = daily.temperature_2m_min.map(Number);
    const maxs = daily.temperature_2m_max.map(Number);
    const weekMin = Math.min(...mins);
    const weekMax = Math.max(...maxs);
    const span = Math.max(weekMax - weekMin, 1);

    els.daily.innerHTML = daily.time
      .map((date, index) => {
        const info = weatherInfo(daily.weather_code[index], true);
        const rain = daily.precipitation_probability_max?.[index];
        const rangeStart = ((mins[index] - weekMin) / span) * 100;
        const rangeWidth = Math.max(((maxs[index] - mins[index]) / span) * 100, 8);
        const width = Math.min(rangeStart + rangeWidth, 100) - rangeStart;

        return `
          <li class="day">
            <span class="day__name">${weekday(date, index)}</span>
            <svg class="day__icon" aria-hidden="true"><use href="#i-${info.icon}"></use></svg>
            <span class="day__rain" title="Chance de precipitação">${rain == null ? "—" : `${rain}%`}</span>
            <span class="day__min">${formatTemp(mins[index])}</span>
            <span class="day__bar" aria-hidden="true">
              <span class="day__fill" style="left:${rangeStart}%;width:${width}%"></span>
            </span>
            <span class="day__max">${formatTemp(maxs[index])}</span>
          </li>
        `;
      })
      .join("");
  }

  /* ---------- Favoritos ---------- */

  function isFavorite(city) {
    return state.favorites.some((item) => cityKey(item) === cityKey(city));
  }

  function toggleFavorite() {
    if (!state.city) return;

    if (isFavorite(state.city)) {
      state.favorites = state.favorites.filter((item) => cityKey(item) !== cityKey(state.city));
    } else {
      if (state.favorites.length >= MAX_FAVORITES) {
        setStatus(`Limite de ${MAX_FAVORITES} cidades salvas. Remova uma para adicionar outra.`);
        return;
      }
      state.favorites.push({
        name: state.city.name,
        latitude: state.city.latitude,
        longitude: state.city.longitude,
        country: state.city.country ?? "",
        admin1: state.city.admin1 ?? "",
      });
    }

    writeJSON(STORAGE.favorites, state.favorites);
    renderFavorites();
    syncStar();
  }

  function renderFavorites() {
    els.favorites.innerHTML = state.favorites
      .map(
        (city, index) => `
        <div class="chip">
          <button class="chip__name" type="button" data-index="${index}">${city.name}</button>
          <button class="chip__remove" type="button" data-remove="${index}" aria-label="Remover ${city.name} das cidades salvas">
            <svg aria-hidden="true"><use href="#i-close"></use></svg>
          </button>
        </div>
      `
      )
      .join("");

    els.favorites.hidden = state.favorites.length === 0;
  }

  function syncStar() {
    if (!state.city) return;
    const saved = isFavorite(state.city);
    els.favBtn.setAttribute("aria-pressed", String(saved));
    els.favBtn.setAttribute(
      "aria-label",
      saved ? "Remover cidade dos favoritos" : "Salvar cidade nos favoritos"
    );
  }

  /* ---------- Busca de cidades ---------- */

  function onInput() {
    const query = els.input.value.trim();
    clearTimeout(state.searchTimer);

    if (query.length < 2) {
      state.searchController?.abort();
      closeSuggestions();
      return;
    }

    state.searchTimer = setTimeout(() => searchCities(query), 350);
  }

  async function searchCities(query) {
    state.searchController?.abort();
    const controller = new AbortController();
    state.searchController = controller;

    try {
      const params = new URLSearchParams({
        name: query,
        count: "6",
        language: "pt",
        format: "json",
      });
      const response = await fetch(`${API.geocoding}?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.results = data.results ?? [];
      renderSuggestions();
    } catch (error) {
      if (error.name === "AbortError") return;
      closeSuggestions();
      setStatus("Não foi possível buscar cidades. Verifique a conexão.");
    }
  }

  function renderSuggestions() {
    if (!state.results.length) {
      els.suggestions.innerHTML =
        '<li class="suggestion__empty" role="option" aria-disabled="true">Nenhuma cidade encontrada.</li>';
    } else {
      els.suggestions.innerHTML = state.results
        .map((city, index) => {
          const meta = [city.admin1, city.country].filter(Boolean).join(" · ");
          return `
            <li class="suggestion" role="option" id="sug-${index}" aria-selected="false" data-index="${index}">
              <span class="suggestion__name">${city.name}</span>
              <span class="suggestion__meta">${meta}</span>
            </li>
          `;
        })
        .join("");
    }

    state.activeIndex = -1;
    els.suggestions.hidden = false;
    els.input.setAttribute("aria-expanded", "true");
    els.input.removeAttribute("aria-activedescendant");
  }

  function closeSuggestions() {
    els.suggestions.hidden = true;
    els.input.setAttribute("aria-expanded", "false");
    els.input.removeAttribute("aria-activedescendant");
    state.activeIndex = -1;
  }

  function setActive(index) {
    const options = $$(".suggestion[role='option']", els.suggestions);
    if (!options.length) return;

    state.activeIndex = (index + options.length) % options.length;
    options.forEach((option, i) => {
      const active = i === state.activeIndex;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-selected", String(active));
      if (active) option.scrollIntoView({ block: "nearest" });
    });

    els.input.setAttribute("aria-activedescendant", `sug-${state.activeIndex}`);
  }

  function chooseSuggestion(index) {
    const city = state.results[index];
    if (!city) return;
    els.input.value = city.name;
    loadCity({
      name: city.name,
      latitude: city.latitude,
      longitude: city.longitude,
      country: city.country ?? "",
      admin1: city.admin1 ?? "",
    });
  }

  /* ---------- Geolocalização ---------- */

  async function useMyLocation() {
    if (!navigator.geolocation) {
      setStatus("Seu navegador não oferece geolocalização. Busque pelo nome da cidade.");
      return;
    }

    els.geoBtn.disabled = true;
    setStatus("Obtendo sua localização...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        let name = "Minha localização";
        let admin1 = "";
        let country = "";

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4000);
          const params = new URLSearchParams({
            latitude: String(latitude),
            longitude: String(longitude),
            localityLanguage: "pt",
          });
          const response = await fetch(`${API.reverse}?${params}`, { signal: controller.signal });
          clearTimeout(timeout);
          if (response.ok) {
            const data = await response.json();
            name = data.city || data.locality || data.principalSubdivision || name;
            admin1 = data.principalSubdivision ?? "";
            country = data.countryName ?? "";
          }
        } catch {
          /* segue com "Minha localização" */
        }

        els.input.value = name;
        els.geoBtn.disabled = false;
        setStatus("");
        loadCity({ name, latitude, longitude, admin1, country });
      },
      (error) => {
        els.geoBtn.disabled = false;
        const messages = {
          1: "Permissão de localização negada. Você pode buscar pelo nome da cidade.",
          2: "Não foi possível obter sua localização.",
          3: "A localização demorou demais para responder.",
        };
        setStatus(messages[error.code] ?? "Não foi possível obter sua localização.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }

  /* ---------- UI auxiliar ---------- */

  function setStatus(message) {
    els.status.textContent = message;
  }

  function setLoading(loading) {
    state.loading = loading;
    els.weather.classList.toggle("is-loading", loading);
    els.weather.setAttribute("aria-busy", String(loading));
  }

  function showError(message) {
    els.errorMessage.textContent = message;
    els.errorBox.hidden = false;
  }

  function clearError() {
    els.errorBox.hidden = true;
  }

  function setUnit(unit) {
    state.unit = unit === "f" ? "f" : "c";
    localStorage.setItem(STORAGE.unit, state.unit);
    els.unitButtons.forEach((button) => {
      const active = button.dataset.unit === state.unit;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (state.data) render();
  }

  /* ---------- Eventos ---------- */

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (state.activeIndex >= 0) {
      chooseSuggestion(state.activeIndex);
      return;
    }
    const query = els.input.value.trim();
    if (query.length >= 2) searchCities(query);
  });

  els.input.addEventListener("input", onInput);

  els.input.addEventListener("keydown", (event) => {
    if (els.suggestions.hidden) {
      if (event.key === "ArrowDown" && state.results.length) {
        event.preventDefault();
        renderSuggestions();
        setActive(0);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(state.activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(state.activeIndex - 1);
    } else if (event.key === "Enter" && state.activeIndex >= 0) {
      event.preventDefault();
      chooseSuggestion(state.activeIndex);
    } else if (event.key === "Escape") {
      closeSuggestions();
    }
  });

  els.suggestions.addEventListener("mousedown", (event) => {
    const option = event.target.closest(".suggestion[data-index]");
    if (!option) return;
    event.preventDefault();
    chooseSuggestion(Number(option.dataset.index));
  });

  document.addEventListener("click", (event) => {
    if (!els.form.contains(event.target)) closeSuggestions();
  });

  els.geoBtn.addEventListener("click", useMyLocation);
  els.favBtn.addEventListener("click", toggleFavorite);
  els.retry.addEventListener("click", () => state.city && loadCity(state.city));

  els.favorites.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (remove) {
      const index = Number(remove.dataset.remove);
      state.favorites.splice(index, 1);
      writeJSON(STORAGE.favorites, state.favorites);
      renderFavorites();
      syncStar();
      return;
    }

    const name = event.target.closest(".chip__name");
    if (!name) return;
    const city = state.favorites[Number(name.dataset.index)];
    if (city) loadCity(city);
  });

  els.unitButtons.forEach((button) => {
    button.addEventListener("click", () => setUnit(button.dataset.unit));
  });

  window.addEventListener(
    "scroll",
    () => els.header.classList.toggle("is-scrolled", window.scrollY > 4),
    { passive: true }
  );

  /* ---------- Início ---------- */

  function init() {
    setUnit(state.unit);

    const savedCity = readJSON(STORAGE.city);
    const city = savedCity && savedCity.latitude != null ? savedCity : DEFAULT_CITY;
    loadCity(city);
  }

  init();
})();
