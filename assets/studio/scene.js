const asset = (name) => new URL(name, import.meta.url).href;
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

let viewerApi;
function sketchfabApi() {
  if (window.Sketchfab) return Promise.resolve(window.Sketchfab);
  if (!viewerApi) {
    viewerApi = new Promise((resolve, reject) => {
      const resource = document.createElement("script");
      const fail = () => { clearTimeout(timer); viewerApi = undefined; resource.remove(); reject(new Error("Viewer API unavailable")); };
      const timer = setTimeout(fail, 8000);
      resource.onload = () => { clearTimeout(timer); resolve(window.Sketchfab); };
      resource.onerror = fail;
      resource.src = "https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js";
      document.head.append(resource);
    });
  }
  return viewerApi;
}

class PortfolioModel extends HTMLElement {
  connectedCallback() {
    if (this.connection) return;
    this.connection = new AbortController();
    const { signal } = this.connection;
    this.launch = this.querySelector(".model-launch");
    this.launch.setAttribute("aria-haspopup", "dialog");
    this.launch.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      this.openModel();
    }, { signal });
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.updateFilm();
    }, { threshold: .22 });
    this.observer.observe(this);
    motionPreference.addEventListener("change", () => this.updateFilm(), { signal });
    document.addEventListener("visibilitychange", () => this.updateFilm(), { signal });
  }

  updateFilm() {
    if (motionPreference.matches || navigator.connection?.saveData) {
      this.film?.pause();
      this.film?.classList.remove("is-playing");
      return;
    }
    if (!this.visible || document.hidden || this.dialog?.open) {
      this.film?.pause();
      return;
    }
    if (this.finished || !this.dataset.film) return;
    if (!this.film) {
      this.film = make("video", "model-film");
      this.film.muted = true;
      this.film.playsInline = true;
      this.film.tabIndex = -1;
      this.film.setAttribute("aria-hidden", "true");
      this.film.addEventListener("playing", () => this.film?.classList.add("is-playing"));
      this.film.addEventListener("ended", () => { this.finished = true; });
      this.film.addEventListener("error", () => {
        this.finished = true;
        this.film?.classList.remove("is-playing");
      });
      this.film.src = asset(this.dataset.film);
      this.querySelector(".model-visual").append(this.film);
    }
    this.film.play().catch(() => {});
  }

  async openModel() {
    if (this.dialog?.open) return;
    const dialog = make("dialog", "model-room");
    this.dialog = dialog;
    const top = make("div", "model-room-head");
    const title = make("h2", "model-room-title", this.dataset.title);
    title.id = "model-room-title";
    dialog.setAttribute("aria-labelledby", title.id);
    const close = make("button", "model-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Закрыть 3D-просмотр");
    close.addEventListener("click", () => dialog.close());
    top.append(title, close);
    const stage = make("div", "model-room-stage");
    const status = make("p", "model-status", "Загружается 3D-модель…");
    status.setAttribute("role", "status");
    const foot = make("div", "model-room-foot");
    const credit = this.querySelector(".model-credit").cloneNode(true);
    const source = make("a", "model-original", "Открыть у автора ↗");
    source.href = this.launch.href;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    foot.append(credit, source);
    const cover = make("img", "model-loading-cover");
    cover.src = this.querySelector(".model-poster").currentSrc;
    cover.alt = "";
    const reveal = () => {
      if (!dialog.open) return;
      cover.classList.add("is-ready");
      status.remove();
      setTimeout(() => cover.remove(), motionPreference.matches ? 0 : 190);
    };
    stage.append(cover, status);
    dialog.append(top, stage, foot);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (this.dialog === dialog) this.dialog = null;
      if (this.isConnected) this.launch.focus({ preventScroll: true });
      this.updateFilm();
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    close.focus({ preventScroll: true });
    this.updateFilm();
    if (this.dataset.embed) {
      const frame = make("iframe", "model-embed");
      frame.title = this.dataset.title + " — интерактивная 3D-модель";
      frame.allow = "autoplay; fullscreen; xr-spatial-tracking";
      frame.allowFullscreen = true;
      stage.prepend(frame);
      const direct = () => {
        if (!dialog.open) return;
        frame.addEventListener("load", reveal, {once:true});
        frame.src = "https://sketchfab.com/models/" + this.dataset.embed + "/embed?autostart=1&autospin=0&dnt=1&ui_hint=1";
      };
      try {
        const Viewer = await sketchfabApi();
        if (!dialog.open) return;
        new Viewer(frame).init(this.dataset.embed, {
          autostart: 1, autospin: 0, dnt: 1, ui_hint: 1,
          success: (api) => {
            api.addEventListener("viewerready", () => {
              if (dialog.open) setTimeout(reveal, 450);
            });
            if (dialog.open) api.start();
          },
          error: direct
        });
      } catch { direct(); }
      return;
    }
    try {
      await import(asset("model-viewer.min.js"));
      if (!dialog.open) return;
      const model = make("model-viewer", "model-native");
      const settings = {
        src: asset("model.glb"), alt: this.dataset.title,
        "camera-controls": "", "interaction-prompt": "none", "touch-action": "pan-y",
        "camera-orbit": this.dataset.orbit, "field-of-view": "29deg",
        "shadow-intensity": ".85", "shadow-softness": ".82",
        "environment-image": asset("studio.hdr"), "loading": "eager"
      };
      for (const [key, value] of Object.entries(settings)) model.setAttribute(key, value);
      model.addEventListener("load", reveal, { once: true });
      model.addEventListener("error", () => { status.textContent = "Модель можно посмотреть по ссылке автора."; });
      model.tabIndex = 0;
      const rotate = (direction) => {
        if (!model.loaded) return;
        const {theta, phi, radius} = model.getCameraOrbit();
        model.cameraOrbit = (theta + direction * Math.PI / 8) + "rad " + phi + "rad " + radius + "m";
        if (motionPreference.matches) model.jumpCameraToGoal();
      };
      const controls = make("div", "model-angles");
      const left = make("button", "model-turn", "←");
      const right = make("button", "model-turn", "→");
      for (const [button, direction, label] of [[left,-1,"Повернуть влево"],[right,1,"Повернуть вправо"]]) {
        button.type = "button";
        button.setAttribute("aria-label", label);
        button.addEventListener("click", () => rotate(direction));
      }
      controls.append(left, make("span", "", "Поворот"), right);
      stage.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        rotate(event.key === "ArrowLeft" ? -1 : 1);
      }, true);
      stage.prepend(model);
      stage.append(controls);
    } catch {
      status.textContent = "Модель можно посмотреть по ссылке автора.";
    }
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.connection?.abort();
    this.connection = null;
    this.dialog?.close();
    this.film?.pause();
    this.film?.remove();
    this.film = null;
    this.finished = false;
  }
}

if (!customElements.get("portfolio-model")) customElements.define("portfolio-model", PortfolioModel);
