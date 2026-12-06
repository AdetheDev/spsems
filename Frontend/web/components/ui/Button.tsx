import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "quiet";

type Common = {
  variant?: Variant;
  icon?: IconName;
  /** Stretch to the width of the container (phone screens). */
  block?: boolean;
  /** "lg": the 52px button (radius 14, 16px bold) used on the C and R screens. */
  size?: "lg";
  children: ReactNode;
};

type ButtonProps = Common & Omit<ComponentProps<"button">, "children"> & { href?: undefined };
type LinkProps = Common & Omit<ComponentProps<typeof Link>, "children"> & { href: string };

/** One primary action per screen. The label says exactly what happens. */
export function Button(props: ButtonProps | LinkProps) {
  const { variant = "primary", icon, block, size, children, className, ...rest } = props;
  const cls = [styles.button, styles[variant], block ? styles.block : "", size ? styles[size] : "", className ?? ""].join(" ");
  const content = (
    <>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </>
  );

  if (rest.href !== undefined) {
    return (
      <Link className={cls} {...(rest as Omit<LinkProps, keyof Common>)}>
        {content}
      </Link>
    );
  }
  const buttonRest = rest as Omit<ButtonProps, keyof Common>;
  return (
    <button type={buttonRest.type ?? "button"} className={cls} {...buttonRest}>
      {content}
    </button>
  );
}
