// Typed façade for the Mekari Pixel Design System UMD bundle.
//
// RULE: only this folder may access window.MekariPixelDesignSystem_513218.
// All other code imports from "@/ds".

import React from "react";
import type {
  ButtonProps,
  InputProps,
  SelectProps,
  CardProps,
  TabsProps,
  TabProps,
  BadgeProps,
  TagProps,
  IconProps,
  IconButtonProps,
  BannerProps,
  TooltipProps,
  SwitchProps,
  CheckboxProps,
} from "./types";

// Lazy accessor — reads from the global at call time, not at module parse time.
// Prevents "window is not defined" during SSR.
function ds() {
  if (typeof window === "undefined") {
    throw new Error(
      "[ds] Pixel DS accessed during server render. Wrap your component in a usePixelReady() guard.",
    );
  }
  const bundle = window.MekariPixelDesignSystem_513218;
  if (!bundle) {
    throw new Error("[ds] window.MekariPixelDesignSystem_513218 is not defined yet.");
  }
  return bundle;
}

// Typed wrapper factory. Returns a React component that delegates to the real
// DS component at render time. Using createElement avoids JSX so the factory
// itself does not need to be a JSX file.
function wrap<P extends object>(name: string): React.ComponentType<P> {
  const Wrapper = (props: P) => {
    const component = ds()[name] as React.ComponentType<P>;
    return React.createElement(component, props);
  };
  Wrapper.displayName = name;
  return Wrapper;
}

export const Button = wrap<ButtonProps>("Button");
export const Input = wrap<InputProps>("Input");
export const Select = wrap<SelectProps>("Select");
export const Card = wrap<CardProps>("Card");
export const Tabs = wrap<TabsProps>("Tabs");
export const Tab = wrap<TabProps>("Tab");
export const Badge = wrap<BadgeProps>("Badge");
export const Tag = wrap<TagProps>("Tag");
export const Icon = wrap<IconProps>("Icon");
export const IconButton = wrap<IconButtonProps>("IconButton");
export const Banner = wrap<BannerProps>("Banner");
export const Tooltip = wrap<TooltipProps>("Tooltip");
export const Switch = wrap<SwitchProps>("Switch");
export const Checkbox = wrap<CheckboxProps>("Checkbox");

export { usePixelReady } from "./usePixelReady";
export type {
  ButtonProps,
  ButtonVariant,
  ButtonSize,
  InputProps,
  SelectProps,
  SelectOption,
  CardProps,
  CardElevation,
  TabsProps,
  TabItem,
  TabProps,
  BadgeProps,
  BadgeVariant,
  TagProps,
  IconProps,
  IconButtonProps,
  BannerProps,
  BannerVariant,
  TooltipProps,
  SwitchProps,
  CheckboxProps,
} from "./types";
