import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[15px] font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50",
    {
        variants: {
            variant: {
                /** Main action on a page: Register, Save changes, Generate */
                default: "bg-ink text-white hover:bg-[#2B3149]",
                /** The one marigold action: Create event */
                accent: "bg-marigold text-ink hover:bg-[#E3952A]",
                /** Secondary actions */
                outline: "border border-line bg-white text-ink hover:bg-mist",
                /** Low-emphasis actions: Cancel, Back */
                ghost: "text-ink hover:bg-mist",
                /** Destructive: Delete */
                danger: "border border-line bg-white text-danger hover:bg-red-50",
                // Legacy names kept so existing pages keep working
                gradient: "bg-ink text-white hover:bg-[#2B3149]",
                gradientSecondary: "bg-ink text-white hover:bg-[#2B3149]",
                glass: "border border-line bg-white text-ink hover:bg-mist",
            },
            size: {
                default: "h-11 px-5",
                sm: "h-9 px-3 text-sm",
                lg: "h-12 px-6 text-base",
                xl: "h-14 px-8 text-base",
                icon: "h-11 w-11",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
)

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : "button"
        return (
            <Comp
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                {...props}
            />
        )
    }
)
Button.displayName = "Button"

export { Button, buttonVariants }
