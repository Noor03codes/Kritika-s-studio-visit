(() => {
  'use strict';

  document.querySelectorAll('.header-subtitle, .closeup-text').forEach((target) => {
    let releaseTimer;

    target.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' && event.isPrimary) {
        clearTimeout(releaseTimer);
        target.classList.add('is-touch-pressed');
      }
    });

    const clearPress = (event) => {
      if (event.pointerType === 'touch' && event.isPrimary) {
        if (event.type === 'pointercancel') {
          target.classList.remove('is-touch-pressed');
        } else {
          releaseTimer = setTimeout(() => target.classList.remove('is-touch-pressed'), 300);
        }
      }
    };
    target.addEventListener('pointerup', clearPress);
    target.addEventListener('pointercancel', clearPress);
  });

  /* [ARCH 1] Zero-flicker 5:4 cuboid controller.
     Cuboid + 3 captions run on ONE shared clock: same duration, easing,
     startTime, and the same observer / visibility / reduced-motion lifecycle. */
  const heroClip = document.querySelector('.clipping-container1');
  const heroPivot = heroClip && heroClip.querySelector('.cuboid-pivot');
  const faceFront = heroPivot && heroPivot.querySelector('.face-front');
  const faceRight = heroPivot && heroPivot.querySelector('.face-right');
  const faceBack  = heroPivot && heroPivot.querySelector('.face-back');
  const caps = [...document.querySelectorAll('.cap-1, .cap-2, .cap-3')]; /* DOM order = cap-1, cap-2, cap-3 */
  const heroImages = [...document.querySelectorAll('.cuboid-pivot img')];
  const heroDecoded = Promise.allSettled(heroImages.map((image) => image.decode()));

  heroDecoded.then(() => {
    // Give the cuboid its first animated frame before requesting decorative assets.
    setTimeout(() => {
      document.documentElement.classList.remove('is-loading-hero');
      const reserve = document.querySelector('.stack-wrapper img[data-src]');
      if (reserve) reserve.src = reserve.dataset.src;
    }, 150);
  });

  if (heroClip && heroPivot && faceFront && faceRight && faceBack && typeof heroPivot.animate === 'function') {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let anims = [];            /* [cuboid, cap-1, cap-2, cap-3] */
    let lastW = 0;
    let isVisible = true;
    let imagesReady = false;

    const CLOCK = {
      duration: 6000,
      easing: 'cubic-bezier(0.45, 0, 0.55, 1)',
      iterations: Infinity,
      direction: 'alternate'
    };

    /* Front 0deg + back -180deg hold 1.44s across the turnaround; middle -90deg holds 1.80s */
    const getFrames = (half) => ([
      { offset: 0,    transform: `translate3d(0,0,-${half}px) rotateY(0deg)` },
      { offset: 0.12, transform: `translate3d(0,0,-${half}px) rotateY(0deg)` },
      { offset: 0.35, transform: `translate3d(0,0,-${half}px) rotateY(-90deg)` },
      { offset: 0.65, transform: `translate3d(0,0,-${half}px) rotateY(-90deg)` },
      { offset: 0.88, transform: `translate3d(0,0,-${half}px) rotateY(-180deg)` },
      { offset: 1,    transform: `translate3d(0,0,-${half}px) rotateY(-180deg)` }
    ]);

    const capFrames = [
      [{ offset: 0, opacity: 1 }, { offset: 0.12, opacity: 1 }, { offset: 0.35, opacity: 0 }, { offset: 1, opacity: 0 }],
      [{ offset: 0, opacity: 0 }, { offset: 0.12, opacity: 0 }, { offset: 0.35, opacity: 1 }, { offset: 0.65, opacity: 1 }, { offset: 0.88, opacity: 0 }, { offset: 1, opacity: 0 }],
      [{ offset: 0, opacity: 0 }, { offset: 0.65, opacity: 0 }, { offset: 0.88, opacity: 1 }, { offset: 1, opacity: 1 }]
    ];

    const setPlaying = (on) => anims.forEach((a) => (on ? a.play() : a.pause()));

    const syncGeometry = () => {
      if (motion.matches || !imagesReady) return;
      const w = heroClip.getBoundingClientRect().width;
      if (!w || Math.abs(w - lastW) < 0.25) return;
      lastW = w;

      const half = w / 2;
      const seamSafeHalf = Math.max(0, half - 0.5);

      faceFront.style.transform = `rotateY(0deg) translateZ(${seamSafeHalf}px)`;
      faceRight.style.transform = `rotateY(90deg) translateZ(${seamSafeHalf}px)`;
      faceBack.style.transform  = `rotateY(180deg) translateZ(${seamSafeHalf}px)`;

      if (!anims.length) {
        anims = [
          heroPivot.animate(getFrames(half), CLOCK),
          ...caps.map((el, i) => el.animate(capFrames[i], CLOCK))
        ];
        const t0 = document.timeline.currentTime;
        anims.forEach((a) => { a.startTime = t0; });
        if (document.hidden || !isVisible) setPlaying(false);
      } else if (anims[0].effect && typeof anims[0].effect.setKeyframes === 'function') {
        anims[0].effect.setKeyframes(getFrames(half));
      }
    };

    const applyMotion = () => {
      if (motion.matches) {
        anims.forEach((a) => a.cancel());
        anims = [];
        lastW = 0;
        heroPivot.style.transform = 'none';
        faceFront.style.transform = 'none';
        faceRight.style.display = 'none';
        faceBack.style.display  = 'none';
      } else {
        heroPivot.style.transform = '';
        faceRight.style.display = '';
        faceBack.style.display  = '';
        syncGeometry();
      }
    };

    applyMotion();

    heroDecoded.then((results) => {
      if (results.some(({ status }) => status === 'rejected')) return;
      imagesReady = true;
      document.documentElement.classList.add('is-hero-ready');
      syncGeometry();
    });

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        requestAnimationFrame(syncGeometry);
      }).observe(heroClip);
    } else {
      window.addEventListener('resize', () => requestAnimationFrame(syncGeometry), { passive: true });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting;
        if (!anims.length || document.hidden) return;
        setPlaying(isVisible);
      }, { threshold: 0.05 }).observe(heroClip);
    }

    document.addEventListener('visibilitychange', () => {
      if (!anims.length) return;
      setPlaying(!(document.hidden || !isVisible));
    });

    if (motion.addEventListener) motion.addEventListener('change', applyMotion);
    else if (motion.addListener) motion.addListener(applyMotion);
  }

  /* [ARCH 4] Closeup hover pan */
  const stage = document.querySelector('.box-closeup');
  const frame = stage && stage.querySelector('.closeup-container');
  if (!stage || !frame) return;

  const closeupImage = frame.querySelector('img');
  closeupImage?.decode().then(() => frame.classList.add('is-image-ready')).catch(() => {});

  const MAX_LIFT = 3.5;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  let raf = 0;
  let target = 0;

  const paint = () => {
    raf = 0;
    frame.style.setProperty('--hover-pan', target.toFixed(2) + '%');
  };

  const set = (value) => {
    target = value;
    if (!raf) raf = requestAnimationFrame(paint);
  };

  const rest = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    target = 0;
    frame.style.setProperty('--hover-pan', '0%');
  };

  stage.addEventListener('pointermove', (e) => {
    if (reduce.matches || e.pointerType === 'touch' || !frame.classList.contains('is-image-ready')) return;
    const r = frame.getBoundingClientRect();
    if (!r.height) return;
    const t = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    set(t * MAX_LIFT);
  }, { passive: true });

  stage.addEventListener('pointerleave', rest, { passive: true });
  stage.addEventListener('pointercancel', rest, { passive: true });

  const onMotionChange = () => { if (reduce.matches) rest(); };
  if (reduce.addEventListener) reduce.addEventListener('change', onMotionChange);
  else if (reduce.addListener) reduce.addListener(onMotionChange);
})();


