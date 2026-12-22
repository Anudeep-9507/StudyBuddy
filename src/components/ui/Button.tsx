import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon, type IconName } from "./Icon";

/** One primary per view; soft for secondary actions; ghost inside cards and toolbars; danger for destructive actions. */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "soft" | "ghost" | "danger";
  size?: "md" | "sm";
  fullWidth?: boolean;
  /** An icon drawn before the label. */
  icon?: IconName;
  /** Makes it a toggle: sets aria-pressed and the selected look. */
  selected?: boolean;
  children?: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  fullWidth,
  icon,
  selected,
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      aria-pressed={selected === undefined ? undefined : selected}
      className={cx("sb-btn", `sb-btn-${variant}`, `sb-btn-${size}`, fullWidth && "sb-btn-full", className)}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 16 : 18} />}
      {children}
    </button>
  );
}
