'use client'

import * as React from 'react'
import styled from 'styled-components'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

interface UIVerseDialogProps {
    isOpen: boolean
    onOpenChange: (isOpen: boolean) => void
    title: string
    titleIcon?: React.ReactNode
    description?: string;
    children: React.ReactNode
    footerContent?: React.ReactNode
}

const DialogWrapper = styled.div`
  .modal-container {
    width: 100%;
    height: 100%;
    /* max-width: 50vw; */ /* Removed, parent DialogContent handles this */
    /* max-height: 96vh; */ /* Removed, parent DialogContent handles this */
    margin-left: auto;
    margin-right: auto;
    background-color: var(--card, #fff); /* Use CSS variable for background */
    border-radius: 16px; /* This will be effective if DialogContent has no padding */
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 15px 30px 0 rgba(0, 0, 0, 0.25);
  }

  @media (max-width: 600px) {
    .modal-container {
      width: 90%;
    }
  }

  .modal-container-header {
    padding: 16px 32px 4px 32px; /* Reduced bottom padding from 8px to 4px */
    border-bottom: 1px solid var(--border, #ddd);
    /* display: flex; */ /* Commented out to allow title and description to stack */
    /* align-items: center; */ /* Commented out */
    /* justify-content: space-between; */ /* Commented out */
  }

  .modal-container-title {
    display: flex;
    align-items: center;
    gap: 8px;
    line-height: 1;
    font-weight: 700;
    font-size: 1.125rem; /* Use rem unit */
    color: var(--foreground, #000); /* Use CSS variable for text color */
  }

  .modal-container-description {
    font-size: 0.875rem; /* text-sm */
    color: var(--muted-foreground, #6b7280); /* Changed fallback to #6b7280 (text-gray-500) */
    margin-top: 4px; /* Add some space below the title */
  }

  .modal-container-title svg {
    width: 32px;
    height: 32px;
    color: #750550;
  }

  .modal-container-body {
    padding: 8px 32px 24px 32px; /* Reduced top padding from 12px to 8px */
    color: var(--muted-foreground, #555); /* Use CSS variable for text color */
    flex-grow: 1; /* Allow body to take available space */
  }

  /* RTF specific styles from uiverse - adjust as needed */
  .rtf h1,
  .rtf h2,
  .rtf h3,
  .rtf h4,
  .rtf h5,
  .rtf h6 {
    font-weight: 700;
    color: var(--foreground, #000);
  }

  .rtf h1 {
    font-size: 1.5rem;
    line-height: 1.125;
  }

  .rtf h2 {
    font-size: 1.25rem;
    line-height: 1.25;
  }

  .rtf h3 {
    font-size: 1rem;
    line-height: 1.5;
  }

  .rtf > * + * {
    margin-top: 1em;
  }

  .rtf > * + :is(h1, h2, h3) {
    margin-top: 2em;
  }

  .rtf > :is(h1, h2, h3) + * {
    margin-top: 0.75em;
  }

  .rtf ul,
  .rtf ol {
    margin-left: 20px;
    list-style-position: inside;
  }

  .rtf ol {
    list-style: numeric;
  }

  .rtf ul {
    list-style: disc;
  }
  /* End of RTF styles */

  .modal-container-footer {
    padding: 10px 32px 10px 32px; /* Reduce vertical padding */
    display: flex;
    align-items: center;
    justify-content: flex-end;
    border-top: 1px solid var(--border, #ddd); /* Use CSS variable for border */
    gap: 12px;
    position: relative;
  }

  /* Optional: gradient overlay for scrollable content, if needed */
  /* .modal-container-footer:after {
    content: "";
    display: block;
    position: absolute;
    top: -51px;
    left: 24px;
    right: 24px;
    height: 50px;
    flex-shrink: 0;
    background-image: linear-gradient(to top, rgba(255, 255, 255, 0.75), transparent);
    pointer-events: none;
  } */

  .button {
    padding: 12px 20px;
    border-radius: 8px;
    background-color: transparent;
    border: 0;
    font-weight: 600;
    cursor: pointer;
    transition: 0.15s ease;
    color: var(--foreground, #000);
  }

  .button.is-ghost {
    /* color: var(--foreground, #000); */ /* Already set in .button */
  }

  .button.is-ghost:hover,
  .button.is-ghost:focus {
    background-color: var(--accent, #dfdad7); /* Use CSS variable for background */
  }

  .button.is-primary {
    background-color: #750550;
    color: #fff;
  }

  .button.is-primary:hover,
  .button.is-primary:focus {
    background-color: #4a0433;
  }

  .icon-button {
    padding: 0;
    border: 0;
    background-color: transparent;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    cursor: pointer;
    border-radius: 8px;
    transition: 0.15s ease;
  }

  .icon-button svg {
    width: 24px;
    height: 24px;
    color: var(--muted-foreground, #555);
  }

  .icon-button:hover,
  .icon-button:focus {
    background-color: var(--accent, #dfdad7); /* Use CSS variable for background */
  }
`

