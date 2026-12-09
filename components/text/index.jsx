"use client";
import { forwardRef } from "react";
import { registerStyles, useStyles, typeVar } from "../_shared/theme.jsx";

// The scale, one rule per kind: size, weight, leading and tracking. Each reads the Theme's type scale
// (--ts-type-h1-size and so on) through typeVar, which a brand may set anywhere above the text (on the Theme, on a
// section), with the kit's own value when it is not set, so a face that needs other weights or tighter tracking is
// retuned in one place. Sizes are whole pixels: 76, 44, 34, 28, 22, 18, 16, 14, 13, 12, 11. Weight, leading and
// tracking are the kit's own for text of that size.
// The names without the library's prefix (--tx-*) are the component's own working values, not for callers.
// It leaves text-align to what it sits in, so a centred section centres its text; `align` sets it.
// The fluid steps: step i (of 16) is on once the container passes the middle of its sixteenth of 390 to 768px;
// (width - edge) * 999 is a length past any step's height a hair after the edge, so min() and max() make a step of it.
const FLUID_STEPS = 16;
const FLUID_STAIRS = Array.from({ length: FLUID_STEPS }, (_, i) => `min(var(--tx-d),max(0px,(100cqi - ${390 + (378 * (i + 0.5)) / FLUID_STEPS}px) * 999))`).join(" + ");
const CSS = `
.ts-text{--tx-s:${typeVar("body", "size")};--tx-w:${typeVar("body", "weight")};--tx-l:${typeVar("body", "leading")};--tx-t:${typeVar("body", "tracking")};
  box-sizing:border-box;margin:0;min-width:0;font-family:var(--ts-font);font-style:normal;
  font-size:calc(var(--tx-s) * var(--ts-size,1));font-weight:var(--tx-w);line-height:var(--tx-l);letter-spacing:var(--tx-t);
  color:var(--ts-ink);text-transform:none;overflow-wrap:anywhere;-webkit-text-size-adjust:100%;text-size-adjust:100%}
.ts-text[data-kind=hero]{--tx-s:${typeVar("hero", "size")};--tx-w:${typeVar("hero", "weight")};--tx-l:${typeVar("hero", "leading")};--tx-t:${typeVar("hero", "tracking")}}
.ts-text[data-kind=display]{--tx-s:${typeVar("display", "size")};--tx-w:${typeVar("display", "weight")};--tx-l:${typeVar("display", "leading")};--tx-t:${typeVar("display", "tracking")}}
.ts-text[data-kind=h1]{--tx-s:${typeVar("h1", "size")};--tx-w:${typeVar("h1", "weight")};--tx-l:${typeVar("h1", "leading")};--tx-t:${typeVar("h1", "tracking")}}
.ts-text[data-kind=h2]{--tx-s:${typeVar("h2", "size")};--tx-w:${typeVar("h2", "weight")};--tx-l:${typeVar("h2", "leading")};--tx-t:${typeVar("h2", "tracking")}}
.ts-text[data-kind=h3]{--tx-s:${typeVar("h3", "size")};--tx-w:${typeVar("h3", "weight")};--tx-l:${typeVar("h3", "leading")};--tx-t:${typeVar("h3", "tracking")}}
.ts-text[data-kind=h4]{--tx-s:${typeVar("h4", "size")};--tx-w:${typeVar("h4", "weight")};--tx-l:${typeVar("h4", "leading")};--tx-t:${typeVar("h4", "tracking")}}
.ts-text[data-kind=h5]{--tx-s:${typeVar("h5", "size")};--tx-w:${typeVar("h5", "weight")};--tx-l:${typeVar("h5", "leading")};--tx-t:${typeVar("h5", "tracking")}}
.ts-text[data-kind=h6]{--tx-s:${typeVar("h6", "size")};--tx-w:${typeVar("h6", "weight")};--tx-l:${typeVar("h6", "leading")};--tx-t:${typeVar("h6", "tracking")}}
.ts-text[data-kind=lead]{--tx-s:${typeVar("lead", "size")};--tx-w:${typeVar("lead", "weight")};--tx-l:${typeVar("lead", "leading")};--tx-t:${typeVar("lead", "tracking")}}
.ts-text[data-kind=small]{--tx-s:${typeVar("small", "size")};--tx-w:${typeVar("small", "weight")};--tx-l:${typeVar("small", "leading")};--tx-t:${typeVar("small", "tracking")}}
.ts-text[data-kind=caption]{--tx-s:${typeVar("caption", "size")};--tx-w:${typeVar("caption", "weight")};--tx-l:${typeVar("caption", "leading")};--tx-t:${typeVar("caption", "tracking")}}
.ts-text[data-kind=eyebrow]{--tx-s:${typeVar("eyebrow", "size")};--tx-w:${typeVar("eyebrow", "weight")};--tx-l:${typeVar("eyebrow", "leading")};--tx-t:${typeVar("eyebrow", "tracking")};
  font-family:var(--ts-font-mono,ui-monospace,monospace);text-transform:uppercase}
/* code is always read left to right, whatever the page's direction */
.ts-text[data-kind=code]{--tx-s:${typeVar("code", "size")};--tx-w:${typeVar("code", "weight")};--tx-l:${typeVar("code", "leading")};--tx-t:${typeVar("code", "tracking")};
  font-family:var(--ts-font-mono,ui-monospace,monospace);font-variant-ligatures:none;direction:ltr;unicode-bidi:isolate}
/* in a sentence it takes the sentence's size; width only applies when a layout has made it a block (a flex or grid child) */
.ts-text[data-kind=code]:not([data-block]){font-size:.93em;line-height:inherit;width:fit-content;max-width:100%;padding:.06em .36em;border-radius:var(--ts-text-code-radius,min(var(--ts-radius-sm),.42em));
  background:var(--ts-text-code-fill,color-mix(in srgb,var(--ts-ink) 6%,transparent));box-shadow:inset 0 0 0 1px var(--ts-text-code-line,color-mix(in srgb,var(--ts-ink) 11%,transparent));
  -webkit-box-decoration-break:clone;box-decoration-break:clone}
.ts-text[data-kind=code][data-block]{display:block;padding:12px 14px;border-radius:var(--ts-text-code-radius,var(--ts-radius-md));overflow-x:auto;white-space:pre;overflow-wrap:normal;tab-size:2;text-align:left;
  background:var(--ts-text-code-fill,color-mix(in srgb,var(--ts-ink) 6%,transparent));box-shadow:inset 0 0 0 1px var(--ts-text-code-line,color-mix(in srgb,var(--ts-ink) 11%,transparent))}
/* Fluid: between 390 and 768px of container (the screen when there is none) the size travels from the step below
   to the kind's own. Both ends are read from the variables, so a brand's sizes keep working; a floor larger than
   the size is ignored. Three layers, each only where the browser takes it, so no layer can fail when computed and
   drop the size to the inherited one: the kind's own size; then sixteen even steps made of plain lengths, for a
   browser with container units that refuses atan2() of a container length against a pixel length; then the
   smooth travel, where tan(atan2(a,b)) is a/b as a plain number, which a length divided by a length cannot give. */
.ts-text[data-fluid][data-kind=hero]{--tx-min:${typeVar("display", "size")}}
.ts-text[data-fluid][data-kind=display]{--tx-min:${typeVar("h1", "size")}}
.ts-text[data-fluid][data-kind=h1]{--tx-min:${typeVar("h2", "size")}}
.ts-text[data-fluid]{--tx-lo:min(var(--tx-min),var(--tx-s));--tx-f:var(--tx-s);
  font-size:calc(var(--tx-f) * var(--ts-size,1))}
@supports (width:1cqi){
  .ts-text[data-fluid]{--tx-d:calc((var(--tx-s) - var(--tx-lo)) / ${FLUID_STEPS});--tx-f:calc(var(--tx-lo) + ${FLUID_STAIRS})}
}
@supports (width:calc(1px * tan(atan2(100cqi - 390px,378px)))){
  .ts-text[data-fluid]{--tx-f:calc(var(--tx-lo) + (var(--tx-s) - var(--tx-lo)) * clamp(0,tan(atan2(100cqi - 390px,378px)),1))}
}
@supports (width:round(1px,1px)){
  .ts-text[data-fluid]{font-size:calc(round(var(--tx-f),1px) * var(--ts-size,1))}
  .ts-text[data-kind=code]:not([data-block]){font-size:round(.93em,1px)}
}
/* wrap: no attribute is auto. The style alone is set, so a nowrap from outside still holds. */
.ts-text:not([data-wrap]):is([data-kind^=h],[data-kind=display]),.ts-text[data-wrap=balance]{text-wrap-style:balance}
.ts-text:not([data-wrap]):is([data-kind=lead],[data-kind=body],[data-kind=small]),.ts-text[data-wrap=pretty]{text-wrap-style:pretty}
@supports not (text-wrap-style:balance){
  .ts-text:not([data-wrap]):is([data-kind^=h],[data-kind=display]),.ts-text[data-wrap=balance]{text-wrap:balance}
  .ts-text:not([data-wrap]):is([data-kind=lead],[data-kind=body],[data-kind=small]),.ts-text[data-wrap=pretty]{text-wrap:pretty}
}
.ts-text[data-wrap=normal]{text-wrap-style:auto}
.ts-text[data-wrap=nowrap]{white-space:nowrap}
.ts-text[data-tone=muted]{color:var(--ts-ink2)}
.ts-text[data-tone=accent]{color:var(--ts-accent-text)}
.ts-text[data-tone=danger]{color:var(--ts-danger)}
.ts-text[data-tone=success]{color:var(--ts-success)}
.ts-text[data-tone=warning]{color:var(--ts-warning)}
.ts-text[data-tone=inherit]{color:inherit}
.ts-text[data-align=start]{text-align:start}
.ts-text[data-align=center]{text-align:center}
.ts-text[data-align=end]{text-align:end}
.ts-text[data-weight=regular]{--tx-w:400}
.ts-text[data-weight=medium]{--tx-w:500}
.ts-text[data-weight=semibold]{--tx-w:600}
.ts-text[data-weight=bold]{--tx-w:700}
.ts-text[data-tabular]{font-variant-numeric:tabular-nums}
/* 52 widths of a zero is about 68 characters of running text */
.ts-text[data-measure]{max-width:var(--ts-text-measure,52ch)}
.ts-text[data-measure][data-align=center]{margin-inline:auto}
.ts-text[data-measure][data-align=end]{margin-inline-start:auto}
.ts-text[data-lines]{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--tx-lines);overflow:hidden}
/* the tightest kinds: room under the last line for a descender, taken back so nothing below moves */
.ts-text[data-lines]:is([data-kind=hero],[data-kind=display],[data-kind=h1]){padding-block-end:.08em;margin-block-end:-.08em}
/* one line that may not wrap ends in an ellipsis */
.ts-text[data-lines][data-wrap=nowrap]{display:block;text-overflow:ellipsis}
@supports (text-box:trim-both cap alphabetic){
  .ts-text[data-trim]{text-box:trim-both cap alphabetic}
}
.ts-text-demo{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;width:100%;max-width:640px;padding:8px 4px;text-align:start}
.ts-text-demo__gap{height:14px;flex:none}
.ts-text-demo__gap--sm{height:4px}
.ts-text-demo__figure{display:flex;flex-direction:column;gap:4px;margin:8px 0;padding:18px 20px;border-radius:var(--ts-radius-lg);background:var(--ts-surface);box-shadow:inset 0 0 0 1px var(--ts-line)}
.ts-text-demo__rule{height:1px;flex:none;margin:10px 0 4px;background:var(--ts-line)}
`;
registerStyles("ts-text", CSS);

