/**
 * The app's icons: animated line icons from useAnimations (react-useanimations, MIT), bundled
 * with the app so they work offline. Each is exported under the name the app used before (the
 * lucide-react names), so screens only change their import.
 *
 * An icon plays when the button, link or label around it is pressed (and on hover with a mouse),
 * not only when the icon itself is touched. Icons that change shape on hover (menu, toggle icons)
 * play forward and back again. Loading icons loop. Nothing moves when the phone asks for reduced
 * motion (the library checks prefers-reduced-motion).
 *
 * Size and color come from className like before ("size-5 text-primary"). Bookmark is drawn
 * filled when its className has a fill- class, as with lucide.
 */
import { useEffect, useRef, type CSSProperties } from "react";
import UseAnimations, { type Animation, type EventProps } from "react-useanimations";
import book from "react-useanimations/lib/book";
import bookOpen from "react-useanimations/lib/bookOpen";
import bookmark from "react-useanimations/lib/bookmark";
import check from "react-useanimations/lib/check";
import checkBox from "react-useanimations/lib/checkBox";
import chevronDown from "react-useanimations/lib/chevronDown";
import chevronLeft from "react-useanimations/lib/chevronLeft";
import chevronRight from "react-useanimations/lib/chevronRight";
import chevronUp from "react-useanimations/lib/chevronUp";
import circle from "react-useanimations/lib/circle";
import copy from "react-useanimations/lib/copy";
import download from "react-useanimations/lib/download";
import edit from "react-useanimations/lib/edit";
import externalLink from "react-useanimations/lib/externalLink";
import globe from "react-useanimations/lib/globe";
import heart from "react-useanimations/lib/heart";
import heart2 from "react-useanimations/lib/heart2";
import info from "react-useanimations/lib/info";
import loading from "react-useanimations/lib/loading";
import menu from "react-useanimations/lib/menu";
import minus from "react-useanimations/lib/minus";
import moon from "react-useanimations/lib/moon";
import moreHorizontal from "react-useanimations/lib/moreHorizontal";
import notification from "react-useanimations/lib/notification";
import phone from "react-useanimations/lib/phone";
import playPause from "react-useanimations/lib/playPause";
import plusToX from "react-useanimations/lib/plusToX";
import disc from "react-useanimations/lib/disc";
import rotateCcw from "react-useanimations/lib/rotateCcw";
import searchToX from "react-useanimations/lib/searchToX";
import settings2 from "react-useanimations/lib/settings2";
import share from "react-useanimations/lib/share";
import square from "react-useanimations/lib/square";
import sun from "react-useanimations/lib/sun";
import trash2 from "react-useanimations/lib/trash2";
import volume from "react-useanimations/lib/volume";

export interface IconProps {
  className?: string;
  style?: CSSProperties;
  "aria-hidden"?: boolean | "true" | "false";
  "aria-label"?: string;
}

interface Options {
  /** For two-state icons: show the end state (plusToX as an X, playPause as pause). */
  active?: boolean | ((p: IconProps) => boolean);
}

const PRESS_BACK_MS = 450;

function makeIcon(animation: Animation, opts: Options = {}) {
  const kind = animation.interaction ?? "click-replay";
  const twoState = opts.active !== undefined;
  // How the icon is played: two-state icons hold their state, loops loop, everything else gets a
  // short play when pressed (as a hover: forward, then back to how it looked).
  const interaction = twoState
    ? "click-toggle"
    : kind === "loop"
      ? "loop"
      : kind === "click-replay" || kind === "hover-replay"
        ? kind
        : "hover";

  function Icon(props: IconProps) {
    const { className = "", style, ...aria } = props;
    const active = typeof opts.active === "function" ? opts.active(props) : opts.active;
    const ref = useRef<HTMLElement | null>(null);
    const events = useRef<EventProps | null>(null);

    useEffect(() => {
      const el = ref.current;
      const host = el?.closest<HTMLElement>("button, a, label, summary, [role=button]");
      if (!el || !host || twoState || interaction === "loop") return;
      const fake = { defaultPrevented: false, currentTarget: el } as never;
      let back = 0;
      const enter = () => events.current?.onMouseEnter(fake);
      const leave = () => events.current?.onMouseLeave(fake);
      const press = () => {
        if (interaction === "click-replay") return events.current?.onClick(fake);
        enter();
        window.clearTimeout(back);
        back = window.setTimeout(leave, PRESS_BACK_MS);
      };
      host.addEventListener("pointerdown", press);
      host.addEventListener("mouseenter", enter);
      host.addEventListener("mouseleave", leave);
      return () => {
        window.clearTimeout(back);
        host.removeEventListener("pointerdown", press);
        host.removeEventListener("mouseenter", enter);
        host.removeEventListener("mouseleave", leave);
      };
    }, []);

    // Sized by className (size-5 and so on); 1.5rem when none is given, like a 24px icon.
    const sized = /(^|\s)(size|w|h)-/.test(className);
    return (
      <UseAnimations
        animation={animation}
        interaction={interaction}
        {...(active === undefined ? {} : { active })}
        size={sized ? "" : "1.5rem"}
        render={(eventProps, animationProps) => {
          events.current = eventProps;
          const setRef = animationProps.ref;
          return (
            <span
              {...animationProps}
              {...aria}
              ref={(e) => {
                ref.current = e;
                setRef(e);
              }}
              className={`align-middle ${className}`}
              style={{ ...animationProps.style, ...style }}
            />
          );
        }}
      />
    );
  }
  return Icon;
}

// Navigation and arrows
export const ChevronRight = makeIcon(chevronRight);
export const ChevronLeft = makeIcon(chevronLeft);
export const ChevronDown = makeIcon(chevronDown);
export const ChevronUp = makeIcon(chevronUp);
export const ExternalLink = makeIcon(externalLink);
export const MoreHorizontal = makeIcon(moreHorizontal);
export const Menu = makeIcon(menu);

// Tabs (no rosary or praying hands in the set: the nearest shapes)
export const Sun = makeIcon(sun);
export const BookOpen = makeIcon(bookOpen);
export const CircleDot = makeIcon(disc);
export const HandHeart = makeIcon(heart2);

// Actions
export const Check = makeIcon(check);
export const X = makeIcon(plusToX, { active: true });
export const Plus = makeIcon(plusToX, { active: false });
export const Minus = makeIcon(minus);
export const Search = makeIcon(searchToX, { active: false });
export const Trash2 = makeIcon(trash2);
export const Share2 = makeIcon(share);
export const Copy = makeIcon(copy);
export const Download = makeIcon(download);
export const RotateCcw = makeIcon(rotateCcw);
export const NotebookPen = makeIcon(edit);
export const Bookmark = makeIcon(bookmark, {
  active: (p) => /(^|\s)fill-/.test(p.className ?? ""),
});

// Listening
export const Volume2 = makeIcon(volume);
export const Pause = makeIcon(playPause, { active: true });
export const Square = makeIcon(square);
export const LoaderCircle = makeIcon(loading);

// More and Settings
export const BookHeart = makeIcon(book);
export const HeartHandshake = makeIcon(heart);
export const ListChecks = makeIcon(checkBox);
export const Languages = makeIcon(globe);
export const Info = makeIcon(info);
export const Settings2 = makeIcon(settings2);
export const Moon = makeIcon(moon);
export const Phone = makeIcon(phone);
export const BellRing = makeIcon(notification);
export const Circle = makeIcon(circle);
