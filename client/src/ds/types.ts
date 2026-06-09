// TypeScript types for the Mekari Pixel DS components, scoped to what the
// mockup actually uses. Only add props that appear in mockup/*.jsx.

import type { ReactNode, MouseEventHandler, ChangeEventHandler } from "react";

// ─── Button ───────────────────────────────────────────────────────────────────

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  children?: ReactNode;
  "data-testid"?: string;
  style?: React.CSSProperties;
}

// ─── Input ────────────────────────────────────────────────────────────────────

export interface InputProps {
  label?: string;
  placeholder?: string;
  value?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  prefix?: ReactNode;
  suffix?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  type?: string;
  caption?: string;
  error?: string;
  "data-testid"?: string;
}

// ─── Select ───────────────────────────────────────────────────────────────────

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps {
  label?: string;
  placeholder?: string;
  value?: string;
  options?: SelectOption[];
  onChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export type CardElevation = "none" | "xs" | "sm" | "md" | "lg";

export interface CardProps {
  padding?: "none" | "sm" | "md" | "lg";
  elevation?: CardElevation;
  style?: React.CSSProperties;
  children?: ReactNode;
}

// ─── Tabs / Tab ───────────────────────────────────────────────────────────────

export interface TabItem {
  id: string;
  label: string;
  badge?: number;
}

export interface TabsProps {
  items?: TabItem[];
  activeId?: string;
  onChange?: (id: string) => void;
  style?: React.CSSProperties;
  // Legacy children-based API (kept so existing code is not broken).
  value?: string;
  children?: ReactNode;
}

export interface TabProps {
  value: string;
  children?: ReactNode;
}

// ─── Badge ────────────────────────────────────────────────────────────────────

export type BadgeVariant =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "highlight";

export interface BadgeProps {
  variant?: BadgeVariant;
  children?: ReactNode;
}

// ─── Tag ──────────────────────────────────────────────────────────────────────

export interface TagProps {
  variant?: string;
  children?: ReactNode;
  onRemove?: () => void;
  "data-testid"?: string;
}

// ─── Icon ─────────────────────────────────────────────────────────────────────

export interface IconProps {
  name: string;
  size?: number;
  color?: string;
}

// ─── IconButton ───────────────────────────────────────────────────────────────

export interface IconButtonProps {
  ariaLabel: string;
  variant?: "ghost" | "outline" | "solid";
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  children?: ReactNode;
  "data-testid"?: string;
}

// ─── Banner ───────────────────────────────────────────────────────────────────

export type BannerVariant = "info" | "success" | "warning" | "danger";

export interface BannerProps {
  variant?: BannerVariant;
  title?: string;
  children?: ReactNode;
}

// ─── Tooltip ─────────────────────────────────────────────────────────────────

export interface TooltipProps {
  label: string;
  children?: ReactNode;
}

// ─── Switch ───────────────────────────────────────────────────────────────────

export interface SwitchProps {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
}

// ─── Checkbox ────────────────────────────────────────────────────────────────

export interface CheckboxProps {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  indeterminate?: boolean;
}

// ─── The DS module shape ──────────────────────────────────────────────────────

import type React from "react";

export interface MekariPixelDS {
  Button: React.ComponentType<ButtonProps>;
  Input: React.ComponentType<InputProps>;
  Select: React.ComponentType<SelectProps>;
  Card: React.ComponentType<CardProps>;
  Tabs: React.ComponentType<TabsProps>;
  Tab: React.ComponentType<TabProps>;
  Badge: React.ComponentType<BadgeProps>;
  Tag: React.ComponentType<TagProps>;
  Icon: React.ComponentType<IconProps>;
  IconButton: React.ComponentType<IconButtonProps>;
  Banner: React.ComponentType<BannerProps>;
  Tooltip: React.ComponentType<TooltipProps>;
  Switch: React.ComponentType<SwitchProps>;
  Checkbox: React.ComponentType<CheckboxProps>;
  [key: string]: unknown;
}
