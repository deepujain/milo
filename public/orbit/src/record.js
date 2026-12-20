// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: MIT AND Apache-2.0
// Adapted from Orbit (MIT). Milo changes are licensed under Apache-2.0.

/* Record: a narrated tour of the page, filmed as a video. It is an action, not a skin, so it films the page in
   whatever skin is on. It adds a Record button to every page that has a script, or drives the app's own button when
   given button: false. Pressing it asks once to share the tab, prepares the narration, then walks
   the page: it scrolls to each step's part, rings it, shows the line as a caption and plays the voice, which goes
   into the video and out of the speakers. Esc or the browser's Stop sharing ends it early. The file downloads at the
   end; nothing leaves the browser.

   A script is { title, steps: [{ heading | target, say, press }] }. heading is the text of a heading on the page;
   target is a CSS selector. press is a control to click before the line, only while it matches; at the end restore
   (or press with aria-pressed="true") is clicked so the page is left as it was; restore: false leaves a press as it
   is. intro steps lead every script. Pages re-render, so the ring is an overlay that finds its part again on every
   frame. */

export const RECORD_TYPES = [
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];
const GAP_MS = 450;
const LEAD_MS = 250;
const TAIL_MS = 1400;
const SCROLL_MS = 900;
const CAP_MS = 6 * 60e3;
const BPS = 14e6;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** How long a line lasts without a voice: about 2.6 words a second, at least 1.8 seconds. */
export const readMs = (text) =>
  Math.max(1800, Math.round((String(text).split(/\s+/).filter(Boolean).length / 2.6) * 1000));
