function followStory(section) {
  const stage = section.querySelector(".story-stage");
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 430px)");
  let frame = 0;
  let near = true;
  let inset = 0;
  let travel = 1;
  let lastProgress = "";

  function paint() {
    frame = 0;
    const distance = inset - section.getBoundingClientRect().top;
    const progress = Math.max(0, Math.min(1, distance / travel)).toFixed(4);
    if (progress !== lastProgress) {
      stage.style.setProperty("--travelled", progress);
      stage.toggleAttribute("data-second", Number(progress) >= 0.5);
      lastProgress = progress;
    }
  }
  function queue() {
    if (near && motion.matches && !frame) frame = requestAnimationFrame(paint);
  }
  function measure() {
    section.toggleAttribute("data-scrub", motion.matches);
    if (!motion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    inset = parseFloat(getComputedStyle(stage).top) || 0;
    travel = Math.max(1, section.offsetHeight - stage.offsetHeight);
    paint();
  }

  const proximity = new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    queue();
  }, { rootMargin: "100% 0px" });
  proximity.observe(section);
  const sizes = new ResizeObserver(measure);
  sizes.observe(stage);
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow", measure);
  motion.addEventListener("change", measure);
  measure();
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    proximity.disconnect();
    motion.removeEventListener("change", measure);
    window.removeEventListener("resize", measure);
    window.removeEventListener("scroll", queue);
    window.removeEventListener("pageshow", measure);
  };
}

const storySection = document.querySelector(".scroll-story");
if (storySection && "IntersectionObserver" in window && "ResizeObserver" in window) {
  followStory(storySection);
}