// the element each kind is by default; `as` changes the element and never the look
const TAGS = { hero: "h1", display: "h2", h1: "h1", h2: "h2", h3: "h3", h4: "h4", h5: "h5", h6: "h6", lead: "p", body: "p", small: "p", caption: "p", eyebrow: "p", code: "code" };
// the kinds that step down on a narrow screen
const FLUID = new Set(["hero", "display", "h1"]);
// code given one of these elements is a block; any other element keeps it in the line
const BLOCKS = new Set(["pre", "div", "p", "section", "figure", "blockquote"]);
const TONES = new Set(["muted", "accent", "danger", "success", "warning", "inherit"]);
const ALIGNS = new Set(["start", "center", "end"]);
const WEIGHTS = new Set(["regular", "medium", "semibold", "bold"]);
const WRAPS = new Set(["balance", "pretty", "normal", "nowrap"]);
const on = (v) => (v ? "" : undefined);

/**
 * Text — a caller's own words on the kit's type scale, with no font size written by hand.
 * `kind` picks the step: hero (76), display (44), h1 to h6 (34, 28, 22, 18, 16, 14), lead (16), body (14),
 * small (13), caption (12), eyebrow (11, mono, capitals) and code (mono). Each kind carries the weight, leading
 * and tracking the kit uses for text of that size, so a heading tightens as it grows and small text opens up.
 * `as` sets the element and never the look: a page keeps one <h1> whatever it looks like.
 * Signature: it sets itself. Headings balance their lines and paragraphs avoid a last line of one word (`wrap`);
 * the three largest kinds travel down to the step below as the screen or their container narrows (`fluid`), so a
 * hero line fits a phone with no media query; `measure` holds a paragraph to a readable line length; `trim` cuts
 * the box to the capitals and the baseline where the browser can, so a heading lines up with the top of what sits
 * beside it; `lines` cuts text off after that many lines.
 * It follows the look's --ts-size, as the controls beside it do. Nothing moves: it is text.
 * Code inside a sentence follows the size of the sentence; with `as="pre"` it is a 13px block that scrolls
 * sideways. Code is laid out left to right in any page.
 * Every size, weight, leading and tracking is the Theme's type scale (--ts-type-h1-size, --ts-type-body-leading …),
 * which can be set on a Theme or any element above the text.
 * It adds no space around itself: space the pieces with a gap. The ref goes to the element.
 */