/** The first type the browser can record, or "" to let it choose. */
export function pickType(isTypeSupported, types = RECORD_TYPES) {
  for (const type of types) {
    try {
      if (isTypeSupported?.(type)) return type;
    } catch {}
  }
  return "";
}
/** The control that undoes a step's press: its restore selector, none for restore: false, or its press with aria-pressed turned true. */
export const restoreOf = (step) => step.restore === false ? null : step.restore || step.press.replace(/\[aria-pressed=(["']?)false\1\]/, '[aria-pressed="true"]');
/** A script with the intro steps in front, or null. */
export const withIntro = (script, intro = []) => (script ? { ...script, steps: [...intro, ...script.steps] } : null);
/** Words in a script, to keep its length in check: about 2.4 words a second with pauses and scrolling. */
export const scriptWords = (script) =>
  (script?.steps || []).reduce((n, s) => n + s.say.split(/\s+/).filter(Boolean).length, 0);
/** The video's file name: the script's title and the local time, safe on every system. */
export function recordingName(title, type, at = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}.${pad(at.getMinutes())}`;
  return `${String(title || "Recording").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()} ${stamp}.${/^video\/mp4/.test(type) ? "mp4" : "webm"}`;
}
/** The size a frame of `from` takes inside a fixed `to` frame: scaled to fit, centred. */
export function fitInto(from, to) {
  const k = Math.min(to.width / from.width, to.height / from.height);
  const width = Math.round(from.width * k), height = Math.round(from.height * k);
  return { x: Math.round((to.width - width) / 2), y: Math.round((to.height - height) / 2), width, height };
}
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
/* Chrome's MP4 writer keeps the frame size the recording started with, so when the shared tab changes size (Chrome's
   "sharing this tab" bar appears, or the window is resized) every later frame no longer matches it and players stop on
   the first picture. The tab is copied onto a canvas of one fixed size instead: the size it settles at once sharing
   starts, with later changes scaled to fit. */
async function steadyTrack(stream, { settleMs = 600, waitMs = 2000 } = {}) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play().catch(() => {});
  const size = () => `${video.videoWidth}x${video.videoHeight}`;
  const until = Date.now() + waitMs;
  let last = size(), since = Date.now();
  while (Date.now() < until && (!video.videoWidth || Date.now() - since < settleMs)) {
    await sleep(100);
    if (size() !== last) {
      last = size();
      since = Date.now();
    }
  }
  const canvas = document.createElement("canvas");
  canvas.width = even(video.videoWidth || innerWidth * (devicePixelRatio || 1));
  canvas.height = even(video.videoHeight || innerHeight * (devicePixelRatio || 1));
  const g = canvas.getContext("2d", { alpha: false });
  let on = true, handle = 0;
  const draw = () => {
    if (!on) return;
    if (video.videoWidth) {
      const r = fitInto({ width: video.videoWidth, height: video.videoHeight }, canvas);
      if (r.width !== canvas.width || r.height !== canvas.height) g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(video, r.x, r.y, r.width, r.height);
    }
    handle = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
  };
  draw();
  const track = canvas.captureStream(60).getVideoTracks()[0];
  track.contentHint = "detail";
  return {
    track,
    stop() {
      on = false;
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
      track.stop();
      video.srcObject = null;
    },
  };
}
// An element inside something fixed or sticky stays put while the page scrolls, so the tour never scrolls to it.
const pinned = (el) => {
  for (let at = el; at && at.nodeType === 1; at = at.parentElement) {
    if (/^(fixed|sticky)$/.test(getComputedStyle(at).position)) return true;
  }
  return false;
};

async function audibleClip(bytes, decode) {
  if (!bytes?.byteLength) throw Error("No voice audio was returned.");
  const clip = await decode(bytes);
  if (!clip?.numberOfChannels || !clip.getChannelData(0).some(x => Math.abs(x) > 0.001)) throw Error("The voice returned silence.");
  return clip;
}

// Synthesize one line at a time. A local model has one worker, so a burst
// of requests otherwise times out in the queue. Restart the whole take with
// the fallback if any line is missing, silent, or undecodable.
export async function prepareNarration(steps, voice, decode, signal, progress = () => {}) {
  if (!voice) return [];
  for (const mode of ["neural", "system"]) {
    const clips = [];
    for (const {say} of steps) {
      if (signal.aborted) return [];
      progress(clips.length + 1, steps.length, mode);
      try {
        clips.push(await audibleClip(await voice(say, mode, signal), decode));
      } catch { break; }
    }
    if (clips.length === steps.length) return clips;
  }
  if (signal.aborted) return [];
  throw Error("Narration is unavailable. No video was recorded.");
}

// The first line gates playback. Keep rendering in script order while it
// plays, with at most one request in flight. A fallback sticks for the rest
// of this recording, without repeating anything the viewer has heard.
export function queueNarration(steps, voice, decode, signal, progress = () => {}, cacheName) {
  if (!voice) return [];
  let previous = Promise.resolve(), system = false, failed = false;
  // Only fixed scripts opt in. Storage can be disabled or full.
  const storage = cacheName && Promise.resolve().then(() => caches.open(cacheName)).catch(() => null);
  return steps.map(({say}, i) => {
    const line = {ready:false};
    const load = async () => {
      if (signal.aborted || failed) return;
      const cache = storage && await storage;
      const key = "/record-voice/" + encodeURIComponent(say);
      if (cache && !system) {
        try {
          const saved = await cache.match(key);
          if (saved) return await audibleClip(await saved.arrayBuffer(), decode);
        } catch { /* Reload a damaged or evicted clip. */ }
      }
      const reasons = [];
      for (const mode of system ? ["system"] : ["neural", "system"]) {
        if (signal.aborted) return;
        if (i === 0) progress(mode);
        const ms = mode === "system" ? 5000 : i === 0 ? 4000 : 15000;
        try {
          const request = AbortSignal.any([signal, AbortSignal.timeout(ms)]);
          const bytes = await voice(say, mode, request);
          if (signal.aborted) return;
          // decodeAudioData detaches its input, so retain a separate copy.
          const saved = cache && mode === "neural" && bytes?.byteLength ? new Response(bytes) : null;
          const clip = await audibleClip(bytes, decode);
          if (saved) cache.put(key, saved).catch(() => {});
          system = mode === "system";
          return clip;
        } catch (e) {
          if (signal.aborted) return;
          const reason = e.name === "TimeoutError" ? "server timed out" : e.message || "request failed";
          reasons.push((mode === "system" ? "Mac" : "Neural") + " voice: " + reason);
        }
      }
      throw Error("Narration is unavailable on line " + (i + 1) + ". " + reasons.join(" · "));
    };
    // A later line can fail before playback reaches it. Keep the error on
    // that line so the recorder can stop cleanly without an unhandled rejection.
    previous = previous.then(load).then(clip => {
      line.clip = clip;
      line.ready = true;
    }, error => {
      line.error = error;
      failed = true;
    });
    line.done = previous;
    return line;
  });
}

/**
 * Options: script (a function returning the current page's script, or null), intro (steps that lead every script),
 * voice (async text, mode, signal => audio bytes), prepare (optional setup after sharing), button (false to draw no button and let the
 * app call start), show (a function saying whether the button is out; defaults to always while the page has a
 * script), root (marked data-orbit-recording while filming), headings (where heading steps look), sectionOf (the
 * part to ring for a matched heading), offset (pixels left above a part when the page scrolls to it), label (the
 * button text), onChange ({ available, busy, recording }) whenever that changes, onMessage (text, tone) for problems
 * and the saved length.
 */
export function startRecord({
  script = () => null,
  intro = [],
  voice = null,
  voiceCache,
  prepare = null,
  root = document.documentElement,
  button: drawButton = true,
  show = () => true,
  headings = "main h1, main h2, main h3",
  sectionOf = (h) => h.closest("section, [data-card]") || h.closest("header") || h,
  offset = 88,
  label = "Record",
  onChange = () => {},
  onMessage = (text) => console.info(text),
} = {}) {
  // The page may not be ready when Record starts, so a script or show that throws means no button yet.
  const safe = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const visible = () => safe(show);
  const current = () => safe(() => withIntro(script(), intro));
  const make = (cls, tag = "div") => Object.assign(document.createElement(tag), { className: cls, hidden: true });
  const button = make("orbit-record", "button");
  button.type = "button";
  const ring = make("orbit-record-ring");
  const caption = make("orbit-record-caption");
  caption.setAttribute("aria-live", "polite");
  document.body.append(...(drawButton ? [button] : []), ring, caption);
  let run = null;
  let said = "";

  const findHeading = (text) => {
    for (const h of document.querySelectorAll(headings)) if (h.textContent.trim() === text) return sectionOf(h);
    return null;
  };
  const locate = (step) =>
    step?.target ? document.querySelector(step.target) : step?.heading ? findHeading(step.heading) : null;

  function refresh() {
    const s = run ? null : visible() ? current() : null;
    const now = { available: Boolean(s || run), busy: Boolean(run && !run.recording), recording: Boolean(run?.recording) };
    if (JSON.stringify(now) !== said) {
      said = JSON.stringify(now);
      onChange(now);
    }
    button.hidden = !s && !run;
    button.classList.toggle("is-busy", Boolean(run));
    button.innerHTML = `<i class="orbit-record-dot"></i>${run ? (run.recording ? "Recording" : "Getting the voice ready") : label}`;
    button.setAttribute("aria-label", run ? "Recording. Press Esc to stop" : `${label} this page with its narration`);
    root.toggleAttribute("data-orbit-recording", Boolean(run?.recording));
  }
  function follow() {
    if (!run) return;
    const r = locate(run.step)?.getBoundingClientRect();
    ring.hidden = !r;
    if (r) Object.assign(ring.style, { left: `${r.left - 8}px`, top: `${r.top - 8}px`, width: `${r.width + 16}px`, height: `${r.height + 16}px` });
    run.raf = requestAnimationFrame(follow);
  }
  function glide(y) {
    const from = scrollY;
    const to = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
    if (Math.abs(to - from) < 1) return Promise.resolve();
    const t0 = performance.now();
    return new Promise((ok) => {
      const step = (now) => {
        if (!run || run.stopped) return ok();
        const t = Math.min(1, (now - t0) / SCROLL_MS);
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        scrollTo({ top: from + (to - from) * e, behavior: "instant" });
        if (t < 1) requestAnimationFrame(step);
        else ok();
      };
      requestAnimationFrame(step);
    });
  }
  async function until(test, ms) {
    const end = Date.now() + ms;
    while (run && !run.stopped && !test() && Date.now() < end) await sleep(120);
    return test();
  }
  function play(buffer) {
    return new Promise((ok) => {
      // Stopping mid-line ends the clip after the recording is cleared, so the clip keeps its own run.
      const now = run;
      const src = now.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(now.out);
      src.connect(now.ctx.destination);
      src.onended = () => {
        if (now.src === src) now.src = null;
        ok();
      };
      now.src = src;
      now.wake = ok;
      src.start();
      now.spoke = true;
    });
  }
  function stop() {
    if (!run || run.stopped) return;
    run.stopped = true;
    run.controller.abort();
    try {
      run.src?.stop();
    } catch {}
    run.wake?.();
  }
  const onKey = (e) => {
    if (e.key === "Escape" && run) stop();
  };
  addEventListener("keydown", onKey);

  function save(blob, name) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  async function start() {
    if (run) return stop();
    const s = current();
    if (!s) return;
    if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder !== "function") {
      onMessage("This browser cannot record the tab. Use a current Chrome or Edge.", "error");
      return;
    }
    let stream, steady, recorder, cap, ctx;
    const controller = new AbortController();
    const {signal} = controller;
    run = {controller, stopped:false, recording:false, step:null, pressed:[]};
    const restore = () => {
      for (const step of run.pressed.splice(0).reverse()) {
        const back = restoreOf(step);
        if (back) document.querySelector(back)?.click();
      }
    };
    try {
      // Request display capture and unlock Web Audio in the menu click. Waiting
      // for speech or Journey data first loses the browser's user activation.
      ctx = new AudioContext({sampleRate:48000});
      const resumed = ctx.resume().catch(() => {});
      const dpr = devicePixelRatio || 1;
      const sharing = navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser", frameRate: { ideal: 60, max: 60 }, width: { ideal: Math.round(innerWidth * dpr) }, height: { ideal: Math.round(innerHeight * dpr) } },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: "include",
        surfaceSwitching: "exclude",
      });
      refresh();
      stream = await sharing;
      if (signal.aborted) return;
      const track = stream.getVideoTracks()[0];
      track.contentHint = "detail";
      track.addEventListener("ended", stop, {once:true});
      await Promise.race([resumed, sleep(3000)]);
      if (ctx.state !== "running") throw Error("Allow audio playback in this tab and try Record again.");
      run.ctx = ctx;
      run.out = ctx.createMediaStreamDestination();
      // Keep the audio clock moving between sentences, even on silent tabs.
      const hold = ctx.createConstantSource();
      hold.offset.value = 0;
      hold.connect(run.out);
      hold.start();
      const lines = queueNarration(s.steps, voice, bytes => ctx.decodeAudioData(bytes), signal, mode => {
        caption.textContent = mode === "system" ? "Starting Mac narration…" : "Starting narration…";
        caption.hidden = false;
      }, voiceCache);
      await Promise.all([
        lines[0]?.done,
        prepare?.(s, signal),
        steadyTrack(stream).then(track => {
          if (signal.aborted) track.stop();
          else steady = track;
        }),
      ]);
      caption.hidden = true;
      if (signal.aborted) return;
      if (lines[0]?.error) throw lines[0].error;
      const type = pickType(t => MediaRecorder.isTypeSupported(t));
      const chunks = [];
      const [audio] = run.out.stream.getAudioTracks();
      if (ctx.state !== "running" || audio?.readyState !== "live") throw Error("The narration track is unavailable. Try Record again.");
      recorder = new MediaRecorder(new MediaStream([steady.track, audio]), { ...(type ? {mimeType:type} : {}), videoBitsPerSecond:BPS, audioBitsPerSecond:192000 });
      const saved = new Promise(ok => { recorder.onstop = ok; });
      let failure;
      recorder.onerror = e => { failure = e.error || Error("Video encoding failed."); stop(); };
      recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
      recorder.start(1000);
      const startedAt = Date.now();
      let pausedMs = 0, narrationError;
      cap = setTimeout(stop, CAP_MS);
      run.recording = true;
      refresh();
      follow();
      await sleep(LEAD_MS);
      for (const [i, step] of s.steps.entries()) {
        if (run.stopped) break;
        const line = lines[i];
        if (line && !line.ready) {
          // Exclude a slow synthesis request from the saved video.
          const pausedAt = Date.now();
          recorder.pause();
          caption.textContent = "Waiting for narration…";
          caption.hidden = false;
          await line.done;
          caption.hidden = true;
          if (run.stopped) break;
          pausedMs += Date.now() - pausedAt;
          if (line.error) {
            if (!run.spoke) throw line.error;
            narrationError = line.error;
            stop();
            break;
          }
          recorder.resume();
        }
        const control = step.press && document.querySelector(step.press);
        if (control) {
          control.click();
          run.pressed.push(step);
        }
        const el = (await until(() => locate(step), control ? 6000 : 2500)) ? locate(step) : null;
        if (!el && step.optional) continue;
        run.step = el ? step : null;
        if (el && !pinned(el)) await glide(scrollY + el.getBoundingClientRect().top - offset);
        if (run.stopped) break;
        caption.textContent = step.say;
        caption.hidden = false;
        if (line) await play(line.clip);
        else await sleep(readMs(step.say));
        if (step.waitWhile && !run.stopped) await until(() => !document.querySelector(step.waitWhile), 30000);
        if (!run.stopped) await sleep(GAP_MS);
      }
      caption.hidden = true;
      run.step = null;
      ring.hidden = true;
      restore();
      if (!run.stopped) {
        await glide(0);
        await sleep(TAIL_MS);
      }
      const took = Math.round((Date.now() - startedAt - pausedMs) / 1000);
      if (recorder.state !== "inactive") recorder.stop();
      await saved;
      if (failure) throw failure;
      if (voice && !run.spoke) return;
      if (!chunks.length) throw Error("The browser returned an empty recording.");
      save(new Blob(chunks, {type:(recorder.mimeType || type || "video/webm").split(";")[0]}), recordingName(s.title, recorder.mimeType || type));
      if (narrationError) return onMessage(narrationError.message + " Saved the narrated portion.", "error");
      onMessage(`Recorded ${Math.floor(took / 60)}:${String(took % 60).padStart(2, "0")}.`, "done");
    } catch (e) {
      if (e?.name !== "NotAllowedError" && (!signal.aborted || run.recording)) onMessage(e?.message || "Could not record this page.", "error");
    } finally {
      controller.abort();
      clearTimeout(cap);
      cancelAnimationFrame(run.raf);
      if (recorder && recorder.state !== "inactive") recorder.stop();
      steady?.stop();
      stream?.getTracks().forEach(t => t.stop());
      run.out?.stream.getTracks().forEach(t => t.stop());
      ctx?.close().catch(() => {});
      caption.hidden = ring.hidden = true;
      restore();
      run = null;
      refresh();
    }
  }

  button.addEventListener("click", start);
  refresh();
  return {
    refresh,
    start,
    stop,
    get running() {
      return Boolean(run);
    },
    /** Whether the page has a script to record now. */
    available: () => Boolean(current()),
    destroy() {
      stop();
      removeEventListener("keydown", onKey);
      button.remove();
      ring.remove();
      caption.remove();
    },
  };
}
