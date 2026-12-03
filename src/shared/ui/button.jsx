import { cva } from "class-variance-authority";
import { cn } from "@/shared/lib/utils"
import { Slot } from "radix-ui"
import statusStyles from './status-badge.module.css'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:border-action focus-visible:ring-[3px] focus-visible:ring-action/30 disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground disabled:border-border disabled:opacity-100 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-action text-white hover:bg-action-hover",
        destructive:
          "border border-action-border bg-white text-foreground hover:bg-action hover:text-white",
        outline:
          "border border-action-border bg-action-soft text-action-soft-foreground hover:bg-action-soft-hover",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary-hover",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-10 px-4 py-2 leading-5 has-[>svg]:px-3",
        xs: "h-6 gap-1 px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  statusTone,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-status-tone={statusTone}
      className={cn(buttonVariants({ variant, size, className }), statusTone && statusStyles.status)}
      {...props}
    />
  )
}

export { Button, buttonVariants }