export const Text = forwardRef(function Text({
  kind = "body",
  as: Tag,
  tone = "default",
  align = "inherit",
  weight = "auto",
  wrap = "auto",
  lines = 0,
  measure = false,
  trim = false,
  tabular = false,
  fluid = true,
  demo = false,
  children,
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-text", CSS);   // forceState is the gallery's; text has only its default state
  const none = children === undefined || children === null || children === false || children === "";
  if (demo && none) {
    return <>{sheetTag}<TextDemo ref={ref} tone={tone} align={align} weight={weight} wrap={wrap} lines={lines} measure={measure} trim={trim} tabular={tabular} fluid={fluid} className={className} style={style} rest={rest} /></>;
  }
  const k = typeof kind === "string" && Object.prototype.hasOwnProperty.call(TAGS, kind) ? kind : "body";
  const El = Tag ?? TAGS[k];
  const block = k === "code" && typeof El === "string" && BLOCKS.has(El);
  // a block of code scrolls, it is not cut off
  const whole = Math.floor(Number(lines));
  const n = !block && Number.isFinite(whole) && whole > 0 ? whole : 0;
  // The option attributes carry the prop's own value and are left off at its default. A caller's own attributes
  // come first, so one named like ours cannot undo the look.
  return (
    <>{sheetTag}<El {...rest} ref={ref} className={"ts-text" + (className ? " " + className : "")} data-kind={k}
      data-tone={TONES.has(tone) ? tone : undefined} data-align={ALIGNS.has(align) ? align : undefined}
      data-weight={WEIGHTS.has(weight) ? weight : undefined} data-wrap={WRAPS.has(wrap) ? wrap : undefined} data-lines={n || undefined}
      data-fluid={on(fluid && FLUID.has(k))} data-measure={on(measure)} data-trim={on(trim && !n)} data-tabular={on(tabular)} data-block={on(block)}
      style={n ? { "--tx-lines": n, ...style } : style}>{children}</El></>
  );
});

// ── Sample content (demo only): one invented product's release note, set in every kind ───────────────────────────
const TextDemo = forwardRef(function TextDemo({ className, style, rest, ...shared }, ref) {
  // the quiet lines are muted unless the gallery has chosen a tone for everything
  const quiet = shared.tone === "default" ? "muted" : shared.tone;
  return (
    <article ref={ref} className={"ts-text-demo" + (className ? " " + className : "")} style={style} {...rest}>
      <Text {...shared} kind="eyebrow" tone={quiet}>Release notes · Version 4.2</Text>
      <Text {...shared} kind="hero">Returns, settled</Text>
      <Text {...shared} kind="lead" tone={quiet}>A customer starts a return from the order page and has a label in under a minute. Refunds follow the parcel, not the paperwork.</Text>
      <div className="ts-text-demo__figure">
        <Text {...shared} kind="display" as="p" tabular>58 s</Text>
        <Text {...shared} kind="caption" tone={quiet}>Median time from request to printed label in the trial, 1 to 14 November</Text>
      </div>
      <Text {...shared} kind="h1" as="h2">What changed for your team</Text>
      <Text {...shared} kind="body">Returns used to start in the inbox. They now start where the order is, and every step that follows is written to the order's timeline as it happens.</Text>
      <div className="ts-text-demo__gap" />
      <Text {...shared} kind="h2" as="h3">Refunds land the same day</Text>
      <Text {...shared} kind="body">The refund goes back to the original payment method as soon as the parcel is scanned at the depot. The event your systems hear is <Text kind="code">refund.created</Text>, sent once.</Text>
      <div className="ts-text-demo__gap" />
      <Text {...shared} kind="h3" as="h4">Labels print from the order page</Text>
      <Text {...shared} kind="body">One press makes the label and books the collection. A label that is never used costs nothing.</Text>
      <div className="ts-text-demo__gap ts-text-demo__gap--sm" />
      <Text {...shared} kind="h4" as="h5">Who can approve a return</Text>
      <Text {...shared} kind="small">Anyone with the Support role approves returns up to the order's value. A return above it goes to a manager.</Text>
      <div className="ts-text-demo__gap ts-text-demo__gap--sm" />
      <Text {...shared} kind="h5" as="h6">Gift cards</Text>
      <Text {...shared} kind="small">An order paid with a gift card is refunded to the card's balance.</Text>
      <div className="ts-text-demo__gap ts-text-demo__gap--sm" />
      <Text {...shared} kind="h6" as="p">Limits</Text>
      <Text {...shared} kind="small" tone={quiet}>Returns open for 30 days after delivery. Items marked final sale cannot be returned.</Text>
      <div className="ts-text-demo__rule" />
      <Text {...shared} kind="caption" tone={quiet}>Updated 27 November, 09:40</Text>
    </article>
  );
});
