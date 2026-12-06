# @mmutils/notify

Small on-page notifications for the browser. Four kinds, plain text, and one
message carried across a redirect. Built to cost nothing until it is used: the
code and its CSS arrive with the first message.

- About 4.8 KB minified and gzipped, CSS included. No dependencies.
- A message can change while it is up: new words or a new kind, a progress bar, a
  console-like log. Work in the background is tracked in one message that becomes
  its outcome.
- No side effects on import, no DOM access until the first call. It imports
  cleanly on the server.
- The CSS comes with the module, so pages carry none of it inline, and it needs no
  bundler plugin. A strict `style-src` doesn't block it in browsers with
  constructable stylesheets (see [The CSS](#the-css)).
- A manual popover, so messages sit in the top layer. A browser without popover gets
  a plain fixed element and nothing throws.
- A live region for screen readers, `role="alert"` for errors, DOM APIs only (passes
  Trusted Types).
- Look and position are `--notify-*` custom properties. ESM and CommonJS, with type
  declarations.

## Install

```sh
npm install @mmutils/notify
```

Requirements:

- **Browsers:** Chrome 100, Firefox 100, Safari 15.4 and newer (the CSS is minified for
  these). Browsers with popover add the top layer (Chrome 114, Firefox 125,
  Safari 17); older ones get a plain fixed element, see [Browsers](#browsers).
- **Node.js 22 or newer** to import it on a server (server-side rendering, a shared
  module). There is nothing to show there: `toast` needs a document.

| Entry                        | Holds                                                            |
| ---------------------------- | ---------------------------------------------------------------- |
| `@mmutils/notify`            | `toast`, `flash`, `showFlash`, `configure`, the types            |
| `@mmutils/notify/has-flash`  | `hasFlash`: stands alone, for the code that loads eagerly        |
| `@mmutils/notify/css`        | `css`: the package's minified CSS as a string                    |
| `@mmutils/notify/notify.css` | the plain CSS file, to bundle yourself (see [The CSS](#the-css)) |

## Use it on first use

```js
// The page's eager code. `hasFlash` is 123 B gzipped and loads nothing else.
import { hasFlash } from '@mmutils/notify/has-flash';

let loading;
const load = () => (loading ??= import('@mmutils/notify'));

// A message left by the previous page? Only then the rest is fetched.
if (hasFlash()) {
  void load().then(({ showFlash }) => {
    showFlash();
  });
}

// Whenever there is something to say.
export function notify(text, kind) {
  void load().then(({ toast }) => {
    toast(text, kind);
  });
}

// Before a redirect. The next page needs this module anyway to show the message.
export function goTo(url, text) {
  void load()
    .then(({ flash }) => {
      flash(text);
    })
    .finally(() => {
      location.assign(url);
    });
}
```

A bundler that splits code (esbuild with `splitting`, for one) turns the dynamic
import into a lazy chunk. Keep the one promise: separate `import()` calls may resolve
in any order while the file loads, and messages shown together would change places
(seen in Chrome). A plain `import { toast } from '@mmutils/notify'` works too, inside
code that is already lazy.

Importing on the server is safe. There `flash` and `showFlash` do nothing and
`hasFlash` says `false`; `toast` needs a document, so call it only in the browser.

## API

`toast`, `flash`, `showFlash` and `configure` come from `@mmutils/notify`, with the types
`ToastKind`, `ToastOptions`, `ToastHandle` and `NotifyConfig`.

### `toast(text, kind = 'neutral', options?)`

Shows a message and returns its handle, to change it later (see "Changing a message";
code that ignores it works as before). `kind` is `'success'`, `'error'`, `'alert'` or
`'neutral'`; empty text shows nothing and returns a handle that is already closed.
Options:

| Option       | Default             | Meaning                                                                  |
| ------------ | ------------------- | ------------------------------------------------------------------------ |
| `timeoutMs`  | by kind             | Milliseconds on screen. `0` or `Infinity` keeps it until closed.         |
| `announce`   | `true`              | `false`: not read out when it appears, when a status line says the same. |
| `closeLabel` | `Close the message` | The close button's label.                                                |
| `container`  | `document.body`     | Where its stack lives: one stack per container, see "Adobe UXP".         |

- Default durations: success and neutral 5 s, alert 8 s, error 10 s. Nothing stays
  until closed unless asked: `timeoutMs: 0` or `Infinity`, or the same in
  `configure({ durations })`. A time too long for a browser's timer (from 2^31 ms,
  about 24.8 days) counts as `Infinity`: browsers would wrap it around and close the
  message at once.
- The same kind and text as a message still on screen shows no second message: the one
  on screen starts over, with the longer of its own time and the repeat's (until
  closed is the longest), so a repeat never shortens it. Unless the repeat has
  `announce: false` it is read out again, also when it was shown with `announce: false`.
  Its close label stays. A message with a progress bar is no such match (see "Repeats"
  below). `configure({ repeats: true })` shows every call as its own message, the same
  text too. `showFlash` shows through `toast`, so the same rule applies.
- The time runs only while neither the pointer nor the focus is on the message, and
  starts over in full when both have left. Messages whose times end within 16 ms (a
  frame) of each other close together, so one may close up to 16 ms early.
- A message that closes with the focus in it (its cross, or `close()` from code while
  the reader is on its cross or in its log) gives the focus back to where it came into
  the notifications from: the page's element that had it before, if that is still on the
  page and focusable. Moving from message to message keeps that element, so the focus
  never goes back into another message, which may be gone by then. A keyboard's focus
  comes into sight, as on Tab (`:focus-visible` tells it apart); a pointer's click on the
  cross doesn't move the page (and in a browser without `:focus-visible` nothing moves).
  Clear all does the same when it goes with the focus on it (its own click, or too few
  messages left for it). Otherwise the focus falls to the page as before (a keyboard user
  starts over at the top). `replace()` keeps the focus in the message.
- The text goes through `textContent`. There are no HTML messages.
- Screen readers: the messages sit in a polite live region, an error as `role="alert"`.
  With `announce: false` the message's own box is `aria-live="off"`, which takes it out of
  that region: it is not read out when it appears, but it stays in the accessibility tree
  with its named close button, reachable by Tab (no `aria-hidden`, so axe's
  `aria-hidden-focus` holds). An announced repeat of it joins the live region and is read
  (its words written again 100 ms after it joins, see "Screen readers" below).

A new message comes in at the start of the stack: on top for the top positions, at the
bottom for the bottom positions (`--notify-flow`, see "Position"). It grows into place, so
the rest of the stack moves out of its way smoothly.

From three messages a **Clear all** button fades in, which closes them all, those that
stay until closed too. It sits at the far end of the stack: below the messages at the top,
above them at the bottom.

**A tall stack scrolls.** The stack, Clear all included, takes at most 2/3 of the window
(`--notify-max-height`: `66.67vh`, `66.67dvh` where the browser has `dvh`). Taller, the
messages scroll inside it and Clear all stays at its end, on screen and never over a
message. An edge with messages beyond it fades out (a mask over `--notify-fade`, 2rem), and
only then: at the start of the list only the far edge fades, and an edge with nothing
beyond it never hides anything. Where the browser has `@property` (Chrome 85, Safari 16.4,
Firefox 128) the fade comes and goes in 0.3 s; elsewhere it switches. There is no
scrollbar (the fades would cut it, and it would narrow the messages): the wheel and touch
scroll the list, gaps between messages included, and `overscroll-behavior: contain` keeps
the page still at its end (Safari 16 and later). Tab brings a close cross that is out of
sight fully into view, clear of the fades and of Clear all (`scroll-padding`), and the
arrow keys scroll the list from a focused cross.

While it scrolls, the list's whole box takes the pointer, so that the wheel doesn't fall
through a gap to the page. That box reaches a little past the messages (room for their
glow and the slide-in: 1.25rem above them, 1.5rem below, 1rem at the sides), so there a
click doesn't reach the page either, until the stack is short enough again. Under a sticky
header, the band above a top stack lies over the header's lower edge.
A stack that fits lets the pointer through everywhere but the messages and Clear all.

A new message comes in at the start of the list, so the list scrolls back there to show
it, unless someone is in the list: the keyboard focus, which stays where it is, in sight,
or the pointer, which would otherwise find another message under it (and close that one
with the click it was about to make). If the list was scrolled away from its start, the new
message then comes in out of sight, beyond the faded edge, and the live region reads it
out. On a touch screen a tapped message can keep its hover until the next tap elsewhere,
and with it the list's place.

**Above popovers opened later.** The top layer stacks by opening order, so a popover (a
menu) opened while messages show would sit above them, and above later messages too. A
new message (or a repeat) after such a popover opens the region again, which puts it on
top. Nothing on screen changes: no animation runs again, the scroll stays, and the focus
stays where it was (given back with `preventScroll` if a browser moves it). Browsers
without popover have no top layer: nothing to do there. Dialogs are left alone, and so is
a popover inside a shadow root: the event that tells of it doesn't leave the root.

### Changing a message: the handle

`toast()` returns a `ToastHandle`. It changes the message in place, so work in the
background (an upload, a job on the server, a slow request) is one message from start
to outcome. Each method but `close` returns the handle, to chain.

| Member                           | What it does                                                                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `update(text, kind?, options?)`  | New words, and a new kind if given. The progress bar and the log stay. An empty text keeps the words (`update('', 'alert')` changes only the kind).             |
| `replace(text, kind?, options?)` | New contents altogether, as `toast(text, kind, options)` would show them, in place: no bar, no log, the kind's time. The kind stays when not given.             |
| `progress(value, text?)`         | A progress bar under the text: a number from 0 to 1, `true` while the amount is unknown, `false` to remove it. `text` is what screen readers say for the value. |
| `log(line)`                      | Adds a line to a log under the text: monospaced, the newest at the bottom, about six lines in sight, then it scrolls inside the message.                        |
| `close()`                        | Closes the message, as its cross does.                                                                                                                          |
| `closed`                         | `true` once the message is closed, for whatever reason (or never showed).                                                                                       |
| `whenClosed`                     | A promise fulfilled when it closes: stop polling, close an `EventSource`.                                                                                       |

`options` take the same `timeoutMs`, `announce` and `closeLabel` as `toast()`.

```js
// A job on the server, polled: the bar holds the message until the outcome replaces it.
const job = toast('Exporting your orders…').progress(0);
try {
  while (!job.closed) {
    const state = await (await fetch(`/api/jobs/${id}`)).json();
    if (state.finished) {
      job.replace(`Exported ${state.total} files.`, 'success');
      break;
    }
    job
      .update(`Exporting your orders: ${state.done} of ${state.total} files…`)
      .progress(state.progress, `${state.done} of ${state.total} files`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
} catch {
  // A bar waits for its outcome: a failure is one too, or the bar stays up.
  job.replace('The export stopped. Please try again.', 'error');
}

// Console-like lines pushed by the server; the log stays with the outcome.
const deploy = toast('Deploying…').progress(true);
const source = new EventSource('/api/deploy/log');
void deploy.whenClosed.then(() => source.close());
source.onmessage = (event) => deploy.log(event.data);
source.addEventListener('done', () => {
  source.close();
  deploy.progress(false).update('Deployed.', 'success');
});
source.onerror = () => {
  source.close(); // or it reconnects, and the bar waits for good
  deploy.progress(false).update('The deploy lost its connection.', 'error');
};

// A request that may be slow: a progress message only past 2 s, then the outcome.
let saving;
const slow = setTimeout(() => {
  saving = toast('Still saving…', 'neutral', { announce: false }).progress(
    true
  );
}, 2000);
let text = 'Saved.';
let kind = 'success';
try {
  const answer = await fetch('/api/save', { method: 'POST', body });
  if (!answer.ok) [text, kind] = ['Saving failed.', 'error'];
} catch {
  [text, kind] = ['The server is not reachable.', 'error'];
} finally {
  clearTimeout(slow); // whatever happens: a late "Still saving…" would stay up
}
if (saving && !saving.closed) saving.replace(text, kind);
else toast(text, kind);
```

Every way the work can end must reach the message: a bar holds it until its outcome,
so a request that throws and never says so leaves it up (its cross still closes it).

The package has no network code: where the updates come from is the page's business
(`fetch`, `EventSource`, a `WebSocket`, a worker). The repository's example page (see
[Examples](#examples)) has all three of these against a pretend backend.

**The time.**

- While a progress bar shows, the time doesn't run: the message waits for its outcome,
  however long the work takes. Removing the bar (`progress(false)`, or `replace()`)
  starts the time over in full.
- Every other change (`update`, `replace`, a `log` line) starts the time over in full,
  so new words are on screen long enough to be read. Hovering and focusing still hold it,
  and `sequential` still runs one timer at a time (a message with a bar holds the line,
  like one that stays until closed).
- Which time: `update` keeps the message's time, unless it passes `timeoutMs` or changes
  the kind, which takes that kind's default (a permanent "Saving…" that becomes
  `'success'` closes after 5 s). `replace` takes the kind's default, or `timeoutMs`, as
  `toast()` does.
- A log without a bar keeps a message up only while lines come: for a long job, give it
  a bar or `timeoutMs: 0`.

**Closed is closed.** Once the reader closes the message (its cross, Clear all), or its
time runs out, every method does nothing: the message doesn't come back, and nothing
throws, so a job may go on calling `update`. Check `closed`, or wait for `whenClosed`, to
stop the work's updates; show a new `toast()` if the outcome must still be said.

**Screen readers.**

- `toast()` announces as before. `update` with new words of the same kind is silent by
  default (step texts would flood a screen reader); a new kind is read out (the outcome),
  and `announce` decides either way. `replace` is read out unless `announce: false`.
  Before the message is on screen (its first frame), new words keep the announcement it
  came with, so an announced message is read out with its latest words.
  Silent means the message's box is `aria-live="off"` from then on, as with
  `announce: false`; the next change that is read out joins the live region again, an
  error as `role="alert"`. It joins first, and its new kind and words follow 100 ms
  later (the way a status line is made reliable): a screen reader may miss words that
  come in the same moment as the change of voice. Changes in those 100 ms go into the
  words that follow, and a message that is read out already shows its words at once.
- The bar is a `role="progressbar"` named by the message's text (`aria-labelledby`),
  with `aria-valuenow` from 0 to 100, or none while the amount is unknown (which ARIA
  reads as indeterminate), and `aria-valuetext` when given. Its ticks are never
  announced; a screen reader finds the value when it goes to the bar.
- The log is a `role="log"` with `aria-live="off"`: its lines are not read out one by
  one; it is in the accessibility tree and the Tab order (after the close button), so a
  keyboard can scroll it. To say a milestone, `update(text, kind, { announce: true })`.
- Reduced motion: the bar's fill doesn't glide, and a bar with no amount stands still,
  filled in a half tone, instead of the stretch that runs across it.

**Repeats.** A `toast()` with the kind and text of a message on screen shows no second
message and returns that message's handle (unless `configure({ repeats: true })`). A
message with a progress bar is never that message: it is work in progress, so the same
text shows a message of its own with its own handle, and each piece of work gets its own
outcome. Once its bar is gone (`progress(false)`), it is a repeat target again. Two pieces
of work that start with the same text and no bar still share one message, and the last
change wins: give them different texts ("Saving your address…", "Saving your card…"), a
bar, or turn on `repeats`. A repeat compares with what a message says now, after its updates.
An update never merges messages: a message whose new words equal another's keeps its
place, and both show; a later repeat goes to the older one. A closed message is no
repeat target.

**Its height.** The message grows and shrinks with its contents, at once, without the
growth animation of a new message; a long log scrolls inside it, so the stack keeps its
2/3 of the window.

### `flash(text, kind = 'success', key?)`, `showFlash(key?)`, `hasFlash(key?)`

`flash` leaves one message for the next page in `sessionStorage`, `showFlash` shows
it once, `hasFlash` (from `@mmutils/notify/has-flash`) says whether one waits. The
stored value is treated as untrusted: a broken one is removed and shows nothing, an
unknown kind becomes neutral. When storage is off the message is lost and nothing
throws. The default key is `mm-notify.flash`; pass `key` to all three to use another.

### `configure(options)`

Changes the defaults, once, before the first message. It lives in the lazy module, so
the natural place is a small module of your own that you import instead:

```js
// my-notify.js, imported on first use
import { configure } from '@mmutils/notify';

configure({
  closeLabel: 'Fermer',
  clearAllLabel: 'Tout effacer',
  durations: { error: 0 }, // errors stay until closed
  sequential: true,
  injectCss: false, // only if the page loads the CSS itself, see "The CSS"
});

export { flash, showFlash, toast } from '@mmutils/notify';
```

| Option          | Default             | Meaning                                                                      |
| --------------- | ------------------- | ---------------------------------------------------------------------------- |
| `closeLabel`    | `Close the message` | The close button's label, for screen readers.                                |
| `clearAllLabel` | `Clear all`         | The clear-all button's text.                                                 |
| `clearAllFrom`  | `3`                 | How many messages bring up that button. `0` or `Infinity`: never.            |
| `durations`     | see `toast`         | Milliseconds on screen per kind. `0` or `Infinity` keeps it until closed.    |
| `repeats`       | `false`             | The same kind and text again shows a new message, see `toast`.               |
| `sequential`    | `false`             | One timer at a time, see below.                                              |
| `logLines`      | `100`               | How many lines a message's log keeps (`log()`), at least 1; `Infinity`: all. |
| `injectCss`     | `true`              | `false` when the page loads the CSS itself, see "The CSS".                   |
| `layer`         | `'popover'`         | `'fixed'`: a plain fixed element, no popover. See "Adobe UXP".               |
| `compat`        | `'none'`            | `'uxp'`: CSS that Adobe UXP draws, the same look elsewhere.                  |
| `buttons`       | `'button'`          | `'div'`: `<div role="button" tabindex="0">`, Enter and Space press it.       |
| `motion`        | `true`              | `false`: nothing animates, a closed message goes at once.                    |
| `env`           | none                | `'uxp'`: the four above for UXP; options in the same call win.               |

**`sequential`:** normally every message counts down at once. With `true` one timer
runs at a time, oldest message first: three messages of 5 s close at 5, 10 and 15 s. A
message's full time starts when the one before has closed, for whatever reason. A
message that stays until closed holds those behind it until someone closes it; those
ahead of it have their turn first. Hovering or focusing the running one holds the line.

## The look

A site changes the look with custom properties. Set them anywhere, `:root` will do:
the package reads each one with its default and never sets them, so yours win in any
cascade order.

| Custom property                                                      | Default                            |
| -------------------------------------------------------------------- | ---------------------------------- |
| `--notify-top`, `--notify-right`, `--notify-bottom`, `--notify-left` | `1rem`, `auto`, `auto`, `50%`      |
| `--notify-shift`: horizontal shift                                   | `-50%`                             |
| `--notify-slide`: where a message slides in from                     | `-1.25rem`                         |
| `--notify-width`                                                     | `min(32rem, calc(100vw - 2rem))`   |
| `--notify-max-height`: the stack, Clear all included                 | `66.67vh` (`66.67dvh` with `dvh`)  |
| `--notify-fade`: how far an edge with more beyond it fades           | `2rem`                             |
| `--notify-color`: the text                                           | `#111`                             |
| `--notify-success`, `--notify-success-glow`                          | `#00e77f`, `rgb(0 213 127 / 0.3)`  |
| `--notify-error`, `--notify-error-glow`                              | `#ef403c`, `rgb(239 64 60 / 0.3)`  |
| `--notify-alert`, `--notify-alert-glow`                              | `#ffd556`, `rgb(255 213 86 / 0.3)` |
| `--notify-neutral`, `--notify-neutral-glow`                          | `#3ec9ff`, `rgb(62 201 255 / 0.3)` |
| `--notify-radius`, `--notify-font-size`                              | `9px`, `1rem`                      |
| `--notify-clear`, `--notify-clear-color`: the clear-all button       | `#111`, `#fff`                     |
| `--notify-flow`: which way the stack grows                           | `column`                           |
| `--notify-log-height`: a log's height, then it scrolls               | `8.4em` (six lines)                |

The default colors keep 4.5:1 with the dark text; white text fails on them. If you
change them, check the contrast yourself. A progress bar is drawn in the text's color
(`--notify-color`), its track in the same color at 20 %, so it follows a dark look. A
log is a lighter panel (white at 20 %), which keeps 4.5:1 for the dark text on every
default color and for a dark look's light text on dark colors. The log's panel and font
have no tokens: a rule as specific as `.mm-notify .mm-notify-log` changes them (the
package's own sheet comes after the page's).

Forced colors (Windows high contrast): the system's colors replace the message's color
and glow, so the box has a transparent 1px outline, which forced colors draw in the
text's color as its edge (nothing shows otherwise). The close cross and the progress bar,
drawn as backgrounds, take the text's color there too.

### Position

Top center is the default. A corner is a CSS-only change:

```css
/* top right */
:root {
  --notify-left: auto;
  --notify-right: 1rem;
  --notify-shift: 0;
}

/* bottom left: the messages have 2rem of space of their own below the last one */
:root {
  --notify-top: auto;
  --notify-bottom: 0;
  --notify-left: 1rem;
  --notify-shift: 0;
  --notify-slide: 1.25rem;
  --notify-flow: column-reverse;
}

/* under a fixed header: the stack starts below it */
:root {
  --notify-top: 4.25rem;
}

/* a lower limit, for instance with a fixed bar at the bottom of the screen */
:root {
  --notify-max-height: 60vh;
}
```

The stack starts at `--notify-top` (or stands on `--notify-bottom`) and is as tall as
its messages, up to `--notify-max-height`. Set a value in `vh` there, or `dvh` only
inside `@supports (height: 1dvh)`: a `dvh` value is ignored where the unit is unknown,
and the stack would have no limit. `--notify-flow` turns the order around; either flow
works from either edge.

## The CSS

The first message adds the CSS to the page: a constructable stylesheet
(`document.adoptedStyleSheets`), which a strict `style-src` doesn't block. Browsers
without one (Safari before 16.4, Firefox before 101) get a `<style>`, which needs
`'unsafe-inline'` under a CSP.

To bundle the CSS yourself, for instance to change more than the custom properties,
turn the injection off and load the plain file:

```js
import '@mmutils/notify/notify.css';
import { configure } from '@mmutils/notify';

configure({ injectCss: false });
```

The string stays in the JS in that case, so this is about control, not bytes.
TypeScript 6 checks side-effect imports by default (`noUncheckedSideEffectImports`),
and a `.css` file has no types: a project without a `declare module '*.css';` (many
bundler setups have one) adds that line to a `.d.ts` file of its own.

## Browsers

With popover (Chrome 114, Firefox 125, Safari 17) a message sits in the top layer,
above open menus and dialogs. The top layer stacks by opening order: a menu opened after
the messages sits above them until the next message, which raises the region again. Without popover the region is a plain fixed element
with a high `z-index`: it still sits above a sticky header but can end up under a
popover or dialog. The CSS has no nesting and uses `transform` for the same browsers.

## Adobe UXP (and other hosts without popover)

Adobe UXP (panels and dialogs of After Effects, Photoshop and others) runs the package's
JavaScript as it is, but has no popover, draws every `<button>` itself, drops `inset`,
`min()` and flex `gap`, neither scales nor turns a pseudo-element, and has no
animations or transitions. Its dialogs are windows of their own: a stack in the body
never shows over them. One line turns on what it needs, before the first message:

```js
configure({ env: 'uxp' }); // layer: 'fixed', compat: 'uxp', buttons: 'div', motion: false
toast('Saved', 'success'); // in the panel
toast('Saved', 'success', { container: dialog }); // in that dialog's window
```

- `container` puts a message's stack in that element, one stack per container, made on
  its first message. When the container leaves the page (a dialog closed), its messages
  are closed and its stack is dropped; the next message makes a new one. Repeats and
  Clear all count within a stack; `sequential` runs over all of them, oldest first. In a
  browser, a modal `<dialog>` as the container shows its messages above the dialog.
- `layer: 'fixed'` never sets `popover`: the region is a fixed element with a high
  `z-index`, as in browsers without popover.
- `compat: 'uxp'` adds the class `mm-notify-uxp` to the region. The rules under it place
  the region by its four sides, cap its width with `max-width` instead of `min()`, space
  icon, text and cross with margins, fill the progress bar by width and draw the cross
  as an SVG. In a browser they draw the same boxes as the default (a browser test
  compares them).
- `buttons: 'div'` makes the cross and Clear all `<div role="button" tabindex="0">`:
  the same name, focus and click; Enter presses on its press, Space on its release.
- `motion: false` adds the class `mm-notify-still`: no animation or transition, and a
  closed message is removed at once instead of after 0.35 s.
- The region's options are read when its stack is made: set them before the first
  message. Without any of them, the package, its markup and its default CSS rules are
  as before.

What UXP draws was measured in After Effects (Beta) 27.1 with UXP 9.5; the package's
own tests run in browsers. Not drawn in UXP whatever the options: the glow
(`box-shadow`; a site can add a `border` in its CSS), the edge fades (`mask-image`).
Not measured there: screen readers, a real keyboard focus.

## The CSS as a string

`@mmutils/notify/css` exports `css`, the minified string the package injects, for a site
that checks it (a test of its colors) or puts it into its own build:

```js
import { css } from '@mmutils/notify/css';
```

Its own entry: the main entry and `has-flash` don't carry it, and importing it alone
loads no toast code.

## Size

What a page pays, bundled by esbuild and minified for the browsers above:

| What                      | Minified | Gzip | Brotli |
| ------------------------- | -------- | ---- | ------ |
| The package, with its CSS | 15489    | 5654 | 5072   |
| `toast` alone             | 14908    | 5404 | 4860   |
| Eager: `hasFlash`         | 115      | 123  | 119    |
| Imported, not used        | 0        | 20   | 1      |

Bytes. The last row is an empty file: 20 and 1 are what gzip and brotli make of nothing.
The progress bar and the log are part of the one entry, not a separate one: a split would
keep the main entry near 3.8 KB but cost about 1 KB more wherever they are used.

In a clone of the repository, `npm run size` measures this, fails above the budgets
(6000 B for the package, a guard against accidental growth; 200 B for the eager check)
or when the eager code would load another chunk, and imports the built files on Node.

## Examples

The repository has an example page, which is not part of the package. In a clone:

```sh
npm install
npm run examples
```

It builds the package and serves `examples/` at http://localhost:5179/examples/ with a
strict CSP: all kinds, `timeoutMs` and `announce`, work in the background (a progress bar
polled with `fetch`, log lines from an `EventSource`, a slow request turned into its
outcome, against a pretend backend in `examples/jobs.js`), repeats, sequential timers,
clear all, positions, a dark look, the flash across a reload, a message above an open menu
and a simulated browser without popover.

### Design tool

With the examples running, open http://localhost:5179/examples/design.html. It changes
real messages at their real position, through what a site would set, and shows the
contrast of each color as you go. Position, colors, glow, shape, type, spacing, clear all
and the timers. It remembers your design in the browser until you go back to the defaults.

When the design is approved, export what differs from the defaults:

- **Brief for an agent:** the CSS and the settings with instructions and the contrast
  figures, as Markdown. Give this to an agent to set the design.
- **CSS:** for the site's own stylesheet. Custom properties on `:root`, then rules for what
  has none (padding, border, glow shape), more specific than the package's own, so the
  order doesn't matter and the package pays nothing for them.
- **Settings:** the same as JSON (`tokens`, `rules`, `configure`). JSON has no `Infinity`,
  so `clearAllFrom` says `"Infinity"` there as a string.

Its defaults are read from `dist/notify.css` and `config`, and it warns when the CSS has a
custom property it has no control for.

## Development

```sh
npm install
npm run check          # prettier, eslint, tsc, vitest
npm run build          # dist/esm, dist/cjs, dist/types, dist/notify.css
npm run size           # what a page pays, with budgets
npm run test:browsers  # Playwright, in real browsers (npx playwright install first)
```

## AI use

@mmutils/notify is developed with AI assistance: most of the code, tests and
documentation was written with AI. The author designs the features, makes the decisions
and reviews the changes, and every change passes the same checks (formatting, lint,
strict type checking and tests) before it is committed.

## License

[MIT](LICENSE)
