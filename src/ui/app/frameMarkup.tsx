// Generated from legacy/index.html static markup (verbatim text and whitespace). Do not edit by hand:
// dynamic parts are injected through `p(id)` (props, hidden, handlers, children).
import { attrs, daylogAt, kids, sx, sxm, unitLabel, type SlotProps } from '../app/markup';

export function RestBarMarkup({ p }: { p: SlotProps }) {
  return <div id="restbar" hidden {...attrs(p, "restbar")}>{kids(p, "restbar", <><div id="restP" {...attrs(p, "restP")}>{kids(p, "restP", <></>)}</div><div className="rb"><div style={sx("flex:1;min-width:0")}><div id="restT" className="big" {...attrs(p, "restT")}>{kids(p, "restT", <>{"1:30"}</>)}</div><div id="restL" className="mute" {...attrs(p, "restL")}>{kids(p, "restL", <></>)}</div></div><button data-d="-15" aria-label="15 seconds less">{"−15"}</button><button data-d="15" aria-label="15 seconds more">{"+15"}</button><button id="restSkip" {...attrs(p, "restSkip")}>{kids(p, "restSkip", <>{"Skip"}</>)}</button></div></>)}</div>;
}

export function SheetMarkup({ p }: { p: SlotProps }) {
  return <div id="sheet" hidden role="dialog" aria-modal="true" {...attrs(p, "sheet")}>{kids(p, "sheet", <><div id="sheetIn" {...attrs(p, "sheetIn")}>{kids(p, "sheetIn", <></>)}</div><button id="sheetX" aria-label="Close" {...attrs(p, "sheetX")}>{kids(p, "sheetX", <>{"Close"}</>)}</button></>)}</div>;
}

export function TabBarMarkup({ p }: { p: SlotProps }) {
  return <nav className="tabs" id="tabs" {...attrs(p, "tabs")}>{kids(p, "tabs", <><button data-t="log" className="on">{"Log"}</button><button data-t="prog">{"Progress"}</button><button data-t="body">{"Body"}</button><button data-t="rank">{"Rank"}</button><button data-t="more">{"Settings"}</button></>)}</nav>;
}

export function ToastMarkup({ p }: { p: SlotProps }) {
  return <div className="toast" id="toast" {...attrs(p, "toast")}>{kids(p, "toast", <></>)}</div>;
}

export function ConfirmMarkup({ p }: { p: SlotProps }) {
  return <div id="confirm" style={sxm(p, "confirm", "position:fixed;inset:0;background:var(--scrim-confirm);z-index:20;display:none;place-items:center;padding:20px")} {...attrs(p, "confirm")}>{kids(p, "confirm", <><div className="card" style={sx("max-width:360px;width:100%")}><div id="cmsg" style={sxm(p, "cmsg", "font-weight:600")} {...attrs(p, "cmsg")}>{kids(p, "cmsg", <></>)}</div><div className="chips" style={sx("margin-top:12px")}><button className="pri" id="cyes" {...attrs(p, "cyes")}>{kids(p, "cyes", <>{"Yes"}</>)}</button><button id="cno" {...attrs(p, "cno")}>{kids(p, "cno", <>{"Cancel"}</>)}</button></div></div></>)}</div>;
}