window.addEventListener("load", () => {
  if (typeof gsap === "undefined") return;
  const hasScrollTrigger = typeof ScrollTrigger !== "undefined";
  if (hasScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  const root = document.documentElement;

  /* ---------- Canonical title, cached once before any slicing ---------- */
  const headerTitle = document.getElementById("header-left");
  const FULL_TITLE = headerTitle
    ? headerTitle.dataset.fullText || headerTitle.textContent.trim()
    : "";
  if (headerTitle) headerTitle.dataset.fullText = FULL_TITLE;

  function createStudioAudio(cleanups) {
    const sound = document.querySelector(".studio-sound");
    const Audio = window.AudioContext || window.webkitAudioContext;
    const pentatonicUpper = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66];
    const activeSources = new Set();
    let ctx, master, snapBuf, silkBuf, airBuf;
    let armed = false;
    let togglePrepared = false;
    let startingFromButton = false;
    let previewRequested = false;
    let lastInteraction = -Infinity;
    let lastStep = -Infinity;
    let lastReadingSweep = -Infinity;
    let noteStep = 0;

    const focused = () => !document.hidden && document.hasFocus();
    const enabled = () => sound?.getAttribute("aria-pressed") === "true";
    const canPlay = () => armed && focused() && enabled() && ctx?.state === "running";
    const updateSoundHint = () => {
      if (!canPlay() || startingFromButton) return;
      sound.removeAttribute("data-audio-pending");
      if (previewRequested) {
        previewRequested = false;
        playSwitchCrisp(true);
      }
    };

    const oncePerSweep = (play) => {
      let lastMotion = -Infinity;
      let played = false;
      return (...args) => {
        const now = performance.now();
        if (now - lastMotion >= 320) played = false;
        lastMotion = now;
        if (played || !canPlay()) return;
        played = true;
        play(...args);
      };
    };

    const makeImpulse = (duration, decay) => {
      const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * duration), ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * decay));
      }
      return buffer;
    };
    const suspend = () => {
      armed = false;
      togglePrepared = false;
      startingFromButton = false;
      previewRequested = false;
      lastInteraction = -Infinity;
      if (!ctx || ctx.state === "closed") return;
      master?.gain.setValueAtTime(0, ctx.currentTime);
      activeSources.forEach(source => source.stop());
      activeSources.clear();
      void ctx.suspend().catch(() => {});
    };
    const setMuted = () => {
      sound.setAttribute("aria-pressed", "false");
      suspend();
    };
    const interact = (event) => {
      if (!event.isTrusted || !focused()) return;
      lastInteraction = performance.now();
      const onToggle = event.target === sound || event.target?.closest?.(".studio-sound") === sound;
      const activatingToggle = onToggle && (
        (event.type === "pointerdown" && event.button === 0) ||
        (event.type === "keydown" && (event.key === "Enter" || event.key === " "))
      );
      if (activatingToggle && enabled() && sound.hasAttribute("data-audio-pending")) {
        startingFromButton = true;
      } else if (!onToggle && (event.type === "pointerdown" || event.type === "keydown")) {
        startingFromButton = false;
      }
      if (!enabled() && !activatingToggle) return;
      try {
        if (!ctx) {
          ctx = new Audio();
          master = ctx.createGain();
          master.connect(ctx.destination);
          snapBuf = makeImpulse(0.008, 0.00042);
          silkBuf = makeImpulse(0.012, 0.0014);
          airBuf = makeImpulse(0.055, 0.014);
        }
        const wasArmed = armed;
        armed = enabled();
        togglePrepared = activatingToggle && !armed;
        if (armed !== wasArmed || togglePrepared) {
          master.gain.setValueAtTime(armed ? 0.72 : 0, ctx.currentTime);
        }
        if (ctx.state !== "running") {
          void ctx.resume().then(updateSoundHint).catch(() => {});
        } else {
          updateSoundHint();
        }
      } catch {
        setMuted();
      }
    };

    if (sound && Audio) {
      const toggle = (event) => {
        event.stopPropagation();
        if (!event.isTrusted) return;
        if (startingFromButton || (enabled() && sound.hasAttribute("data-audio-pending"))) {
          startingFromButton = false;
          previewRequested = true;
          interact(event);
        } else if (enabled()) setMuted();
        else {
          sound.setAttribute("aria-pressed", "true");
          if (togglePrepared && focused()) {
            togglePrepared = false;
            armed = true;
            master.gain.setValueAtTime(0.72, ctx.currentTime);
            updateSoundHint();
          }
        }
      };
      const onVisibility = () => { if (document.hidden) suspend(); };
      const gestures = ["pointerdown", "pointerup", "keydown", "wheel", "touchmove"];
      sound.hidden = false;
      sound.addEventListener("click", toggle);
      gestures.forEach(type => window.addEventListener(type, interact, { capture: true, passive: true }));
      window.addEventListener("blur", suspend);
      document.addEventListener("visibilitychange", onVisibility);
      cleanups.push(() => {
        sound.hidden = true;
        suspend();
        sound.removeEventListener("click", toggle);
        gestures.forEach(type => window.removeEventListener(type, interact, true));
        window.removeEventListener("blur", suspend);
        document.removeEventListener("visibilitychange", onVisibility);
        if (ctx) void ctx.close().catch(() => {});
      });
    }

    const voice = ({
      type = "sine", buffer, filter, from, to, sweep,
      gain, attack = 0, duration, offset = 0, loop = false,
    }) => {
      const t = ctx.currentTime + offset;
      const source = buffer ? ctx.createBufferSource() : ctx.createOscillator();
      if (buffer) {
        source.buffer = buffer;
        source.loop = loop;
      } else {
        source.type = type;
      }
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(attack ? 0 : gain, t);
      if (attack) envelope.gain.linearRampToValueAtTime(gain, t + attack);
      if (duration) envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      let pitch = source.frequency;
      if (filter) {
        const band = ctx.createBiquadFilter();
        band.type = filter.type;
        band.Q.value = filter.q ?? band.Q.value;
        source.connect(band).connect(envelope);
        if (buffer) pitch = band.frequency;
        else band.frequency.setValueAtTime(filter.frequency, t);
      } else {
        source.connect(envelope);
      }
      pitch.setValueAtTime(from, t);
      if (to !== undefined) pitch.exponentialRampToValueAtTime(to, t + sweep);
      envelope.connect(master);
      activeSources.add(source);
      source.onended = () => activeSources.delete(source);
      source.start(t);
      if (duration) source.stop(t + duration);
    };

    const fireCrispSnap = (freq, q, gainVal, offset = 0) => {
      voice({ buffer: snapBuf, filter: { type: "bandpass", q }, from: freq, gain: gainVal, offset });
    };
    const playSwitchCrisp = (isOn) => {
      if (!canPlay()) return;
      voice({
        type: "triangle", from: isOn ? 880 : 1174.66, to: isOn ? 1760 : 739.99,
        sweep: 0.013, gain: 0.24, duration: 0.015,
      });
      fireCrispSnap(isOn ? 6000 : 4600, 3.4, 0.3);
    };

    return {
      playHeadingCrispKey(isSpace, isEnd) {
        if (!canPlay()) return;
        voice({
          from: isSpace ? 880 : pentatonicUpper[Math.floor(Math.random() * 4)] * 2,
          to: 587.33, sweep: 0.008, gain: isSpace ? 0.18 : 0.24, duration: 0.009,
        });
        fireCrispSnap(isSpace ? 4400 : 5900, 3.5, 0.3);
        if (isEnd) playSwitchCrisp(true);
      },
      playGradientQuestionFlow: oncePerSweep((riseNorm, rising) => {
        const centerF = rising ? 580 + riseNorm * 520 : 1040 - (1 - riseNorm) * 460;
        voice({
          buffer: airBuf, loop: true, filter: { type: "bandpass", q: 1.5 },
          from: centerF, to: centerF * (rising ? 1.14 : 0.88), sweep: 0.205,
          attack: 0.040, gain: 0.082, duration: 0.270,
        });
        const f1 = 293.66 + riseNorm * 73.42;
        voice({
          filter: { type: "lowpass", frequency: 680 }, from: f1,
          to: f1 * (rising ? 1.025 : 0.975), sweep: 0.200,
          attack: 0.052, gain: 0.028, duration: 0.260,
        });
      }),
      playReadingSweep(progress, forward) {
        const now = performance.now();
        if (!canPlay() || now - lastReadingSweep < 200) return;
        lastReadingSweep = now;
        const levelBoost = 10 ** (3.5 / 20);
        const from = 850 + progress * 260;
        voice({
          buffer: airBuf, loop: true, filter: { type: "bandpass", q: 1.1 },
          from, to: from * (forward ? 1.3 : 0.78), sweep: 0.195,
          attack: 0.040, gain: 0.075 * levelBoost, duration: 0.250,
        });
        const tone = 293.66 + progress * 36;
        voice({
          from: tone, to: tone * (forward ? 1.045 : 0.96), sweep: 0.185,
          attack: 0.050, gain: 0.026 * levelBoost, duration: 0.245,
        });
      },
      playMusicalTextStep(p) {
        const now = performance.now();
        if (!canPlay() || now - lastStep < 52) return;
        lastStep = now;
        noteStep++;
        const freq = pentatonicUpper[Math.min(5, Math.floor(p * 6))];
        voice({ from: freq, to: freq * 1.008, sweep: 0.038, attack: 0.004, gain: 0.072, duration: 0.044 });
        if (p > 0.65 || noteStep % 3 === 0) {
          voice({ from: freq * 1.5, attack: 0.008, gain: 0.025 + p * 0.022, duration: 0.068 });
        }
        voice({
          buffer: silkBuf, filter: { type: "bandpass", q: 2.6 }, from: 4200 + p * 600,
          attack: 0.002, gain: 0.04, duration: 0.011,
        });
      },
      playStackHarmonized(opening, source) {
        if (!canPlay() || (source !== "user-click" && performance.now() - lastInteraction >= 4000)) return;
        voice({
          from: opening ? 587.33 : 880, to: opening ? 880 : 739.99, sweep: 0.024,
          attack: 0.003, gain: 0.16, duration: 0.034,
        });
        fireCrispSnap(opening ? 4600 : 3900, 3.6, 0.17);
        voice({
          buffer: airBuf, filter: { type: "bandpass", q: 2.4 },
          from: opening ? 2600 : 3100, to: opening ? 3400 : 2200, sweep: 0.044,
          offset: 0.004, attack: 0.006, gain: 0.11, duration: 0.052,
        });
      },
      playSelect007Crisp(idx) {
        if (!canPlay()) return;
        const base = pentatonicUpper[idx % 6] * 2;
        voice({ from: base, to: base * 1.25, sweep: 0.014, gain: 0.2, duration: 0.015 });
        fireCrispSnap(6200, 3.8, 0.24);
      },
      playSwitchCrisp,
    };
  }

  /* =========================================================
     MATCH-MEDIA LIFECYCLE
     ========================================================= */
  const mm = gsap.matchMedia();
  let panQueue = [];
  let lastAutoPan;

  mm.add(
    {
      isDesktop: "(min-width: 768px)",
      isMobile: "(width < 768px)",
      finePointer: "(hover: hover) and (pointer: fine)",
      reduceMotion: "(prefers-reduced-motion: reduce)",
    },
    (context) => {
      const { isDesktop, finePointer, reduceMotion } = context.conditions;
      if (reduceMotion) return;

      const cleanups = [];
      const studioAudio = createStudioAudio(cleanups);
      const listen = (target, type, handler) => {
        target.addEventListener(type, handler);
        cleanups.push(() => target.removeEventListener(type, handler));
      };
      root.classList.add("js-gsap");
      cleanups.push(() => root.classList.remove("js-gsap"));

      /* -------------------------------------------------------
         1. LIVE-TYPE "KRITIKA GOEL" (tablet & up: load + hover)
         ------------------------------------------------------- */
      if (isDesktop && headerTitle) {
        let typeTween = null;

        const restoreTitle = () => {
          typeTween?.kill();
          typeTween = null;
          headerTitle.textContent = FULL_TITLE;
        };

        const typeTitle = () => {
          restoreTitle();
          const proxy = { count: 0 };
          let typed = 0;
          headerTitle.textContent = "";
          typeTween = gsap.to(proxy, {
            count: FULL_TITLE.length,
            duration: 0.95,
            ease: "power2.out",
            onUpdate: () => {
              const count = Math.ceil(proxy.count);
              headerTitle.textContent = FULL_TITLE.slice(0, count);
              while (typed < count) {
                const character = FULL_TITLE[typed++];
                studioAudio.playHeadingCrispKey(character === " ", typed === FULL_TITLE.length);
              }
            },
            onComplete: restoreTitle,
          });
        };

        const onTitleEnter = (e) => {
          if (e.pointerType !== "mouse") return;
          if (typeTween?.isActive()) return; // never restart or truncate mid-type
          typeTitle();
        };

        typeTitle();
        headerTitle.addEventListener("pointerenter", onTitleEnter);
        cleanups.push(() => {
          headerTitle.removeEventListener("pointerenter", onTitleEnter);
          restoreTitle();
        });
      }

      document.querySelectorAll(".header-subtitle, #detail span").forEach((target, index) => {
        listen(target, "pointerenter", () => studioAudio.playSelect007Crisp(index));
      });

      document.querySelectorAll(".closeup-text").forEach(target => {
        listen(target, "pointerenter", () => studioAudio.playSwitchCrisp(true));
        listen(target, "pointerleave", () => studioAudio.playSwitchCrisp(false));
      });
      const artToggle = document.querySelector("#art-info-toggle");
      if (artToggle) listen(artToggle, "change", () => studioAudio.playSwitchCrisp(artToggle.checked));
      const artDetails = document.querySelector(".art-info-btn");
      if (artDetails) listen(artDetails, "pointerenter", () => studioAudio.playMusicalTextStep(0.75));

      const deck = document.querySelector(".deck-container");
      const readingSection = document.querySelector(".boxabout-visit");
      if (readingSection && hasScrollTrigger) {
        const paragraphs = [...readingSection.querySelectorAll(".reading-block")];

        const sweeps = paragraphs.map((paragraph) => {
          const original = paragraph.innerHTML;
          let offset = 0;
          const terms = [...paragraph.querySelectorAll(".optical-term")].map((term) => {
            const bracket = (text) => {
              const span = document.createElement("span");
              span.className = "para-bracket";
              span.setAttribute("aria-hidden", "true");
              span.textContent = text;
              return span;
            };
            const opening = bracket("<");
            const closing = bracket(">");

            const chars = [opening];
            const walker = document.createTreeWalker(term, NodeFilter.SHOW_TEXT);
            const nodes = [];
            while (walker.nextNode()) nodes.push(walker.currentNode);
            nodes.forEach((node) => {
              const fragment = document.createDocumentFragment();
              for (const character of node.data) {
                const span = document.createElement("span");
                span.className = "ot-char";
                span.textContent = character;
                fragment.append(span);
                chars.push(span);
              }
              node.replaceWith(fragment);
            });
            term.prepend(opening);
            term.append(closing);
            chars.push(closing);
            const start = offset;
            offset += chars.length;
            let count = 0;
            const paint = (nextCount) => {
              while (count < nextCount) chars[count++].setAttribute("data-ink", "");
              while (count > nextCount) chars[--count].removeAttribute("data-ink");
              term.classList.toggle("is-sweeping", count > 0);
              opening.classList.toggle("is-sweeping", count > 0);
              closing.classList.toggle("is-sweeping", count === chars.length);
            };
            const setSettling = (settling) => {
              term.classList.toggle("is-settling", settling);
              opening.classList.toggle("is-settling", settling);
              closing.classList.toggle("is-settling", settling);
              if (settling) term.classList.remove("is-sweeping");
              else paint(0);
            };
            return { start, end: offset, paint, setSettling };
          });
          cleanups.push(() => { paragraph.innerHTML = original; });
          return (phase) => {
            const position = phase * offset;
            const term = terms.find(({ end }) => position < end);
            if (!term) return;
            const size = term.end - term.start;
            const progress = (position - term.start) / size;
            // Leave a short hold after the final character reaches full ink.
            const count = Math.ceil(size * Math.min(1, progress / 0.88));
            return count ? { term, count } : undefined;
          };
        });

        let activeTerm;
        let lastProgress;
        let settleCall;
        const paint = ({ progress }, audible) => {
          const phase = progress * sweeps.length;
          const group = Math.floor(phase);
          const next = sweeps[group]?.(phase - group);
          if (activeTerm !== next?.term) {
            settleCall?.progress(1);
            if (activeTerm) {
              const outgoing = activeTerm;
              outgoing.setSettling(true);
              settleCall = gsap.delayedCall(0.32, () => {
                outgoing.setSettling(false);
                settleCall = undefined;
              });
            }
            activeTerm = next?.term;
          }
          if (next) {
            activeTerm.paint(next.count);
            if (audible && progress !== lastProgress) {
              studioAudio.playReadingSweep(next.count / (activeTerm.end - activeTerm.start), progress > (lastProgress ?? 0));
            }
          }
          lastProgress = progress;
        };
        const sweepTrigger = ScrollTrigger.create({
          trigger: readingSection,
          start: "top 72%",
          end: "clamp(bottom 20%)",
          scrub: true,
          onUpdate: self => paint(self, true),
          onRefresh: self => paint(self, false),
        });
        cleanups.push(() => {
          settleCall?.kill();
          sweepTrigger.kill();
        });
      }

      const stack = deck.querySelector(".stack-wrapper");
      const grid = stack.querySelector(".g4-grid");
      const cells = [...grid.querySelectorAll(".g4-cell")];
      const reserve = stack.querySelector("img[hidden]");
      const assets = [...cells.map(cell => cell.querySelector("img")), reserve];
      const radios = [...deck.querySelectorAll(".deck-radio")];
      const plates = cells.map(cell => cell.firstElementChild);
      const cellIndices = [0, 1, 2, 3];
      const vectors = [[-100, 0], [0, -100], [0, 100], [100, 0]];
      const stage = document.createElement("button");
      stage.type = "button";
      stage.className = "g4-unified-stage";
      stage.setAttribute("aria-label", "Return to artwork grid");
      stage.hidden = true;
      const picture = new Image();
      picture.className = "g4-unified-img";
      picture.alt = "";
      stage.append(picture);

      const swapSpring = { stiffness: 90, damping: 13, mass: 1.15 };
      const handoffSpring = { stiffness: 82, damping: 21, mass: 1.25 };
      const choreography = [[0], [0, 2], [0, 3], [1], [1, 3], [1, 2], [2], [0, 2], [0, 3], [3], [1, 3], [1, 2]];
      const firstSwitchDelay = 650;
      const singleSwitchDelay = 1550;
      const sequenceDelay = 1900;
      const springs = new Set();
      const clamp = gsap.utils.clamp(0, 1);
      let reserveIndex = 4;
      let beat = 0;
      let moveIndex = 0;
      let mode = "grid";
      let panHold;
      let cameraTween;
      let focusBeforeShowcase;
      let skipPan = false;
      let activeArtwork;
      let nextArtwork;
      const hover = cells.map(() => null);

      const pose = (plate, x, y, scale) => {
        plate.style.transform = 'rotateX(' + x + 'deg) rotateY(' + y + 'deg) scale(' + scale + ')';
      };
      const rest = (index) => {
        const tilt = mode === "grid" && hover[index];
        pose(plates[index], tilt ? tilt.y * -9 : 0, tilt ? tilt.x * 9 : 0, tilt ? 0.96 : 1);
      };
      const runSpring = ({ stiffness, damping, mass }, paint, done) => {
        const step = 1 / 120;
        let position = 0;
        let velocity = 0;
        let elapsed = 0;
        let previous = performance.now();
        let frame;
        const cancel = () => {
          cancelAnimationFrame(frame);
          springs.delete(control);
        };
        const finish = () => {
          cancel();
          paint(1);
          done();
        };
        const control = { cancel, finish };
        const tick = (time) => {
          elapsed += Math.min((time - previous) / 1000, 0.05);
          previous = time;
          while (elapsed >= step) {
            const acceleration = (stiffness * (1 - position) - damping * velocity) / mass;
            velocity += acceleration * step;
            position += velocity * step;
            elapsed -= step;
          }
          if (Math.abs(1 - position) < 0.002 && Math.abs(velocity) < 0.025) {
            finish();
          } else {
            paint(position);
            frame = requestAnimationFrame(tick);
          }
        };
        springs.add(control);
        paint(0);
        frame = requestAnimationFrame(tick);
      };

      const swap = (indices) => {
        if (!assets[reserveIndex].complete || !assets[reserveIndex].naturalWidth) return;
        mode = "swap";
        const remaining = [...indices];
        let settling = 0;
        const startNext = () => {
          const index = remaining.shift();
          if (index === undefined) return;
          const plate = plates[index];
          const outgoing = plate.firstElementChild;
          const incoming = assets[reserveIndex].cloneNode();
          incoming.hidden = false;
          plate.append(incoming);
          const [x, y] = vectors[index];
          let committed = false;
          settling++;
          runSpring(swapSpring, position => {
            const progress = clamp(position);
            if (!committed) {
              if (position < 1) {
                const swing = Math.sin(progress * Math.PI);
                outgoing.style.transform = 'translate(' + (-x * progress) + '%, ' + (-y * progress) + '%)';
                incoming.style.transform = 'translate(' + (x * (1 - progress)) + '%, ' + (y * (1 - progress)) + '%)';
                pose(plate, y / 100 * 28 * swing, -x / 100 * 28 * swing, 1 - 0.08 * swing);
                return;
              }
              committed = true;
              outgoing.remove();
              [cellIndices[index], reserveIndex] = [reserveIndex, cellIndices[index]];
              cells[index].setAttribute("aria-label", "Show " + incoming.alt);
              // The second cell can use the released artwork while the first settles.
              startNext();
            }
            const rebound = position - 1;
            incoming.style.transform = 'translate(' + (-x * rebound * 0.2) + '%, ' +
              (-y * rebound * 0.2) + '%) scale(' + (1 + Math.abs(rebound) * 0.4) + ')';
            pose(plate, y / 100 * -28 * rebound, x / 100 * 28 * rebound, 1);
          }, () => {
            incoming.style.removeProperty("transform");
            if (--settling === 0) {
              mode = "grid";
              indices.forEach(rest);
            }
          });
        };
        startNext();
      };

      const geometry = { scale: 1, x: 0, y: 0 };
      const view = { scale: 0, x: 0, y: 0 };
      const paintView = () => {
        picture.style.transform = 'translate(' + view.x * geometry.x + 'px, ' +
          view.y * geometry.y + 'px) scale(' + (1 + view.scale * (geometry.scale - 1)) + ')';
      };
      const measure = () => {
        if (!picture.naturalWidth) return;
        const { width, height } = stack.getBoundingClientRect();
        if (!width || !height) return;
        const fit = Math.min(width / picture.naturalWidth, height / picture.naturalHeight);
        const w = picture.naturalWidth * fit;
        const h = picture.naturalHeight * fit;
        geometry.scale = Math.max(1.85, width / w, height / h);
        geometry.x = (w * geometry.scale - width) / 2;
        geometry.y = (h * geometry.scale - height) / 2;
        paintView();
      };
      const observer = new ResizeObserver(measure);
      observer.observe(stack);
      picture.addEventListener("load", measure);

      const resetGrid = () => {
        stage.hidden = true;
        stage.remove();
        grid.inert = false;
        grid.style.removeProperty("transform");
        mode = "grid";
        cells.forEach((_, index) => rest(index));
        if (document.activeElement === stage || document.activeElement === document.body) {
          focusBeforeShowcase?.focus({ preventScroll: true });
        }
        focusBeforeShowcase = undefined;
      };
      const handoff = (position, entering) => {
        const p = clamp(position);
        const stageOffset = entering ? 1 - p : -p;
        const gridOffset = stageOffset + (entering ? -1 : 1);
        stage.style.transform = `translateX(calc(${stageOffset * 100}% + var(--stack-gap) * ${stageOffset}))`;
        grid.style.transform = `translateX(calc(${gridOffset * 100}% + var(--stack-gap) * ${gridOffset}))`;
      };
      const exit = () => {
        clearTimeout(panHold);
        cameraTween?.kill();
        mode = "exit";
        runSpring(handoffSpring, position => handoff(position, false), () => {
          resetGrid();
          const artwork = nextArtwork;
          activeArtwork = nextArtwork = undefined;
          if (artwork) showcase(artwork.index, artwork.source);
        });
      };
      const pan = () => {
        mode = "pan";
        const views = [
          { scale: 1, x: 1, y: 1 },
          { scale: 1, x: -1, y: 1 },
          { scale: 1, x: -1, y: -1 },
          { scale: 1, x: 1, y: -1 },
          { scale: 0, x: 0, y: 0 },
        ];
        const moveNext = () => {
          const target = views.shift();
          if (!target) {
            exit();
            return;
          }
          cameraTween = gsap.to(view, {
            ...target,
            duration: 1,
            ease: "sine.inOut",
            onUpdate: paintView,
            onComplete: moveNext,
          });
        };
        panHold = setTimeout(moveNext, 450);
      };
      const showcase = (artwork, source) => {
        while (mode === "swap" && springs.size) springs.values().next().value.finish();
        if (mode !== "grid") {
          if (artwork === activeArtwork && !skipPan && mode !== "exit") return;
          nextArtwork = { index: artwork, source };
          if (mode === "enter") skipPan = true;
          if (mode === "pan") exit();
          return;
        }
        const image = assets[artwork];
        if (!image.complete || !image.naturalWidth) return;
        studioAudio.playStackHarmonized(true, source);
        mode = "enter";
        activeArtwork = artwork;
        skipPan = false;
        focusBeforeShowcase = cells.find(cell => cell === document.activeElement);
        cells.forEach((_, cellIndex) => rest(cellIndex));
        picture.src = image.src;
        Object.assign(view, { scale: 0, x: 0, y: 0 });
        paintView();
        measure();
        stack.append(stage);
        stage.hidden = false;
        grid.inert = true;
        if (focusBeforeShowcase) stage.focus({ preventScroll: true });
        runSpring(handoffSpring, position => handoff(position, true), () => skipPan ? exit() : pan());
      };

      const dismiss = (event) => {
        event.stopPropagation();
        if (event.type === "click" && (mode === "pan" || (mode === "enter" && !skipPan))) {
          studioAudio.playStackHarmonized(false, "user-click");
        }
        nextArtwork = undefined;
        if (mode === "pan") exit();
        if (mode === "enter") skipPan = true;
      };
      const escape = (event) => { if (event.key === "Escape" && !stage.hidden) dismiss(event); };
      stage.addEventListener("click", dismiss);
      deck.addEventListener("keydown", escape);
      cells.forEach((cell, index) => {
        cell.disabled = false;
        const click = (event) => {
          event.stopPropagation();
          const artwork = cellIndices[index];
          radios.find(radio => radio.id === assets[artwork].dataset.details).checked = true;
          showcase(artwork, "user-click");
        };
        const move = (event) => {
          if (event.pointerType === "touch") return;
          const bounds = cell.getBoundingClientRect();
          hover[index] = {
            x: (event.clientX - bounds.left) / bounds.width * 2 - 1,
            y: (event.clientY - bounds.top) / bounds.height * 2 - 1,
          };
          if (mode === "grid") rest(index);
        };
        const leave = () => {
          hover[index] = null;
          if (mode === "grid") rest(index);
        };
        cell.addEventListener("click", click);
        listen(cell, "pointerenter", () => studioAudio.playMusicalTextStep(0.4));
        if (finePointer) {
          cell.addEventListener("pointermove", move);
          cell.addEventListener("pointerleave", leave);
        }
        cleanups.push(() => {
          cell.disabled = true;
          cell.removeEventListener("click", click);
          cell.removeEventListener("pointermove", move);
          cell.removeEventListener("pointerleave", leave);
        });
      });
      const advanceStack = () => {
        if (mode !== "grid") return;
        beat++;
        if (beat % 4 === 0) {
          if (!panQueue.length) {
            panQueue = gsap.utils.shuffle([...assets.keys()]);
            if (panQueue[0] === lastAutoPan) [panQueue[0], panQueue[1]] = [panQueue[1], panQueue[0]];
          }
          lastAutoPan = panQueue.shift();
          showcase(lastAutoPan, "auto");
        } else {
          swap(choreography[moveIndex]);
          moveIndex = (moveIndex + 1) % choreography.length;
        }
      };
      let timer;
      const runStackBeat = () => {
        advanceStack();
        const nextIsSingleSwap = (beat + 1) % 4 !== 0 && choreography[moveIndex].length === 1;
        timer = setTimeout(runStackBeat, nextIsSingleSwap ? singleSwitchDelay : sequenceDelay);
      };
      let disposed = false;
      const reserveReady = reserve.getAttribute("src")
        ? reserve.decode()
        : new Promise((resolve, reject) => {
          listen(reserve, "load", () => reserve.decode().then(resolve, reject));
          listen(reserve, "error", reject);
        });
      Promise.all([...assets.slice(0, -1).map(image => image.decode()), reserveReady])
        .then(() => {
          if (!disposed) timer = setTimeout(runStackBeat, firstSwitchDelay);
        })
        .catch(() => {}); // Leave the gallery still if an image fails.
      cleanups.push(() => {
        disposed = true;
        clearTimeout(timer);
        clearTimeout(panHold);
        cameraTween?.kill();
        springs.forEach(spring => spring.cancel());
        observer.disconnect();
        picture.removeEventListener("load", measure);
        stage.removeEventListener("click", dismiss);
        deck.removeEventListener("keydown", escape);
        focusBeforeShowcase = undefined;
        hover.fill(null);
        resetGrid();
        plates.forEach((plate, index) => {
          const original = assets[index];
          original.style.removeProperty("transform");
          plate.replaceChildren(original);
          plate.style.removeProperty("transform");
          cells[index].setAttribute("aria-label", "Show " + original.alt);
        });
      });

      /* -------------------------------------------------------
         5. .question INK-RISE: scroll only drives --ink-rise;
            the gradient itself lives in CSS (html.js-gsap .question)
         ------------------------------------------------------- */
      const question = document.querySelector(".question");
      if (question && hasScrollTrigger) {
        let previousRise = -2;
        gsap.fromTo(
          question,
          { "--ink-rise": "-2%" },
          {
            "--ink-rise": "105%",
            ease: "power3.out",
            onUpdate: () => {
              const pct = parseFloat(question.style.getPropertyValue("--ink-rise"));
              if (!Number.isFinite(pct) || Math.abs(pct - previousRise) < 0.04) return;
              const rising = pct > previousRise;
              previousRise = pct;
              const norm = gsap.utils.clamp(0, 1, (pct + 35) / 135);
              studioAudio.playGradientQuestionFlow(norm, rising);
            },
            scrollTrigger: {
              trigger: root,
              start: "top top",
              end: "18% top",
              scrub: 1.4,
            },
          }
        );
      }

      /* Full teardown when a breakpoint or motion preference flips. */
      return () => {
        for (let i = cleanups.length - 1; i >= 0; i--) cleanups[i]();
      };
    }
  );
});