export function UIVerseDialog({
    isOpen,
    onOpenChange,
    title,
    titleIcon,
    description, // Added description to props destructuring
    children,
    footerContent,
}: UIVerseDialogProps) {
    if (!isOpen) return null

    const defaultTitleIcon = (
        <svg aria-hidden="true" height={24} width={24} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 0h24v24H0z" fill="none" />
            <path d="M14 9V4H5v16h6.056c.328.417.724.785 1.18 1.085l1.39.915H3.993A.993.993 0 0 1 3 21.008V2.992C3 2.455 3.449 2 4.002 2h10.995L21 8v1h-7zm-2 2h9v5.949c0 .99-.501 1.916-1.336 2.465L16.5 21.498l-3.164-2.084A2.953 2.953 0 0 1 12 16.95V11zm2 5.949c0 .316.162.614.436.795l2.064 1.36 2.064-1.36a.954.954 0 0 0 .436-.795V13h-5v3.949z" fill="currentColor" />
        </svg>
    )

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent
                className="fixed left-1/2 top-1/2 w-full sm:max-w-[50vw] max-h-[96vh] -translate-x-1/2 -translate-y-1/2 transform p-0 shadow-2xl data-[state=open]:animate-contentShow" // Removed fixed height and min-height
                onEscapeKeyDown={() => onOpenChange(false)}
            >
                <DialogWrapper> {/* DialogWrapper itself doesn't need width/height if modal-container is 100% */}
                    <article className="modal-container flex flex-col max-h-[96vh] overflow-hidden">
                        <header className="modal-container-header flex-shrink-0">
                            <DialogTitle className="modal-container-title">
                                {titleIcon || defaultTitleIcon}
                                {title}
                            </DialogTitle>
                            {description && <p className="modal-container-description">{description}</p>}
                        </header>
                        <section className="modal-container-body rtf flex-grow min-h-0 overflow-y-auto">
                            {children}
                        </section>
                        {footerContent && (
                            <footer className="modal-container-footer flex-shrink-0">
                                {footerContent}
                            </footer>
                        )}
                    </article>
                </DialogWrapper>
            </DialogContent>
        </Dialog>
    )
}

// RDialogWrappererseButton or remove if not used with styled-components directly
// If UIVerseButton is to be styled with styled-components, it needs to be adapted.
// For now, assuming it might be used as is, or replaced by styled .button classes.
const UIVerseButton = React.forwardRef<
    HTMLButtonElement,
    React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'default' }
>(({ className, variant = 'default', ...props }, ref) => {
    // Determine class based on variant
    let buttonClassName = 'button';
    if (variant === 'primary') {
        buttonClassName += ' is-primary';
    } else if (variant === 'ghost') {
        buttonClassName += ' is-ghost';
    }
    // 'default' variant will just use the base 'button' class

    return <button ref={ref} className={`${buttonClassName} ${className || ''}`} {...props} />
})
UIVerseButton.displayName = "UIVerseButton"

export { UIVerseButton }
