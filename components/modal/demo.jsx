"use client";
// Modal's sample: an invite form, the content the gallery and the docs show inside the dialog. They load this file
// beside the component, and the `demo` prop then draws it in the dialog when there are no children and no footer.
// An app does not need this file: nothing in the component asks for it, and without it a `demo` modal is a modal
// with whatever props it was given.
import { registerStyles, useStyles } from "../_shared/theme.jsx";
import { TextField } from "../text-field/index.jsx";
import { Modal } from "./index.jsx";

const DEMO_CSS = `
.ts-modal__people{display:flex;flex-direction:column;margin:0;padding:0;list-style:none;border-radius:var(--ts-radius-md);box-shadow:inset 0 0 0 1px var(--ts-line)}
.ts-modal__person{display:flex;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--ts-line);font-size:14px}
.ts-modal__person:first-child{border-top:0}
.ts-modal__av{display:grid;place-items:center;width:30px;height:30px;border-radius:99px;font-size:12px;font-weight:650;background:color-mix(in srgb,var(--ts-accent) 22%,var(--ts-surface2))}
.ts-modal__role{margin-inline-start:auto;font-size:12px;color:var(--ts-ink2)}
`;
registerStyles("ts-modal-demo", DEMO_CSS);

/** The gallery's sample content: an invite form. Shown only when a Modal is given no children and no footer. */
function InviteDemo() {
  const sheetTag = useStyles("ts-modal-demo", DEMO_CSS);
  return (
    <>
      {sheetTag}
      <TextField label="Email address" hint="Separate several emails with commas." successText="" />
      <ul className="ts-modal__people" aria-label="Already in the project">
        {[["Maya Chen", "MC", "Owner"], ["Tomás Rey", "TR", "Editor"]].map(([n, i, r]) => (
          <li key={n} className="ts-modal__person"><span className="ts-modal__av" aria-hidden>{i}</span>{n}<span className="ts-modal__role">{r}</span></li>
        ))}
      </ul>
    </>
  );
}

// the component draws this inside the dialog when it is asked for its sample
Modal.sample = InviteDemo;
